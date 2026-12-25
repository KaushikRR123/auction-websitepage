import json
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import AuctionResult, Player, Team
from app.security import enforce_rate_limit, get_auction_or_404
from app.services.auction_service import (
    compute_rankings,
    compute_team_stats,
    serialize_player,
    serialize_team,
)

router = APIRouter(prefix="/api/auctions/{room_id}", tags=["analytics"], dependencies=[Depends(enforce_rate_limit)])


@router.get("/rankings")
def get_price_rankings(room_id: str, db: Session = Depends(get_db)):
    auction = get_auction_or_404(room_id, db)
    return compute_rankings(db, auction)


@router.get("/team-stats")
def get_team_statistics(room_id: str, db: Session = Depends(get_db)):
    auction = get_auction_or_404(room_id, db)
    return {"teams": compute_team_stats(db, auction)}


@router.get("/results")
def get_final_results(room_id: str, db: Session = Depends(get_db)):
    auction = get_auction_or_404(room_id, db)
    teams = db.query(Team).filter(Team.auction_id == auction.id).order_by(Team.slot_number).all()
    team_map = {t.id: t for t in teams}
    players = (
        db.query(Player)
        .filter(Player.auction_id == auction.id)
        .order_by(Player.display_order, Player.id)
        .all()
    )

    sold_players = [p for p in players if p.status == "sold" and p.sold_price is not None]
    unsold_players = [p for p in players if p.status == "unsold"]
    auctioned_count = len(sold_players) + len(unsold_players)
    total_spending = sum(p.sold_price for p in sold_players)

    highest_player = max(sold_players, key=lambda p: p.sold_price) if sold_players else None
    lowest_player = min(sold_players, key=lambda p: p.sold_price) if sold_players else None
    highest_spending_team = max(teams, key=lambda t: t.total_spent) if teams else None
    most_players_team = (
        max(teams, key=lambda t: sum(1 for p in sold_players if p.sold_team_id == t.id))
        if teams
        else None
    )

    team_rosters = []
    for t in teams:
        t_players = [serialize_player(p, team_map) for p in sold_players if p.sold_team_id == t.id]
        team_rosters.append({
            "team": serialize_team(db, t),
            "players": t_players,
        })

    saved_result = db.query(AuctionResult).filter(AuctionResult.auction_id == auction.id).first()

    return {
        "auction": {
            "room_id": auction.room_id,
            "name": auction.name,
            "status": auction.status,
            "ended_at": auction.ended_at.isoformat() if auction.ended_at else None,
        },
        "team_rosters": team_rosters,
        "unsold_players": [serialize_player(p, team_map) for p in unsold_players],
        "summary": {
            "total_players": len(players),
            "total_auctioned": auctioned_count,
            "total_sold": len(sold_players),
            "total_unsold": len(unsold_players),
            "total_spending": total_spending,
            "highest_player": serialize_player(highest_player, team_map) if highest_player else None,
            "lowest_player": serialize_player(lowest_player, team_map) if lowest_player else None,
            "highest_spending_team": serialize_team(db, highest_spending_team) if highest_spending_team else None,
            "most_players_team": serialize_team(db, most_players_team) if most_players_team else None,
            "saved_summary": json.loads(saved_result.summary_json) if saved_result else None,
        },
        "rankings": compute_rankings(db, auction),
        "team_stats": compute_team_stats(db, auction),
    }
