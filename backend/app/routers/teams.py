from typing import Optional
from fastapi import APIRouter, Depends, File, Header, HTTPException, UploadFile, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Auction, HostSession, Team
from app.schemas import TeamApproveRequest, TeamJoinRequest, TeamJoinResponse, TeamPublic
from app.security import (
    enforce_rate_limit,
    generate_token,
    get_auction_or_404,
    hash_token,
    require_host,
    verify_host_token,
    verify_team_token,
)
from app.services.auction_service import log_event, serialize_team
from app.services.storage import save_uploaded_image
from app.ws_manager import ws_manager

router = APIRouter(prefix="/api/auctions/{room_id}/teams", tags=["teams"], dependencies=[Depends(enforce_rate_limit)])


@router.post("/join", response_model=TeamJoinResponse, status_code=status.HTTP_201_CREATED)
async def join_auction_as_team(
    room_id: str,
    payload: TeamJoinRequest,
    db: Session = Depends(get_db),
):
    auction = get_auction_or_404(room_id, db)
    if auction.status in ("live", "paused", "completed"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot join after the auction has started",
        )

    existing_teams = (
        db.query(Team)
        .filter(Team.auction_id == auction.id)
        .order_by(Team.slot_number)
        .all()
    )

    # Reject if 2 teams already occupy both slots (pending or approved)
    active_slots = {t.slot_number for t in existing_teams if t.status != "rejected"}
    if len(active_slots) >= 2:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This auction already has 2 teams. No third team can join.",
        )

    for t in existing_teams:
        if t.status != "rejected" and t.name.lower() == payload.name.lower():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Both team names must be different. This team name is already taken.",
            )

    slot_number = 1 if 1 not in active_slots else 2
    # Clean up any previously rejected team in this slot
    rejected = (
        db.query(Team)
        .filter(Team.auction_id == auction.id, Team.slot_number == slot_number, Team.status == "rejected")
        .first()
    )
    if rejected:
        db.delete(rejected)
        db.flush()

    raw_team_token = generate_token()
    team = Team(
        auction_id=auction.id,
        slot_number=slot_number,
        name=payload.name,
        session_token_hash=hash_token(raw_team_token),
        status="pending",
        initial_purse=auction.initial_purse,
        remaining_purse=auction.initial_purse,
        total_spent=0,
    )
    db.add(team)
    db.flush()
    log_event(
        db,
        auction.id,
        "team_joined",
        "team",
        team.id,
        {"team_id": team.id, "team_name": team.name, "slot_number": slot_number},
    )
    db.commit()
    db.refresh(team)

    await ws_manager.broadcast_state(auction.room_id, db)
    return TeamJoinResponse(
        team=TeamPublic(**serialize_team(db, team)),
        team_token=raw_team_token,
    )


@router.post("/{team_id}/logo")
async def upload_team_logo(
    room_id: str,
    team_id: int,
    file: UploadFile = File(...),
    x_host_token: Optional[str] = Header(default=None, alias="X-Host-Token"),
    x_team_token: Optional[str] = Header(default=None, alias="X-Team-Token"),
    db: Session = Depends(get_db),
):
    auction = get_auction_or_404(room_id, db)
    team = db.query(Team).filter(Team.id == team_id, Team.auction_id == auction.id).first()
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")

    is_host = verify_host_token(db, auction, x_host_token) is not None
    caller_team = verify_team_token(db, auction, x_team_token)
    if not is_host and (not caller_team or caller_team.id != team.id):
        raise HTTPException(status_code=403, detail="Not authorized to update this team's logo")

    logo_url = await save_uploaded_image(file, "teams")
    team.logo_path = logo_url
    db.commit()

    await ws_manager.broadcast_state(auction.room_id, db)
    return serialize_team(db, team)


@router.post("/{team_id}/approve")
async def approve_or_reject_team(
    room_id: str,
    team_id: int,
    payload: TeamApproveRequest,
    auth: tuple[Auction, HostSession] = Depends(require_host),
    db: Session = Depends(get_db),
):
    auction, _ = auth
    team = db.query(Team).filter(Team.id == team_id, Team.auction_id == auction.id).first()
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")

    if payload.action == "approve":
        team.status = "approved"
        log_event(db, auction.id, "team_approved", "host", team.id, {"team_name": team.name})
        db.commit()
    else:
        team_name = team.name
        db.delete(team)
        log_event(db, auction.id, "team_rejected", "host", team_id, {"team_name": team_name})
        db.commit()

    await ws_manager.broadcast_state(auction.room_id, db)
    return {"status": "ok", "action": payload.action}
