import json
import re
import secrets
import string
from typing import Any, Optional
from sqlalchemy.orm import Session
from app.models import (
    Auction,
    AuctionEvent,
    AuctionResult,
    Bid,
    Player,
    Team,
    TeamPlayer,
    utcnow,
)


def format_inr(amount: Optional[int]) -> str:
    if amount is None:
        return "₹0"
    if amount >= 10_000_000:
        cr = amount / 10_000_000
        return f"₹{cr:.2f} Cr".rstrip("0").rstrip(".") + (" Cr" if not f"₹{cr:.2f}".rstrip("0").endswith("Cr") else "")
    if amount >= 100_000:
        lakh = amount / 100_000
        s = f"{lakh:.2f}".rstrip("0").rstrip(".")
        return f"₹{s} L"
    return f"₹{amount:,}"


def format_inr_clean(amount: Optional[int]) -> str:
    if amount is None:
        return "₹0"
    if amount >= 10_000_000:
        cr = amount / 10_000_000
        s = f"{cr:.2f}".rstrip("0").rstrip(".")
        return f"₹{s} Cr"
    if amount >= 100_000:
        lakh = amount / 100_000
        s = f"{lakh:.2f}".rstrip("0").rstrip(".")
        return f"₹{s} L"
    return f"₹{amount:,}"


def generate_unique_room_id(db: Session, auction_name: str) -> str:
    words = re.findall(r"[A-Za-z0-9]+", auction_name.upper())
    prefix = ""
    year_part = ""
    for w in words:
        if w.isdigit() and len(w) == 4:
            year_part = w
        elif len(prefix) < 4:
            prefix += w[0]
    if len(prefix) < 2:
        prefix = (words[0][:4] if words else "AUC")
    base = f"{prefix}{year_part}"[:12]
    if len(base) < 4:
        base = base + "".join(secrets.choice(string.ascii_uppercase + string.digits) for _ in range(4))

    candidate = base
    while db.query(Auction).filter(Auction.room_id == candidate).first():
        suffix = "".join(secrets.choice(string.ascii_uppercase + string.digits) for _ in range(3))
        candidate = f"{base[:9]}{suffix}"
    return candidate


def log_event(
    db: Session,
    auction_id: int,
    event_type: str,
    actor_type: str,
    actor_id: Optional[int] = None,
    payload: Optional[dict[str, Any]] = None,
) -> AuctionEvent:
    ev = AuctionEvent(
        auction_id=auction_id,
        event_type=event_type,
        actor_type=actor_type,
        actor_id=actor_id,
        payload_json=json.dumps(payload or {}, default=str),
    )
    db.add(ev)
    return ev


def serialize_team(db: Session, team: Team) -> dict[str, Any]:
    purchases = (
        db.query(TeamPlayer)
        .filter(TeamPlayer.team_id == team.id)
        .all()
    )
    prices = [p.purchase_price for p in purchases]
    return {
        "id": team.id,
        "auction_id": team.auction_id,
        "slot_number": team.slot_number,
        "name": team.name,
        "logo_url": team.logo_path,
        "status": team.status,
        "initial_purse": team.initial_purse,
        "remaining_purse": team.remaining_purse,
        "total_spent": team.total_spent,
        "players_purchased": len(purchases),
        "highest_purchase": max(prices) if prices else None,
        "lowest_purchase": min(prices) if prices else None,
    }


def serialize_player(player: Player, team_map: dict[int, Team]) -> dict[str, Any]:
    sold_team = team_map.get(player.sold_team_id) if player.sold_team_id else None
    return {
        "id": player.id,
        "auction_id": player.auction_id,
        "name": player.name,
        "photo_url": player.photo_path,
        "role": player.role,
        "country": player.country,
        "base_price": player.base_price,
        "display_order": player.display_order,
        "status": player.status,
        "sold_price": player.sold_price,
        "sold_team_id": player.sold_team_id,
        "sold_team_name": sold_team.name if sold_team else None,
    }


def serialize_bid(bid: Bid, player: Player, team: Team) -> dict[str, Any]:
    return {
        "id": bid.id,
        "auction_id": bid.auction_id,
        "player_id": bid.player_id,
        "player_name": player.name,
        "player_photo_url": player.photo_path,
        "base_price": player.base_price,
        "bid_number": bid.bid_number,
        "team_id": bid.team_id,
        "team_name": team.name,
        "amount": bid.amount,
        "is_winning_bid": bid.is_winning_bid,
        "player_status": player.status,
        "created_at": bid.created_at.isoformat() if bid.created_at else None,
    }


