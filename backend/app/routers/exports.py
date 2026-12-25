import csv
import io
from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from openpyxl import Workbook
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Bid, Player, Team
from app.security import enforce_rate_limit, get_auction_or_404
from app.services.auction_service import compute_rankings, format_inr_clean

router = APIRouter(prefix="/api/auctions/{room_id}/export", tags=["exports"], dependencies=[Depends(enforce_rate_limit)])


@router.get("/excel")
def export_excel(room_id: str, db: Session = Depends(get_db)):
    auction = get_auction_or_404(room_id, db)
    teams = db.query(Team).filter(Team.auction_id == auction.id).order_by(Team.slot_number).all()
    team_map = {t.id: t for t in teams}
    players = db.query(Player).filter(Player.auction_id == auction.id).order_by(Player.display_order, Player.id).all()
    player_map = {p.id: p for p in players}
    bids = db.query(Bid).filter(Bid.auction_id == auction.id).order_by(Bid.id.asc()).all()
    rankings = compute_rankings(db, auction)

    wb = Workbook()
    ws_summary = wb.active
    ws_summary.title = "Auction Summary"
    sold = [p for p in players if p.status == "sold"]
    unsold = [p for p in players if p.status == "unsold"]
    ws_summary.append(["Auction Name", auction.name])
    ws_summary.append(["Room ID", auction.room_id])
    ws_summary.append(["Status", auction.status])
    ws_summary.append(["Total Players", len(players)])
    ws_summary.append(["Total Sold", len(sold)])
    ws_summary.append(["Total Unsold", len(unsold)])
    ws_summary.append(["Total Spending", format_inr_clean(sum(p.sold_price or 0 for p in sold))])
    ws_summary.append([])
    ws_summary.append(["Team", "Initial Purse", "Total Spent", "Remaining Purse", "Players Purchased"])
    for t in teams:
        cnt = sum(1 for p in sold if p.sold_team_id == t.id)
        ws_summary.append([
            t.name,
            format_inr_clean(t.initial_purse),
            format_inr_clean(t.total_spent),
            format_inr_clean(t.remaining_purse),
            cnt,
        ])

    for t in teams:
        ws_t = wb.create_sheet(title=f"Team - {t.name[:22]}")
        ws_t.append(["Player Name", "Role", "Country", "Base Price", "Sold Price"])
        for p in sold:
            if p.sold_team_id == t.id:
                ws_t.append([
                    p.name,
                    p.role,
                    p.country,
                    format_inr_clean(p.base_price),
                    format_inr_clean(p.sold_price),
                ])

    ws_rank = wb.create_sheet(title="Highest & Lowest")
    ws_rank.append(["Highest Sold Rankings"])
    ws_rank.append(["Rank", "Player", "Role", "Team", "Sold Price"])
    for r in rankings["highest"]:
        ws_rank.append([r["rank"], r["player_name"], r["role"], r["team_name"], format_inr_clean(r["sold_price"])])
    ws_rank.append([])
    ws_rank.append(["Lowest Sold Rankings"])
    ws_rank.append(["Rank", "Player", "Role", "Team", "Sold Price"])
    for r in rankings["lowest"]:
        ws_rank.append([r["rank"], r["player_name"], r["role"], r["team_name"], format_inr_clean(r["sold_price"])])

    ws_bids = wb.create_sheet(title="Bidding History")
    ws_bids.append(["Bid ID", "Player", "Bid No.", "Team", "Amount", "Winning Bid", "Timestamp"])
    for b in bids:
        p = player_map.get(b.player_id)
        t = team_map.get(b.team_id)
        ws_bids.append([
            b.id,
            p.name if p else b.player_id,
            b.bid_number,
            t.name if t else b.team_id,
            format_inr_clean(b.amount),
            "Yes" if b.is_winning_bid else "No",
            b.created_at.isoformat() if b.created_at else "",
        ])

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{auction.room_id}_auction_results.xlsx"'},
    )


@router.get("/pdf")
def export_pdf(room_id: str, db: Session = Depends(get_db)):
    auction = get_auction_or_404(room_id, db)
    teams = db.query(Team).filter(Team.auction_id == auction.id).order_by(Team.slot_number).all()
    players = db.query(Player).filter(Player.auction_id == auction.id).order_by(Player.display_order, Player.id).all()
    sold = [p for p in players if p.status == "sold"]
    unsold = [p for p in players if p.status == "unsold"]

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4)
    styles = getSampleStyleSheet()
    elements = [
        Paragraph(f"{auction.name} ({auction.room_id}) - Final Auction Report", styles["Title"]),
        Spacer(1, 12),
        Paragraph(
            f"Total Players: {len(players)} | Sold: {len(sold)} | Unsold: {len(unsold)} | "
            f"Total Spending: {format_inr_clean(sum(p.sold_price or 0 for p in sold))}",
            styles["Normal"],
        ),
        Spacer(1, 16),
    ]

    for t in teams:
        elements.append(Paragraph(
            f"Team: {t.name} (Spent: {format_inr_clean(t.total_spent)} | Remaining: {format_inr_clean(t.remaining_purse)})",
            styles["Heading2"],
        ))
        rows = [["Player", "Role", "Country", "Base Price", "Sold Price"]]
        for p in sold:
            if p.sold_team_id == t.id:
                rows.append([p.name, p.role, p.country, format_inr_clean(p.base_price), format_inr_clean(p.sold_price)])
        if len(rows) == 1:
            rows.append(["No players purchased", "-", "-", "-", "-"])
        table = Table(rows, repeatRows=1)
        table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
        ]))
        elements.append(table)
        elements.append(Spacer(1, 16))

    doc.build(elements)
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{auction.room_id}_auction_report.pdf"'},
    )


@router.get("/bidding-history")
def export_bidding_history_csv(room_id: str, db: Session = Depends(get_db)):
    auction = get_auction_or_404(room_id, db)
    players = {p.id: p for p in db.query(Player).filter(Player.auction_id == auction.id).all()}
    teams = {t.id: t for t in db.query(Team).filter(Team.auction_id == auction.id).all()}
    bids = db.query(Bid).filter(Bid.auction_id == auction.id).order_by(Bid.id.asc()).all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Player ID", "Player Name", "Base Price", "Bid No", "Team", "Bid Amount", "Winning Bid", "Player Status", "Timestamp"])
    for b in bids:
        p = players.get(b.player_id)
        t = teams.get(b.team_id)
        writer.writerow([
            b.player_id,
            p.name if p else "",
            p.base_price if p else "",
            b.bid_number,
            t.name if t else "",
            b.amount,
            b.is_winning_bid,
            p.status if p else "",
            b.created_at.isoformat() if b.created_at else "",
        ])

    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{auction.room_id}_bidding_history.csv"'},
    )


@router.get("/team-lists")
def export_team_lists_csv(room_id: str, db: Session = Depends(get_db)):
    auction = get_auction_or_404(room_id, db)
    teams = {t.id: t for t in db.query(Team).filter(Team.auction_id == auction.id).all()}
    players = db.query(Player).filter(Player.auction_id == auction.id).order_by(Player.display_order, Player.id).all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Team", "Player Name", "Role", "Country", "Base Price", "Sold Price", "Status"])
    for p in players:
        t = teams.get(p.sold_team_id) if p.sold_team_id else None
        writer.writerow([
            t.name if t else "UNSOLD/PENDING",
            p.name,
            p.role,
            p.country,
            p.base_price,
            p.sold_price or "",
            p.status,
        ])

    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{auction.room_id}_team_lists.csv"'},
    )
