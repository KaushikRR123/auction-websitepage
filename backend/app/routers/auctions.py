from typing import Optional
from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session
from app.config import settings
from app.database import get_db
from app.models import Auction, AuctionResult, HostSession, Player, Team, utcnow
from app.schemas import (
    AuctionCreate,
    AuctionCreateResponse,
    AuctionPublic,
    AuctionUpdate,
)
from app.security import (
    enforce_rate_limit,
    generate_token,
    get_auction_or_404,
    hash_token,
    require_host,
    verify_host_token,
    verify_team_token,
)
from app.services.auction_service import (
    build_auction_snapshot,
    finalize_auction,
    generate_unique_room_id,
    log_event,
)
from app.ws_manager import resolve_current_player_bidding, ws_manager

router = APIRouter(prefix="/api/auctions", tags=["auctions"], dependencies=[Depends(enforce_rate_limit)])


@router.post("", response_model=AuctionCreateResponse, status_code=status.HTTP_201_CREATED)
def create_auction(payload: AuctionCreate, db: Session = Depends(get_db)):
    if payload.max_base_price > settings.MAX_BASE_PRICE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Maximum base price cannot exceed ₹2 Crore (20,000,000)",
        )
    room_id = generate_unique_room_id(db, payload.name)
    auction = Auction(
        room_id=room_id,
        name=payload.name.strip(),
        initial_purse=payload.initial_purse,
        bid_increment=payload.bid_increment,
        timer_seconds=payload.timer_seconds,
        max_base_price=payload.max_base_price,
        status="lobby",
        timer_remaining_seconds=payload.timer_seconds,
        timer_running=False,
    )
    db.add(auction)
    db.flush()

    raw_host_token = generate_token()
    host_session = HostSession(
        auction_id=auction.id,
        token_hash=hash_token(raw_host_token),
    )
    db.add(host_session)
    log_event(
        db,
        auction.id,
        "auction_created",
        "host",
        None,
        {"room_id": room_id, "name": auction.name},
    )
    db.commit()
    db.refresh(auction)

    return AuctionCreateResponse(
        auction=AuctionPublic.model_validate(auction),
        invitation_path=f"/auction/{room_id}",
        host_token=raw_host_token,
    )


@router.get("")
def list_auctions(db: Session = Depends(get_db)):
    auctions = (
        db.query(Auction)
        .order_by(Auction.created_at.desc())
        .limit(20)
        .all()
    )
    items = []
    for a in auctions:
        teams = db.query(Team).filter(Team.auction_id == a.id).all()
        players_count = db.query(Player).filter(Player.auction_id == a.id).count()
        sold_count = db.query(Player).filter(Player.auction_id == a.id, Player.status == "sold").count()
        items.append({
            "room_id": a.room_id,
            "name": a.name,
            "status": a.status,
            "initial_purse": a.initial_purse,
            "teams": [t.name for t in teams],
            "total_players": players_count,
            "sold_players": sold_count,
            "created_at": a.created_at.isoformat() if a.created_at else None,
            "ended_at": a.ended_at.isoformat() if a.ended_at else None,
        })
    return {"auctions": items}


@router.get("/{room_id}")
def get_auction_state(room_id: str, db: Session = Depends(get_db)):
    auction = get_auction_or_404(room_id, db)
    return build_auction_snapshot(db, auction)


@router.get("/{room_id}/role")
def check_caller_role(
    room_id: str,
    x_host_token: Optional[str] = Header(default=None, alias="X-Host-Token"),
    x_team_token: Optional[str] = Header(default=None, alias="X-Team-Token"),
    db: Session = Depends(get_db),
):
    auction = get_auction_or_404(room_id, db)
    host_session = verify_host_token(db, auction, x_host_token)
    if host_session:
        return {"role": "host", "team_id": None, "team_status": None}
    team = verify_team_token(db, auction, x_team_token)
    if team:
        return {"role": "team", "team_id": team.id, "team_name": team.name, "team_status": team.status}
    return {"role": "spectator", "team_id": None, "team_status": None}


@router.patch("/{room_id}")
async def update_auction_details(
    room_id: str,
    payload: AuctionUpdate,
    auth: tuple[Auction, HostSession] = Depends(require_host),
    db: Session = Depends(get_db),
):
    auction, _ = auth
    if payload.name is not None:
        auction.name = payload.name.strip()
    if payload.bid_increment is not None:
        auction.bid_increment = payload.bid_increment
    if payload.timer_seconds is not None:
        auction.timer_seconds = payload.timer_seconds
        if not auction.timer_running:
            auction.timer_remaining_seconds = payload.timer_seconds
    if payload.max_base_price is not None:
        if payload.max_base_price > settings.MAX_BASE_PRICE:
            raise HTTPException(status_code=400, detail="Maximum base price cannot exceed ₹2 Crore")
        auction.max_base_price = payload.max_base_price
    if payload.initial_purse is not None:
        if auction.status in ("live", "paused", "completed"):
            raise HTTPException(status_code=400, detail="Cannot change initial purse after auction has started")
        auction.initial_purse = payload.initial_purse
        for team in db.query(Team).filter(Team.auction_id == auction.id).all():
            team.initial_purse = payload.initial_purse
            team.remaining_purse = payload.initial_purse - team.total_spent

    auction.updated_at = utcnow()
    db.commit()
    await ws_manager.broadcast_state(auction.room_id, db)
    return build_auction_snapshot(db, auction)


