from typing import Literal, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Auction, Bid, Player, Team
from app.schemas import PlaceBidRequest
from app.security import enforce_rate_limit, get_auction_or_404, require_approved_team
from app.services.auction_service import (
    build_auction_snapshot,
    serialize_bid,
    serialize_player,
)
from app.ws_manager import process_team_bid, ws_manager

router = APIRouter(prefix="/api/auctions/{room_id}", tags=["bidding"], dependencies=[Depends(enforce_rate_limit)])


@router.post("/bid")
async def place_bid(
    room_id: str,
    payload: PlaceBidRequest,
    auth: tuple[Auction, Team] = Depends(require_approved_team),
    db: Session = Depends(get_db),
):
    auction, team = auth
    async with ws_manager.get_lock(auction.room_id):
        db.refresh(auction)
        db.refresh(team)
        try:
            bid_data = process_team_bid(db, auction, team, payload.amount)
        except ValueError as e:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

        await ws_manager.broadcast(auction.room_id, {"type": "bid_placed", "data": bid_data})
        await ws_manager.broadcast_state(auction.room_id, db)

    ws_manager.ensure_timer_running(auction.room_id)
    return {"bid": bid_data, "snapshot": build_auction_snapshot(db, auction)}


@router.get("/bids")
def get_bidding_history(
    room_id: str,
    player_id: Optional[int] = None,
    sort: Literal["latest", "chronological"] = Query(default="latest"),
    db: Session = Depends(get_db),
):
    auction = get_auction_or_404(room_id, db)
    query = db.query(Bid).filter(Bid.auction_id == auction.id)
    if player_id is not None:
        query = query.filter(Bid.player_id == player_id)
    if sort == "latest":
        query = query.order_by(Bid.id.desc())
    else:
        query = query.order_by(Bid.id.asc())

    bids = query.all()
    players = {p.id: p for p in db.query(Player).filter(Player.auction_id == auction.id).all()}
    teams = {t.id: t for t in db.query(Team).filter(Team.auction_id == auction.id).all()}

    items = [
        serialize_bid(b, players[b.player_id], teams[b.team_id])
        for b in bids
        if b.player_id in players and b.team_id in teams
    ]
    return {"bids": items, "total": len(items)}


@router.get("/players/{player_id}/history")
def get_player_auction_history(
    room_id: str,
    player_id: int,
    db: Session = Depends(get_db),
):
    auction = get_auction_or_404(room_id, db)
    player = db.query(Player).filter(Player.id == player_id, Player.auction_id == auction.id).first()
    if not player:
        raise HTTPException(status_code=404, detail="Player not found")

    teams = {t.id: t for t in db.query(Team).filter(Team.auction_id == auction.id).all()}
    bids = (
        db.query(Bid)
        .filter(Bid.auction_id == auction.id, Bid.player_id == player.id)
        .order_by(Bid.bid_number.asc())
        .all()
    )
    return {
        "player": serialize_player(player, teams),
        "bids": [serialize_bid(b, player, teams[b.team_id]) for b in bids if b.team_id in teams],
    }