def get_next_valid_bid_amount(auction: Auction, current_player: Optional[Player]) -> Optional[int]:
    if not current_player or current_player.status != "bidding":
        return None
    if auction.current_highest_bid is None:
        return current_player.base_price
    return auction.current_highest_bid + auction.bid_increment


def build_auction_snapshot(db: Session, auction: Auction) -> dict[str, Any]:
    teams = db.query(Team).filter(Team.auction_id == auction.id).order_by(Team.slot_number).all()
    team_map = {t.id: t for t in teams}
    players = (
        db.query(Player)
        .filter(Player.auction_id == auction.id)
        .order_by(Player.display_order, Player.id)
        .all()
    )
    player_map = {p.id: p for p in players}

    current_player = player_map.get(auction.current_player_id) if auction.current_player_id else None
    current_highest_team = team_map.get(auction.current_highest_team_id) if auction.current_highest_team_id else None

    sold_count = sum(1 for p in players if p.status == "sold")
    unsold_count = sum(1 for p in players if p.status == "unsold")
    auctioned_count = sold_count + unsold_count
    current_player_number = None
    if current_player:
        for idx, p in enumerate(players, start=1):
            if p.id == current_player.id:
                current_player_number = idx
                break

    current_player_bids = []
    if current_player:
        bids = (
            db.query(Bid)
            .filter(Bid.auction_id == auction.id, Bid.player_id == current_player.id)
            .order_by(Bid.bid_number.desc())
            .all()
        )
        current_player_bids = [
            serialize_bid(b, current_player, team_map[b.team_id])
            for b in bids
            if b.team_id in team_map
        ]

    return {
        "auction": {
            "id": auction.id,
            "room_id": auction.room_id,
            "name": auction.name,
            "initial_purse": auction.initial_purse,
            "bid_increment": auction.bid_increment,
            "timer_seconds": auction.timer_seconds,
            "max_base_price": auction.max_base_price,
            "status": auction.status,
            "current_player_id": auction.current_player_id,
            "current_highest_bid": auction.current_highest_bid,
            "current_highest_team_id": auction.current_highest_team_id,
            "current_highest_team_name": current_highest_team.name if current_highest_team else None,
            "next_valid_bid": get_next_valid_bid_amount(auction, current_player),
            "timer_remaining_seconds": auction.timer_remaining_seconds,
            "timer_running": auction.timer_running,
            "created_at": auction.created_at.isoformat() if auction.created_at else None,
            "ended_at": auction.ended_at.isoformat() if auction.ended_at else None,
        },
        "teams": [serialize_team(db, t) for t in teams],
        "players": [serialize_player(p, team_map) for p in players],
        "current_player": serialize_player(current_player, team_map) if current_player else None,
        "current_player_bids": current_player_bids,
        "progress": {
            "total_players": len(players),
            "current_player_number": current_player_number,
            "auctioned_count": auctioned_count,
            "sold_count": sold_count,
            "unsold_count": unsold_count,
            "remaining_count": sum(1 for p in players if p.status == "pending"),
        },
    }


def compute_rankings(db: Session, auction: Auction) -> dict[str, list[dict[str, Any]]]:
    teams = db.query(Team).filter(Team.auction_id == auction.id).all()
    team_map = {t.id: t for t in teams}
    sold_players = (
        db.query(Player)
        .filter(Player.auction_id == auction.id, Player.status == "sold", Player.sold_price.isnot(None))
        .all()
    )

    def _assign_ranks(ordered: list[Player]) -> list[dict[str, Any]]:
        ranked = []
        last_price = None
        current_rank = 0
        for idx, p in enumerate(ordered, start=1):
            if p.sold_price != last_price:
                current_rank = idx
                last_price = p.sold_price
            team = team_map.get(p.sold_team_id)
            ranked.append({
                "rank": current_rank,
                "player_id": p.id,
                "player_name": p.name,
                "photo_url": p.photo_path,
                "role": p.role,
                "country": p.country,
                "base_price": p.base_price,
                "sold_price": p.sold_price,
                "team_id": p.sold_team_id,
                "team_name": team.name if team else None,
                "team_logo_url": team.logo_path if team else None,
            })
        return ranked

    highest = sorted(sold_players, key=lambda p: (-p.sold_price, p.id))
    lowest = sorted(sold_players, key=lambda p: (p.sold_price, p.id))
    return {
        "highest": _assign_ranks(highest),
        "lowest": _assign_ranks(lowest),
    }