@router.post("/{room_id}/start")
async def start_auction(
    room_id: str,
    auth: tuple[Auction, HostSession] = Depends(require_host),
    db: Session = Depends(get_db),
):
    auction, _ = auth
    if auction.status == "completed":
        raise HTTPException(status_code=400, detail="Auction is already completed")

    approved_teams = (
        db.query(Team)
        .filter(Team.auction_id == auction.id, Team.status == "approved")
        .all()
    )
    if len(approved_teams) != 2:
        raise HTTPException(
            status_code=400,
            detail="Exactly two approved teams are required before starting the auction",
        )

    players = (
        db.query(Player)
        .filter(Player.auction_id == auction.id)
        .order_by(Player.display_order, Player.id)
        .all()
    )
    if not players:
        raise HTTPException(status_code=400, detail="Add at least one player before starting the auction")

    auction.status = "live"
    if not auction.current_player_id:
        first_pending = next((p for p in players if p.status == "pending"), None)
        if first_pending:
            auction.current_player_id = first_pending.id
            auction.current_highest_bid = None
            auction.current_highest_team_id = None
            auction.timer_remaining_seconds = auction.timer_seconds
            auction.timer_running = False

    log_event(db, auction.id, "auction_started", "host", None, {})
    db.commit()
    await ws_manager.broadcast_state(auction.room_id, db)
    return build_auction_snapshot(db, auction)


@router.post("/{room_id}/pause")
async def pause_auction(
    room_id: str,
    auth: tuple[Auction, HostSession] = Depends(require_host),
    db: Session = Depends(get_db),
):
    auction, _ = auth
    if auction.status != "live":
        raise HTTPException(status_code=400, detail="Auction is not live")
    auction.status = "paused"
    auction.timer_running = False
    ws_manager.stop_timer_task(auction.room_id)
    log_event(db, auction.id, "auction_paused", "host", None, {})
    db.commit()
    await ws_manager.broadcast_state(auction.room_id, db)
    return build_auction_snapshot(db, auction)


@router.post("/{room_id}/resume")
async def resume_auction(
    room_id: str,
    auth: tuple[Auction, HostSession] = Depends(require_host),
    db: Session = Depends(get_db),
):
    auction, _ = auth
    if auction.status != "paused":
        raise HTTPException(status_code=400, detail="Auction is not paused")
    auction.status = "live"
    current_player = (
        db.query(Player).filter(Player.id == auction.current_player_id).first()
        if auction.current_player_id
        else None
    )
    if current_player and current_player.status == "bidding" and auction.timer_remaining_seconds > 0:
        auction.timer_running = True
        auction.timer_updated_at = utcnow()
        db.commit()
        ws_manager.ensure_timer_running(auction.room_id)
    else:
        db.commit()
    log_event(db, auction.id, "auction_resumed", "host", None, {})
    db.commit()
    await ws_manager.broadcast_state(auction.room_id, db)
    return build_auction_snapshot(db, auction)


@router.post("/{room_id}/bidding/start")
async def start_bidding_for_current_player(
    room_id: str,
    player_id: Optional[int] = None,
    auth: tuple[Auction, HostSession] = Depends(require_host),
    db: Session = Depends(get_db),
):
    auction, _ = auth
    if auction.status not in ("live", "paused"):
        raise HTTPException(status_code=400, detail="Start the auction first")
    auction.status = "live"

    async with ws_manager.get_lock(auction.room_id):
        target_id = player_id or auction.current_player_id
        if not target_id:
            next_p = (
                db.query(Player)
                .filter(Player.auction_id == auction.id, Player.status == "pending")
                .order_by(Player.display_order, Player.id)
                .first()
            )
            if not next_p:
                raise HTTPException(status_code=400, detail="No pending players left")
            target_id = next_p.id

        player = (
            db.query(Player)
            .filter(Player.id == target_id, Player.auction_id == auction.id)
            .first()
        )
        if not player:
            raise HTTPException(status_code=404, detail="Player not found")
        if player.status in ("sold", "unsold"):
            raise HTTPException(status_code=400, detail=f"Player is already {player.status}")

        player.status = "bidding"
        auction.current_player_id = player.id
        auction.current_highest_bid = None
        auction.current_highest_team_id = None
        auction.timer_remaining_seconds = auction.timer_seconds
        auction.timer_running = True
        auction.timer_updated_at = utcnow()
        log_event(
            db,
            auction.id,
            "bidding_started",
            "host",
            None,
            {"player_id": player.id, "player_name": player.name, "base_price": player.base_price},
        )
        db.commit()

    ws_manager.ensure_timer_running(auction.room_id)
    await ws_manager.broadcast_state(auction.room_id, db)
    return build_auction_snapshot(db, auction)


