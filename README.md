# Cricket Player Auction Website

Production-ready, real-time multiplayer Cricket Player Auction application inspired by the IPL auction experience.

## Features
- **Public Access & No Login**: Anyone with the invitation link can join as one of the two teams or watch live.
- **Private Host Control**: Host session token stored locally and validated on every host API call; never exposed in invitation URLs.
- **Exactly 2 Bidding Teams**: Enforced at database and API levels (`slot_number IN (1, 2)`), with host approval/rejection.
- **Player Management & Photo Upload**: Host manually adds players, uploads JPG/JPEG/PNG/WEBP photos (never auto-downloaded), sets base prices (max ₹2 Crore), and arranges player order.
- **Real-Time WebSocket Bidding**: Server-authoritative bid validation, simultaneous bid locking, countdown timer with reset on bid, pause/resume, and automatic SOLD/UNSOLD resolution.
- **Analytics & Exports**: Complete bidding history, highest/lowest sold rankings (shared ranks on ties, excluding unsold), team-wise comparison stats, player-wise history modal, and Excel/PDF/CSV exports.

## Local Development

### Backend
```powershell
cd d:\auction\backend
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

### Frontend
```powershell
cd d:\auction\frontend
npm run dev
```

Open `http://localhost:5173`.

## Running Tests
```powershell
cd d:\auction\backend
.\.venv\Scripts\pytest.exe -v
```

## Production Deployment (Docker + PostgreSQL + HTTPS)
1. Copy `.env.example` to `.env` and set `CORS_ORIGINS` and database credentials.
2. Run `docker compose up --build -d` (runs Alembic migrations automatically and starts PostgreSQL, FastAPI, and Nginx).
3. Place a TLS-terminating reverse proxy (e.g., Caddy, Traefik, or Cloud Load Balancer) in front of port `80` for HTTPS (`https://your-domain.com`) and WSS (`wss://`).