def compute_team_stats(db: Session, auction: Auction) -> list[dict[str, Any]]:
    teams = db.query(Team).filter(Team.auction_id == auction.id).order_by(Team.slot_number).all()
    players = db.query(Player).filter(Player.auction_id == auction.id).all()
    player_map = {p.id: p for p in players}
    all_bids = db.query(Bid).filter(Bid.auction_id == auction.id).all()

    stats_list = []
    for team in teams:
        team_bids = [b for b in all_bids if b.team_id == team.id]
        bid_player_ids = {b.player_id for b in team_bids}
        purchased_players = [p for p in players if p.status == "sold" and p.sold_team_id == team.id]
        purchased_ids = {p.id for p in purchased_players}
        players_lost_after_bidding = sum(
            1
            for pid in bid_player_ids
            if pid not in purchased_ids and player_map.get(pid) and player_map[pid].status in ("sold", "unsold")
        )
        bids_won = sum(1 for b in team_bids if b.is_winning_bid)
        bids_lost = len(team_bids) - bids_won
        prices = [p.sold_price for p in purchased_players if p.sold_price is not None]
        avg_price = round(sum(prices) / len(prices)) if prices else 0

        stats_list.append({
            "team_id": team.id,
            "slot_number": team.slot_number,
            "team_name": team.name,
            "logo_url": team.logo_path,
            "status": team.status,
            "initial_purse": team.initial_purse,
            "total_spent": team.total_spent,
            "remaining_purse": team.remaining_purse,
            "total_bids_placed": len(team_bids),
            "total_players_purchased": len(purchased_players),
            "players_lost_after_bidding": players_lost_after_bidding,
            "highest_successful_bid": max(prices) if prices else None,
            "lowest_successful_bid": min(prices) if prices else None,
            "average_purchase_price": avg_price,
            "bids_won": bids_won,
            "bids_lost": bids_lost,
        })
    return stats_list


def finalize_auction(db: Session, auction: Auction) -> AuctionResult:
    players = db.query(Player).filter(Player.auction_id == auction.id).all()
    teams = db.query(Team).filter(Team.auction_id == auction.id).order_by(Team.slot_number).all()
    sold_players = [p for p in players if p.status == "sold" and p.sold_price is not None]
    unsold_players = [p for p in players if p.status == "unsold"]
    auctioned_count = len(sold_players) + len(unsold_players)
    total_spending = sum(p.sold_price for p in sold_players)

    highest_player = max(sold_players, key=lambda p: p.sold_price) if sold_players else None
    lowest_player = min(sold_players, key=lambda p: p.sold_price) if sold_players else None

    highest_spending_team = max(teams, key=lambda t: t.total_spent) if teams else None
    team_counts = {
        t.id: sum(1 for p in sold_players if p.sold_team_id == t.id)
        for t in teams
    }
    most_players_team = max(teams, key=lambda t: team_counts.get(t.id, 0)) if teams else None

    summary = {
        "total_players": len(players),
        "total_auctioned": auctioned_count,
        "total_sold": len(sold_players),
        "total_unsold": len(unsold_players),
        "total_spending": total_spending,
        "highest_player_name": highest_player.name if highest_player else None,
        "highest_player_price": highest_player.sold_price if highest_player else None,
        "lowest_player_name": lowest_player.name if lowest_player else None,
        "lowest_player_price": lowest_player.sold_price if lowest_player else None,
        "highest_spending_team_name": highest_spending_team.name if highest_spending_team else None,
        "most_players_team_name": most_players_team.name if most_players_team else None,
    }

    existing = db.query(AuctionResult).filter(AuctionResult.auction_id == auction.id).first()
    if existing:
        existing.total_players = len(players)
        existing.total_auctioned = auctioned_count
        existing.total_sold = len(sold_players)
        existing.total_unsold = len(unsold_players)
        existing.total_spending = total_spending
        existing.highest_player_id = highest_player.id if highest_player else None
        existing.lowest_player_id = lowest_player.id if lowest_player else None
        existing.highest_spending_team_id = highest_spending_team.id if highest_spending_team else None
        existing.most_players_team_id = most_players_team.id if most_players_team else None
        existing.summary_json = json.dumps(summary)
        result = existing
    else:
        result = AuctionResult(
            auction_id=auction.id,
            total_players=len(players),
            total_auctioned=auctioned_count,
            total_sold=len(sold_players),
            total_unsold=len(unsold_players),
            total_spending=total_spending,
            highest_player_id=highest_player.id if highest_player else None,
            lowest_player_id=lowest_player.id if lowest_player else None,
            highest_spending_team_id=highest_spending_team.id if highest_spending_team else None,
            most_players_team_id=most_players_team.id if most_players_team else None,
            summary_json=json.dumps(summary),
        )
        db.add(result)

    auction.status = "completed"
    auction.timer_running = False
    auction.ended_at = utcnow()
    db.commit()
    db.refresh(result)
    return result