@router.post("/{room_id}/bidding/end")
async def end_bidding_for_current_player(
    room_id: str,
    auth: tuple[Auction, HostSession] = Depends(require_host),
    db: Session = Depends(get_db),
):
    auction, _ = auth
    ws_manager.stop_timer_task(auction.room_id)
    async with ws_manager.get_lock(auction.room_id):
        try:
            outcome = resolve_current_player_bidding(db, auction, actor_type="host")
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        if not outcome:
            raise HTTPException(status_code=400, detail="No active player to resolve")
        await ws_manager.broadcast(auction.room_id, outcome)
        await ws_manager.broadcast_state(auction.room_id, db)
    return build_auction_snapshot(db, auction)


@router.post("/{room_id}/bidding/sold")
async def mark_player_sold(
    room_id: str,
    auth: tuple[Auction, HostSession] = Depends(require_host),
    db: Session = Depends(get_db),
):
    auction, _ = auth
    if not auction.current_highest_team_id or not auction.current_highest_bid:
        raise HTTPException(status_code=400, detail="Cannot mark SOLD without a valid bid")
    ws_manager.stop_timer_task(auction.room_id)
    async with ws_manager.get_lock(auction.room_id):
        try:
            outcome = resolve_current_player_bidding(db, auction, actor_type="host", force_status="sold")
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        if not outcome:
            raise HTTPException(status_code=400, detail="No active player to mark SOLD")
        await ws_manager.broadcast(auction.room_id, outcome)
        await ws_manager.broadcast_state(auction.room_id, db)
    return build_auction_snapshot(db, auction)


@router.post("/{room_id}/bidding/unsold")
async def mark_player_unsold(
    room_id: str,
    auth: tuple[Auction, HostSession] = Depends(require_host),
    db: Session = Depends(get_db),
):
    auction, _ = auth
    ws_manager.stop_timer_task(auction.room_id)
    async with ws_manager.get_lock(auction.room_id):
        outcome = resolve_current_player_bidding(db, auction, actor_type="host", force_status="unsold")
        if not outcome:
            raise HTTPException(status_code=400, detail="No active player to mark UNSOLD")
        await ws_manager.broadcast(auction.room_id, outcome)
        await ws_manager.broadcast_state(auction.room_id, db)
    return build_auction_snapshot(db, auction)


@router.post("/{room_id}/next-player")
async def move_to_next_player(
    room_id: str,
    auto_start: bool = False,
    auth: tuple[Auction, HostSession] = Depends(require_host),
    db: Session = Depends(get_db),
):
    auction, _ = auth
    if auction.status == "completed":
        raise HTTPException(status_code=400, detail="Auction is already completed")

    ws_manager.stop_timer_task(auction.room_id)
    async with ws_manager.get_lock(auction.room_id):
        current_p = (
            db.query(Player).filter(Player.id == auction.current_player_id).first()
            if auction.current_player_id
            else None
        )
        if current_p and current_p.status == "bidding":
            raise HTTPException(
                status_code=400,
                detail="End bidding (mark SOLD or UNSOLD) for the current player before moving to next",
            )

        next_p = (
            db.query(Player)
            .filter(Player.auction_id == auction.id, Player.status == "pending")
            .order_by(Player.display_order, Player.id)
            .first()
        )
        if not next_p:
            auction.current_player_id = None
            auction.current_highest_bid = None
            auction.current_highest_team_id = None
            auction.timer_running = False
            auction.timer_remaining_seconds = 0
            db.commit()
            await ws_manager.broadcast_state(auction.room_id, db)
            return build_auction_snapshot(db, auction)

        auction.current_player_id = next_p.id
        auction.current_highest_bid = None
        auction.current_highest_team_id = None
        auction.timer_remaining_seconds = auction.timer_seconds
        if auto_start:
            auction.status = "live"
            next_p.status = "bidding"
            auction.timer_running = True
            auction.timer_updated_at = utcnow()
        else:
            auction.timer_running = False

        log_event(
            db,
            auction.id,
            "next_player_selected",
            "host",
            None,
            {"player_id": next_p.id, "player_name": next_p.name},
        )
        db.commit()

    if auto_start:
        ws_manager.ensure_timer_running(auction.room_id)
    await ws_manager.broadcast_state(auction.room_id, db)
    return build_auction_snapshot(db, auction)


@router.post("/{room_id}/end")
async def end_complete_auction(
    room_id: str,
    auth: tuple[Auction, HostSession] = Depends(require_host),
    db: Session = Depends(get_db),
):
    auction, _ = auth
    ws_manager.stop_timer_task(auction.room_id)
    async with ws_manager.get_lock(auction.room_id):
        current_p = (
            db.query(Player).filter(Player.id == auction.current_player_id).first()
            if auction.current_player_id
            else None
        )
        if current_p and current_p.status == "bidding":
            resolve_current_player_bidding(db, auction, actor_type="host")

        result = finalize_auction(db, auction)
        log_event(db, auction.id, "auction_completed", "host", None, {"result_id": result.id})
        db.commit()

    await ws_manager.broadcast(auction.room_id, {"type": "auction_completed", "data": {"room_id": auction.room_id}})
    await ws_manager.broadcast_state(auction.room_id, db)
    return build_auction_snapshot(db, auction)
