from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app.config import settings
from app.database import Base, SessionLocal, engine
from app.models import Auction
from app.routers import analytics, auctions, bidding, exports, players, teams
from app.security import verify_team_token
from app.services.auction_service import build_auction_snapshot
from app.ws_manager import process_team_bid, ws_manager

Base.metadata.create_all(bind=engine)
settings.upload_path.mkdir(parents=True, exist_ok=True)

app = FastAPI(title=settings.APP_NAME, version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=str(settings.upload_path)), name="uploads")

app.include_router(auctions.router)
app.include_router(teams.router)
app.include_router(players.router)
app.include_router(bidding.router)
app.include_router(analytics.router)
app.include_router(exports.router)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "app": settings.APP_NAME}


@app.websocket("/ws/{room_id}")
async def auction_websocket(websocket: WebSocket, room_id: str):
    key = room_id.upper()
    await ws_manager.connect(key, websocket)
    try:
        db = SessionLocal()
        try:
            auction = db.query(Auction).filter(Auction.room_id == key).first()
            if not auction:
                await websocket.send_json({"type": "error", "message": "Auction room not found"})
                await websocket.close(code=1008)
                return
            snapshot = build_auction_snapshot(db, auction)
            await websocket.send_json({"type": "state_sync", "data": snapshot})
            if auction.status == "live" and auction.timer_running:
                ws_manager.ensure_timer_running(key)
        finally:
            db.close()

        while True:
            msg = await websocket.receive_json()
            msg_type = msg.get("type")

            if msg_type == "ping":
                await websocket.send_json({"type": "pong"})
                continue

            if msg_type == "place_bid":
                team_token = msg.get("team_token")
                requested_amount = msg.get("amount")
                async with ws_manager.get_lock(key):
                    db = SessionLocal()
                    try:
                        auction = db.query(Auction).filter(Auction.room_id == key).first()
                        if not auction:
                            await websocket.send_json({"type": "bid_error", "message": "Auction not found"})
                            continue
                        team = verify_team_token(db, auction, team_token)
                        if not team:
                            await websocket.send_json({"type": "bid_error", "message": "Invalid team session token"})
                            continue
                        try:
                            bid_data = process_team_bid(db, auction, team, requested_amount)
                        except ValueError as e:
                            await websocket.send_json({"type": "bid_error", "message": str(e)})
                            continue

                        await ws_manager.broadcast(key, {"type": "bid_placed", "data": bid_data})
                        await ws_manager.broadcast_state(key, db)
                        ws_manager.ensure_timer_running(key)
                    finally:
                        db.close()
    except WebSocketDisconnect:
        ws_manager.disconnect(key, websocket)
    except Exception:
        ws_manager.disconnect(key, websocket)
