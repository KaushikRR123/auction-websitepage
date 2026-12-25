from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator
from app.config import settings


PlayerRole = Literal["Batsman", "Bowler", "All-rounder", "Wicketkeeper"]


class AuctionCreate(BaseModel):
    name: str = Field(..., min_length=3, max_length=160)
    initial_purse: int = Field(default=settings.DEFAULT_INITIAL_PURSE, gt=0)
    bid_increment: int = Field(default=settings.DEFAULT_BID_INCREMENT, gt=0)
    timer_seconds: int = Field(default=settings.DEFAULT_TIMER_SECONDS, ge=5, le=300)
    max_base_price: int = Field(default=settings.MAX_BASE_PRICE, gt=0, le=settings.MAX_BASE_PRICE)


class AuctionUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=3, max_length=160)
    initial_purse: Optional[int] = Field(default=None, gt=0)
    bid_increment: Optional[int] = Field(default=None, gt=0)
    timer_seconds: Optional[int] = Field(default=None, ge=5, le=300)
    max_base_price: Optional[int] = Field(default=None, gt=0, le=settings.MAX_BASE_PRICE)


class AuctionPublic(BaseModel):
    id: int
    room_id: str
    name: str
    initial_purse: int
    bid_increment: int
    timer_seconds: int
    max_base_price: int
    status: str
    current_player_id: Optional[int] = None
    current_highest_bid: Optional[int] = None
    current_highest_team_id: Optional[int] = None
    timer_remaining_seconds: int
    timer_running: bool
    created_at: datetime
    ended_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class AuctionCreateResponse(BaseModel):
    auction: AuctionPublic
    invitation_path: str
    host_token: str  # Only returned once at creation to the host


class TeamJoinRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)

    @field_validator("name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Team name must be at least 2 characters")
        return cleaned


class TeamPublic(BaseModel):
    id: int
    auction_id: int
    slot_number: int
    name: str
    logo_url: Optional[str] = None
    status: str
    initial_purse: int
    remaining_purse: int
    total_spent: int
    players_purchased: int = 0
    highest_purchase: Optional[int] = None
    lowest_purchase: Optional[int] = None


class TeamJoinResponse(BaseModel):
    team: TeamPublic
    team_token: str  # Returned only to the joining team


class PlayerCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    role: PlayerRole
    country: str = Field(..., min_length=2, max_length=80)
    base_price: int = Field(..., gt=0, le=settings.MAX_BASE_PRICE)


class PlayerUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    role: Optional[PlayerRole] = None
    country: Optional[str] = Field(default=None, min_length=2, max_length=80)
    base_price: Optional[int] = Field(default=None, gt=0, le=settings.MAX_BASE_PRICE)
    display_order: Optional[int] = Field(default=None, ge=0)


class PlayerReorderRequest(BaseModel):
    player_ids: list[int]


class PlayerPublic(BaseModel):
    id: int
    auction_id: int
    name: str
    photo_url: Optional[str] = None
    role: str
    country: str
    base_price: int
    display_order: int
    status: str
    sold_price: Optional[int] = None
    sold_team_id: Optional[int] = None
    sold_team_name: Optional[str] = None


class BidPublic(BaseModel):
    id: int
    auction_id: int
    player_id: int
    player_name: str
    player_photo_url: Optional[str] = None
    base_price: int
    bid_number: int
    team_id: int
    team_name: str
    amount: int
    is_winning_bid: bool
    player_status: str
    created_at: datetime


class PlaceBidRequest(BaseModel):
    amount: Optional[int] = Field(default=None, gt=0)


class TeamApproveRequest(BaseModel):
    action: Literal["approve", "reject"]
