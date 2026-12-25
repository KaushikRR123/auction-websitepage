from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.config import settings
from app.database import get_db
from app.models import Auction, HostSession, Player, Team
from app.schemas import PlayerCreate, PlayerReorderRequest, PlayerUpdate
from app.security import enforce_rate_limit, require_host
from app.services.auction_service import build_auction_snapshot, log_event, serialize_player
from app.services.storage import save_uploaded_image
from app.ws_manager import ws_manager

router = APIRouter(prefix="/api/auctions/{room_id}/players", tags=["players"], dependencies=[Depends(enforce_rate_limit)])


@router.post("", status_code=status.HTTP_201_CREATED)
async def add_player(
    room_id: str,
    payload: PlayerCreate,
    auth: tuple[Auction, HostSession] = Depends(require_host),
    db: Session = Depends(get_db),
):
    auction, _ = auth
    max_allowed = min(auction.max_base_price, settings.MAX_BASE_PRICE)
    if payload.base_price > max_allowed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Player base price cannot exceed {max_allowed} (₹2 Crore max)",
        )

    max_order = (
        db.query(func.max(Player.display_order))
        .filter(Player.auction_id == auction.id)
        .scalar()
    )
    next_order = (max_order + 1) if max_order is not None else 1

    player = Player(
        auction_id=auction.id,
        name=payload.name.strip(),
        role=payload.role,
        country=payload.country.strip(),
        base_price=payload.base_price,
        display_order=next_order,
        status="pending",
    )
    db.add(player)
    db.flush()
    log_event(
        db,
        auction.id,
        "player_added",
        "host",
        player.id,
        {"player_name": player.name, "base_price": player.base_price},
    )
    db.commit()
    db.refresh(player)

    team_map = {t.id: t for t in db.query(Team).filter(Team.auction_id == auction.id).all()}
    await ws_manager.broadcast_state(auction.room_id, db)
    return serialize_player(player, team_map)


@router.post("/{player_id}/photo")
async def upload_player_photo(
    room_id: str,
    player_id: int,
    file: UploadFile = File(...),
    auth: tuple[Auction, HostSession] = Depends(require_host),
    db: Session = Depends(get_db),
):
    auction, _ = auth
    player = db.query(Player).filter(Player.id == player_id, Player.auction_id == auction.id).first()
    if not player:
        raise HTTPException(status_code=404, detail="Player not found")

    photo_url = await save_uploaded_image(file, "players")
    player.photo_path = photo_url
    db.commit()
    db.refresh(player)

    team_map = {t.id: t for t in db.query(Team).filter(Team.auction_id == auction.id).all()}
    await ws_manager.broadcast_state(auction.room_id, db)
    return serialize_player(player, team_map)


@router.patch("/{player_id}")
async def update_player(
    room_id: str,
    player_id: int,
    payload: PlayerUpdate,
    auth: tuple[Auction, HostSession] = Depends(require_host),
    db: Session = Depends(get_db),
):
    auction, _ = auth
    player = db.query(Player).filter(Player.id == player_id, Player.auction_id == auction.id).first()
    if not player:
        raise HTTPException(status_code=404, detail="Player not found")
    if player.status == "sold":
        raise HTTPException(status_code=400, detail="Cannot edit a player who is already SOLD")

    if payload.base_price is not None:
        max_allowed = min(auction.max_base_price, settings.MAX_BASE_PRICE)
        if payload.base_price > max_allowed:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Player base price cannot exceed {max_allowed} (₹2 Crore max)",
            )
        player.base_price = payload.base_price
    if payload.name is not None:
        player.name = payload.name.strip()
    if payload.role is not None:
        player.role = payload.role
    if payload.country is not None:
        player.country = payload.country.strip()
    if payload.display_order is not None:
        player.display_order = payload.display_order

    db.commit()
    db.refresh(player)
    team_map = {t.id: t for t in db.query(Team).filter(Team.auction_id == auction.id).all()}
    await ws_manager.broadcast_state(auction.room_id, db)
    return serialize_player(player, team_map)


@router.delete("/{player_id}")
async def delete_player(
    room_id: str,
    player_id: int,
    auth: tuple[Auction, HostSession] = Depends(require_host),
    db: Session = Depends(get_db),
):
    auction, _ = auth
    player = db.query(Player).filter(Player.id == player_id, Player.auction_id == auction.id).first()
    if not player:
        raise HTTPException(status_code=404, detail="Player not found")
    if player.status in ("bidding", "sold"):
        raise HTTPException(status_code=400, detail=f"Cannot delete a player in {player.status} status")

    if auction.current_player_id == player.id:
        auction.current_player_id = None
        auction.current_highest_bid = None
        auction.current_highest_team_id = None

    db.delete(player)
    db.commit()
    await ws_manager.broadcast_state(auction.room_id, db)
    return {"status": "deleted", "player_id": player_id}


@router.post("/reorder")
async def reorder_players(
    room_id: str,
    payload: PlayerReorderRequest,
    auth: tuple[Auction, HostSession] = Depends(require_host),
    db: Session = Depends(get_db),
):
    auction, _ = auth
    players = db.query(Player).filter(Player.auction_id == auction.id).all()
    player_map = {p.id: p for p in players}
    for idx, pid in enumerate(payload.player_ids, start=1):
        if pid in player_map:
            player_map[pid].display_order = idx
    db.commit()
    await ws_manager.broadcast_state(auction.room_id, db)
    return build_auction_snapshot(db, auction)
