import hashlib
import secrets
import time
from collections import defaultdict, deque
from typing import Optional
from fastapi import Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session
from app.config import settings
from app.database import get_db
from app.models import Auction, HostSession, Team, utcnow


def generate_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def verify_host_token(db: Session, auction: Auction, raw_token: Optional[str]) -> Optional[HostSession]:
    if not raw_token:
        return None
    token_h = hash_token(raw_token.strip())
    session = (
        db.query(HostSession)
        .filter(HostSession.auction_id == auction.id, HostSession.token_hash == token_h)
        .first()
    )
    if session:
        session.last_active_at = utcnow()
        db.commit()
    return session


def verify_team_token(db: Session, auction: Auction, raw_token: Optional[str]) -> Optional[Team]:
    if not raw_token:
        return None
    token_h = hash_token(raw_token.strip())
    return (
        db.query(Team)
        .filter(Team.auction_id == auction.id, Team.session_token_hash == token_h)
        .first()
    )


def get_auction_or_404(room_id: str, db: Session) -> Auction:
    auction = db.query(Auction).filter(Auction.room_id == room_id.upper()).first()
    if not auction:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Auction room not found")
    return auction


def require_host(
    room_id: str,
    x_host_token: Optional[str] = Header(default=None, alias="X-Host-Token"),
    db: Session = Depends(get_db),
) -> tuple[Auction, HostSession]:
    auction = get_auction_or_404(room_id, db)
    session = verify_host_token(db, auction, x_host_token)
    if not session:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Host authorization required",
        )
    return auction, session


def require_approved_team(
    room_id: str,
    x_team_token: Optional[str] = Header(default=None, alias="X-Team-Token"),
    db: Session = Depends(get_db),
) -> tuple[Auction, Team]:
    auction = get_auction_or_404(room_id, db)
    team = verify_team_token(db, auction, x_team_token)
    if not team:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Valid team session token required",
        )
    if team.status != "approved":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Team is not approved by the host yet",
        )
    return auction, team


class InMemoryRateLimiter:
    def __init__(self, max_requests: int, window_seconds: int):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str) -> bool:
        now = time.monotonic()
        q = self._hits[key]
        cutoff = now - self.window_seconds
        while q and q[0] < cutoff:
            q.popleft()
        if len(q) >= self.max_requests:
            return False
        q.append(now)
        return True


rate_limiter = InMemoryRateLimiter(
    max_requests=settings.RATE_LIMIT_REQUESTS,
    window_seconds=settings.RATE_LIMIT_WINDOW_SECONDS,
)


async def enforce_rate_limit(request: Request):
    client_ip = request.client.host if request.client else "unknown"
    if not rate_limiter.check(client_ip):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many requests. Please slow down.",
        )
