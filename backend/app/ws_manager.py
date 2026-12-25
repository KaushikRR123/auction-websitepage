import asyncio
from collections import defaultdict
from typing import Any, Optional
from fastapi import WebSocket
from sqlalchemy.orm import Session
from app.database import SessionLocal
from app.models import Auction, Bid, Player, Team, TeamPlayer, utcnow
from app.services.auction_service import (
    build_auction_snapshot,
    get_next_valid_bid_amount,
    log_event,
    serialize_bid,
)


class RoomConnectionManager:
    def __init__(self):
        self.rooms: dict[str, set[WebSocket]] = defaultdict(set)
        self.locks: dict[str, asyncio.Lock] = defaultdict(asyncio.Lock)
        self.timer_tasks: dict[str, asyncio.Task] = {}

    def get_lock(self, room_id: str) -> asyncio.Lock:
        return self.locks[room_id.upper()]

    async def connect(self, room_id: str, websocket: WebSocket):
        await websocket.accept()
        self.rooms[room_id.upper()].add(websocket)

    def disconnect(self, room_id: str, websocket: WebSocket):
        key = room_id.upper()
        self.rooms[key].discard(websocket)

    async def broadcast(self, room_id: str, message: dict[str, Any]):
        key = room_id.upper()
        dead = []
        for ws in list(self.rooms[key]):
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.rooms[key].discard(ws)

    async def broadcast_state(self, room_id: str, db: Optional[Session] = None):
        key = room_id.upper()
        own_db = db is None
        session = db or SessionLocal()
        try:
            auction = session.query(Auction).filter(Auction.room_id == key).first()
            if not auction:
                return
            snapshot = build_auction_snapshot(session, auction)
            await self.broadcast(key, {"type": "state_sync", "data": snapshot})
        finally:
            if own_db:
                session.close()

    def ensure_timer_running(self, room_id: str):
        key = room_id.upper()
        existing = self.timer_tasks.get(key)
        if existing and not existing.done():
            return
        self.timer_tasks[key] = asyncio.create_task(self._timer_loop(key))

    def stop_timer_task(self, room_id: str):
        key = room_id.upper()
        task = self.timer_tasks.pop(key, None)
        if task and not task.done():
            task.cancel()

    async def _timer_loop(self, room_id: str):
        try:
            while True:
                await asyncio.sleep(1)
                async with self.get_lock(room_id):
                    db = SessionLocal()
                    try:
                        auction = db.query(Auction).filter(Auction.room_id == room_id).first()
                        if not auction or not auction.timer_running or auction.status != "live":
                            break
                        if auction.timer_remaining_seconds > 1:
                            auction.timer_remaining_seconds -= 1
                            auction.timer_updated_at = utcnow()
                            db.commit()
                            await self.broadcast(
                                room_id,
                                {
                                    "type": "timer_tick",
                                    "data": {
                                        "timer_remaining_seconds": auction.timer_remaining_seconds,
                                        "timer_running": True,
                                    },
                                },
                            )
                        else:
                            auction.timer_remaining_seconds = 0
                            auction.timer_running = False
                            auction.timer_updated_at = utcnow()
                            db.commit()
                            outcome = resolve_current_player_bidding(db, auction, actor_type="system")
                            snapshot = build_auction_snapshot(db, auction)
                            if outcome:
                                await self.broadcast(room_id, outcome)
                            await self.broadcast(room_id, {"type": "state_sync", "data": snapshot})
                            break
                    finally:
                        db.close()
        except asyncio.CancelledError:
            return


ws_manager = RoomConnectionManager()


