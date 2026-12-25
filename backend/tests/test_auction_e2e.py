import io
import os
import tempfile
from PIL import Image
import pytest
from fastapi.testclient import TestClient

# Configure isolated test DB & upload dir before importing app
_tmp_dir = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{os.path.join(_tmp_dir, 'test_auction.db')}"
os.environ["UPLOAD_DIR"] = os.path.join(_tmp_dir, "uploads")
os.environ["RATE_LIMIT_REQUESTS"] = "5000"

from app.main import app  # noqa: E402
from app.database import SessionLocal  # noqa: E402
from app.models import Auction, Bid, Player, Team, TeamPlayer  # noqa: E402


client = TestClient(app)


def _make_test_png() -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", (64, 64), color=(245, 158, 11))
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_complete_auction_workflow():
    # 1 & 2: Create auction and verify invitation link + private host token
    res = client.post(
        "/api/auctions",
        json={
            "name": "Friends Premier League 2027",
            "initial_purse": 50_000_000,  # ₹5 Crore for testing purse limits
            "bid_increment": 500_000,     # ₹5 Lakhs
            "timer_seconds": 20,
            "max_base_price": 20_000_000, # ₹2 Crore
        },
    )
    assert res.status_code == 201, res.text
    data = res.json()
    room_id = data["auction"]["room_id"]
    host_token = data["host_token"]
    assert data["invitation_path"] == f"/auction/{room_id}"
    assert host_token

    # Reject max_base_price > ₹2 Crore
    bad_auc = client.post(
        "/api/auctions",
        json={"name": "Bad Auction", "max_base_price": 25_000_000},
    )
    assert bad_auc.status_code == 422 or bad_auc.status_code == 400

    # Public state must NOT expose host_token
    pub = client.get(f"/api/auctions/{room_id}")
    assert pub.status_code == 200
    assert host_token not in pub.text

    # 25: Verify host authorization (missing or wrong token rejected)
    unauth = client.post(
        f"/api/auctions/{room_id}/players",
        json={"name": "Test", "role": "Batsman", "country": "India", "base_price": 1_000_000},
    )
    assert unauth.status_code == 403

    # 3 & 4: Join Team 1 and Team 2
    t1_res = client.post(f"/api/auctions/{room_id}/teams/join", json={"name": "Chennai Super Kings"})
    assert t1_res.status_code == 201, t1_res.text
    t1 = t1_res.json()["team"]
    t1_token = t1_res.json()["team_token"]

    # Duplicate name rejected
    dup_res = client.post(f"/api/auctions/{room_id}/teams/join", json={"name": "Chennai Super Kings"})
    assert dup_res.status_code == 409

    t2_res = client.post(f"/api/auctions/{room_id}/teams/join", json={"name": "Mumbai Indians"})
    assert t2_res.status_code == 201, t2_res.text
    t2 = t2_res.json()["team"]
    t2_token = t2_res.json()["team_token"]

    # 5: Reject a third team
    t3_res = client.post(f"/api/auctions/{room_id}/teams/join", json={"name": "Royal Challengers"})
    assert t3_res.status_code == 409

    # Team token cannot access host operations
    team_as_host = client.post(
        f"/api/auctions/{room_id}/players",
        headers={"X-Host-Token": t1_token},
        json={"name": "Hacker", "role": "Batsman", "country": "India", "base_price": 1_000_000},
    )
    assert team_as_host.status_code == 403

    # 6, 7, 8, 9: Add players, upload photo, edit name & base price, reject > ₹2 Cr
    host_headers = {"X-Host-Token": host_token}
    bad_p = client.post(
        f"/api/auctions/{room_id}/players",
        headers=host_headers,
        json={"name": "Overpriced", "role": "Batsman", "country": "India", "base_price": 25_000_000},
    )
    assert bad_p.status_code in (400, 422)

    p1 = client.post(
        f"/api/auctions/{room_id}/players",
        headers=host_headers,
        json={"name": "Rahul Sharma", "role": "Batsman", "country": "India", "base_price": 2_000_000},
    ).json()
    p2 = client.post(
        f"/api/auctions/{room_id}/players",
        headers=host_headers,
        json={"name": "Jasprit Star", "role": "Bowler", "country": "India", "base_price": 20_000_000},
    ).json()
    p3 = client.post(
        f"/api/auctions/{room_id}/players",
        headers=host_headers,
        json={"name": "Alex Keeper", "role": "Wicketkeeper", "country": "Australia", "base_price": 1_000_000},
    ).json()
    p4 = client.post(
        f"/api/auctions/{room_id}/players",
        headers=host_headers,
        json={"name": "Unsold Guy", "role": "All-rounder", "country": "England", "base_price": 5_000_000},
    ).json()

    # Upload player photo
    photo_res = client.post(
        f"/api/auctions/{room_id}/players/{p1['id']}/photo",
        headers=host_headers,
        files={"file": ("rahul.png", _make_test_png(), "image/png")},
    )
    assert photo_res.status_code == 200
    photo_url = photo_res.json()["photo_url"]
    assert photo_url.startswith("/uploads/players/")
    assert client.get(photo_url).status_code == 200

    # Edit player name & base price
    edit_res = client.patch(
        f"/api/auctions/{room_id}/players/{p1['id']}",
        headers=host_headers,
        json={"name": "Rahul Sharma Jr", "base_price": 2_000_000},
    )
    assert edit_res.status_code == 200
    assert edit_res.json()["name"] == "Rahul Sharma Jr"

    # 10: Approve both teams
    assert client.post(
        f"/api/auctions/{room_id}/teams/{t1['id']}/approve",
        headers=host_headers,
        json={"action": "approve"},
    ).status_code == 200
    assert client.post(
        f"/api/auctions/{room_id}/teams/{t2['id']}/approve",
        headers=host_headers,
        json={"action": "approve"},
    ).status_code == 200

    # 11: Start auction
    start_res = client.post(f"/api/auctions/{room_id}/start", headers=host_headers)
    assert start_res.status_code == 200
    assert start_res.json()["auction"]["status"] == "live"

    # Start bidding for Player 1
    assert client.post(f"/api/auctions/{room_id}/bidding/start", headers=host_headers).status_code == 200

    # 12, 13, 14, 15, 23: WebSocket real-time bidding, timer reset, invalid bid rejection, reconnect
    with client.websocket_connect(f"/ws/{room_id}") as ws1, client.websocket_connect(f"/ws/{room_id}") as ws2:
        init1 = ws1.receive_json()
        init2 = ws2.receive_json()
        assert init1["type"] == "state_sync"
        assert init2["type"] == "state_sync"
        assert init1["data"]["current_player"]["id"] == p1["id"]

        # Team 1 places opening bid (₹20 L) via WebSocket
        ws1.send_json({"type": "place_bid", "team_token": t1_token})
        msg_bid1 = ws1.receive_json()
        assert msg_bid1["type"] == "bid_placed"
        assert msg_bid1["data"]["amount"] == 2_000_000

        # Consume Team 1's broadcast on both sockets
        sync1 = ws1.receive_json()
        assert sync1["type"] == "state_sync"
        assert sync1["data"]["auction"]["timer_remaining_seconds"] == 20
        assert ws2.receive_json()["type"] == "bid_placed"
        assert ws2.receive_json()["type"] == "state_sync"

        # Duplicate bid by Team 1 rejected
        ws1.send_json({"type": "place_bid", "team_token": t1_token})
        err_msg = ws1.receive_json()
        assert err_msg["type"] == "bid_error"

        # Team 2 places bid (₹25 L)
        ws2.send_json({"type": "place_bid", "team_token": t2_token})
        found_bid2 = False
        for _ in range(5):
            m = ws2.receive_json()
            if m["type"] == "bid_placed":
                assert m["data"]["amount"] == 2_500_000
                found_bid2 = True
                break
        assert found_bid2

    # 17: Mark Player 1 SOLD to Team 2 for ₹25 L
    sold1 = client.post(f"/api/auctions/{room_id}/bidding/sold", headers=host_headers)
    assert sold1.status_code == 200
    snap1 = sold1.json()
    t2_after = next(t for t in snap1["teams"] if t["id"] == t2["id"])
    assert t2_after["total_spent"] == 2_500_000
    assert t2_after["remaining_purse"] == 47_500_000

    # Move to Player 2 (₹2 Cr base price) and test budget overspend prevention
    client.post(f"/api/auctions/{room_id}/next-player?auto_start=true", headers=host_headers)
    # Team 1 bids ₹2 Cr
    b_p2 = client.post(
        f"/api/auctions/{room_id}/bid",
        headers={"X-Team-Token": t1_token},
        json={},
    )
    assert b_p2.status_code == 200
    # Team 2 tries to bid ₹6 Cr (> remaining purse ₹4.75 Cr) -> must be rejected!
    overspend = client.post(
        f"/api/auctions/{room_id}/bid",
        headers={"X-Team-Token": t2_token},
        json={"amount": 60_000_000},
    )
    assert overspend.status_code == 400
    client.post(f"/api/auctions/{room_id}/bidding/sold", headers=host_headers)

    # Player 3: sold to Team 1 for ₹25 L (equal price to Player 1 for shared rank test!)
    client.post(f"/api/auctions/{room_id}/next-player?auto_start=true", headers=host_headers)
    client.post(f"/api/auctions/{room_id}/bid", headers={"X-Team-Token": t2_token}, json={"amount": 2_000_000})
    client.post(f"/api/auctions/{room_id}/bid", headers={"X-Team-Token": t1_token}, json={"amount": 2_500_000})
    client.post(f"/api/auctions/{room_id}/bidding/sold", headers=host_headers)

    # 18: Player 4: UNSOLD (no bids)
    client.post(f"/api/auctions/{room_id}/next-player?auto_start=true", headers=host_headers)
    unsold_res = client.post(f"/api/auctions/{room_id}/bidding/unsold", headers=host_headers)
    assert unsold_res.status_code == 200

    # 19: Verify Bidding History
    bids_res = client.get(f"/api/auctions/{room_id}/bids?sort=chronological")
    assert bids_res.status_code == 200
    assert bids_res.json()["total"] == 5

    # 20: Verify Highest and Lowest Rankings (excludes UNSOLD, shared rank for ₹25 L)
    rank_res = client.get(f"/api/auctions/{room_id}/rankings").json()
    assert len(rank_res["highest"]) == 3
    assert rank_res["highest"][0]["sold_price"] == 20_000_000
    assert rank_res["highest"][1]["rank"] == 2
    assert rank_res["highest"][2]["rank"] == 2  # Shared rank!
    assert rank_res["lowest"][0]["rank"] == 1
    assert rank_res["lowest"][1]["rank"] == 1   # Shared rank!

    # 21: Verify Team-wise Statistics
    stats_res = client.get(f"/api/auctions/{room_id}/team-stats").json()["teams"]
    assert len(stats_res) == 2

    # 22: End Complete Auction & verify Final Results + Exports
    end_res = client.post(f"/api/auctions/{room_id}/end", headers=host_headers)
    assert end_res.status_code == 200
    assert end_res.json()["auction"]["status"] == "completed"

    final_res = client.get(f"/api/auctions/{room_id}/results").json()
    assert final_res["summary"]["total_sold"] == 3
    assert final_res["summary"]["total_unsold"] == 1

    assert client.get(f"/api/auctions/{room_id}/export/excel").status_code == 200
    assert client.get(f"/api/auctions/{room_id}/export/pdf").status_code == 200
    assert client.get(f"/api/auctions/{room_id}/export/bidding-history").status_code == 200
    assert client.get(f"/api/auctions/{room_id}/export/team-lists").status_code == 200

    # 23: Reconnect check after refresh
    with client.websocket_connect(f"/ws/{room_id}") as ws_re:
        re_sync = ws_re.receive_json()
        assert re_sync["type"] == "state_sync"
        assert re_sync["data"]["auction"]["status"] == "completed"
        assert re_sync["data"]["progress"]["sold_count"] == 3

    # 24: Database persistence verification
    db = SessionLocal()
    try:
        auc = db.query(Auction).filter(Auction.room_id == room_id).first()
        assert auc is not None
        assert auc.status == "completed"
        assert db.query(Team).filter(Team.auction_id == auc.id).count() == 2
        assert db.query(Player).filter(Player.auction_id == auc.id).count() == 4
        assert db.query(Bid).filter(Bid.auction_id == auc.id).count() == 5
        assert db.query(TeamPlayer).filter(TeamPlayer.auction_id == auc.id).count() == 3
    finally:
        db.close()


def test_cors_origins_allowed():
    for origin in ("http://localhost:5173", "http://127.0.0.1:5173"):
        resp = client.options(
            "/api/auctions",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "Content-Type, X-Host-Token",
            },
        )
        assert resp.status_code == 200
        assert resp.headers.get("access-control-allow-origin") == origin
        assert resp.headers.get("access-control-allow-credentials") == "true"