def resolve_current_player_bidding(
    db: Session,
    auction: Auction,
    actor_type: str = "host",
    force_status: Optional[str] = None,
) -> Optional[dict[str, Any]]:
    """Finalize current player as SOLD or UNSOLD."""
    if not auction.current_player_id:
        return None
    player = db.query(Player).filter(Player.id == auction.current_player_id).first()
    if not player or player.status not in ("bidding", "pending"):
        return None

    auction.timer_running = False
    auction.timer_remaining_seconds = 0

    if force_status == "unsold" or not auction.current_highest_team_id or not auction.current_highest_bid:
        player.status = "unsold"
        player.sold_price = None
        player.sold_team_id = None
        log_event(
            db,
            auction.id,
            "player_unsold",
            actor_type,
            None,
            {"player_id": player.id, "player_name": player.name},
        )
        db.commit()
        return {
            "type": "player_unsold",
            "data": {
                "player_id": player.id,
                "player_name": player.name,
                "photo_url": player.photo_path,
                "role": player.role,
                "country": player.country,
                "base_price": player.base_price,
            },
        }

    winning_team = db.query(Team).filter(Team.id == auction.current_highest_team_id).first()
    if not winning_team:
        return None

    sold_price = auction.current_highest_bid
    if winning_team.remaining_purse < sold_price:
        raise ValueError("Winning team has insufficient purse")

    player.status = "sold"
    player.sold_price = sold_price
    player.sold_team_id = winning_team.id

    winning_team.remaining_purse -= sold_price
    winning_team.total_spent += sold_price

    # Mark winning bid
    latest_bid = (
        db.query(Bid)
        .filter(
            Bid.auction_id == auction.id,
            Bid.player_id == player.id,
            Bid.team_id == winning_team.id,
            Bid.amount == sold_price,
        )
        .order_by(Bid.bid_number.desc())
        .first()
    )
    if latest_bid:
        latest_bid.is_winning_bid = True

    existing_tp = db.query(TeamPlayer).filter(TeamPlayer.player_id == player.id).first()
    if not existing_tp:
        db.add(
            TeamPlayer(
                auction_id=auction.id,
                team_id=winning_team.id,
                player_id=player.id,
                purchase_price=sold_price,
            )
        )

    log_event(
        db,
        auction.id,
        "player_sold",
        actor_type,
        winning_team.id,
        {
            "player_id": player.id,
            "player_name": player.name,
            "team_id": winning_team.id,
            "team_name": winning_team.name,
            "sold_price": sold_price,
        },
    )
    db.commit()
    return {
        "type": "player_sold",
        "data": {
            "player_id": player.id,
            "player_name": player.name,
            "photo_url": player.photo_path,
            "role": player.role,
            "country": player.country,
            "team_id": winning_team.id,
            "team_name": winning_team.name,
            "team_logo_url": winning_team.logo_path,
            "sold_price": sold_price,
        },
    }


def process_team_bid(
    db: Session,
    auction: Auction,
    team: Team,
    requested_amount: Optional[int] = None,
) -> dict[str, Any]:
    if auction.status != "live":
        raise ValueError("Auction is not currently live")
    if team.status != "approved":
        raise ValueError("Team is not approved")
    if not auction.current_player_id:
        raise ValueError("No player is currently up for bidding")

    player = db.query(Player).filter(Player.id == auction.current_player_id).first()
    if not player or player.status != "bidding":
        raise ValueError("Bidding is not active for this player")
    if not auction.timer_running or auction.timer_remaining_seconds <= 0:
        raise ValueError("Bidding timer is paused or has expired")
    if auction.current_highest_team_id == team.id:
        raise ValueError("Your team already holds the highest bid")

    required_amount = get_next_valid_bid_amount(auction, player)
    if required_amount is None:
        raise ValueError("Cannot determine next valid bid")

    bid_amount = requested_amount if requested_amount is not None else required_amount
    if bid_amount < required_amount:
        raise ValueError(f"Bid must be at least {required_amount}")
    if team.remaining_purse < bid_amount:
        raise ValueError("Insufficient remaining purse for this bid")

    last_bid = (
        db.query(Bid)
        .filter(Bid.auction_id == auction.id, Bid.player_id == player.id)
        .order_by(Bid.bid_number.desc())
        .first()
    )
    next_seq = (last_bid.bid_number + 1) if last_bid else 1

    bid = Bid(
        auction_id=auction.id,
        player_id=player.id,
        team_id=team.id,
        bid_number=next_seq,
        amount=bid_amount,
        is_winning_bid=False,
    )
    db.add(bid)

    auction.current_highest_bid = bid_amount
    auction.current_highest_team_id = team.id
    auction.timer_remaining_seconds = auction.timer_seconds
    auction.timer_updated_at = utcnow()

    log_event(
        db,
        auction.id,
        "bid_placed",
        "team",
        team.id,
        {
            "player_id": player.id,
            "team_id": team.id,
            "team_name": team.name,
            "bid_number": next_seq,
            "amount": bid_amount,
        },
    )
    db.commit()
    db.refresh(bid)
    return serialize_bid(bid, player, team)
