import datetime
from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from app.database import Base


def utcnow():
    return datetime.datetime.now(datetime.timezone.utc)


class Auction(Base):
    __tablename__ = "auctions"

    id = Column(Integer, primary_key=True, index=True)
    room_id = Column(String(32), unique=True, nullable=False, index=True)
    name = Column(String(160), nullable=False)
    initial_purse = Column(BigInteger, nullable=False, default=1_000_000_000)
    bid_increment = Column(BigInteger, nullable=False, default=500_000)
    timer_seconds = Column(Integer, nullable=False, default=20)
    max_base_price = Column(BigInteger, nullable=False, default=20_000_000)
    status = Column(
        String(24),
        nullable=False,
        default="setup",
        index=True,
    )  # setup, lobby, live, paused, completed
    current_player_id = Column(Integer, nullable=True)
    current_highest_bid = Column(BigInteger, nullable=True)
    current_highest_team_id = Column(Integer, nullable=True)
    timer_remaining_seconds = Column(Integer, nullable=False, default=20)
    timer_running = Column(Boolean, nullable=False, default=False)
    timer_updated_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
    ended_at = Column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        CheckConstraint("max_base_price > 0 AND max_base_price <= 20000000", name="ck_auction_max_base_price"),
        CheckConstraint("initial_purse > 0", name="ck_auction_initial_purse"),
        CheckConstraint("bid_increment > 0", name="ck_auction_bid_increment"),
        CheckConstraint("timer_seconds >= 5 AND timer_seconds <= 300", name="ck_auction_timer_seconds"),
    )

    host_sessions = relationship("HostSession", back_populates="auction", cascade="all, delete-orphan")
    teams = relationship("Team", back_populates="auction", cascade="all, delete-orphan", order_by="Team.slot_number")
    players = relationship("Player", back_populates="auction", cascade="all, delete-orphan", order_by="Player.display_order")
    bids = relationship("Bid", back_populates="auction", cascade="all, delete-orphan", order_by="Bid.id")
    result = relationship("AuctionResult", back_populates="auction", uselist=False, cascade="all, delete-orphan")
    team_players = relationship("TeamPlayer", back_populates="auction", cascade="all, delete-orphan")
    events = relationship("AuctionEvent", back_populates="auction", cascade="all, delete-orphan", order_by="AuctionEvent.id")


class HostSession(Base):
    __tablename__ = "host_sessions"

    id = Column(Integer, primary_key=True, index=True)
    auction_id = Column(Integer, ForeignKey("auctions.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = Column(String(128), unique=True, nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    last_active_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    auction = relationship("Auction", back_populates="host_sessions")


class Team(Base):
    __tablename__ = "teams"

    id = Column(Integer, primary_key=True, index=True)
    auction_id = Column(Integer, ForeignKey("auctions.id", ondelete="CASCADE"), nullable=False, index=True)
    slot_number = Column(Integer, nullable=False)  # 1 or 2
    name = Column(String(100), nullable=False)
    logo_path = Column(String(512), nullable=True)
    session_token_hash = Column(String(128), unique=True, nullable=False, index=True)
    status = Column(String(24), nullable=False, default="pending")  # pending, approved, rejected
    initial_purse = Column(BigInteger, nullable=False)
    remaining_purse = Column(BigInteger, nullable=False)
    total_spent = Column(BigInteger, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint("slot_number IN (1, 2)", name="ck_team_slot_number"),
        CheckConstraint("remaining_purse >= 0", name="ck_team_remaining_purse"),
        UniqueConstraint("auction_id", "slot_number", name="uq_team_auction_slot"),
        UniqueConstraint("auction_id", "name", name="uq_team_auction_name"),
    )

    auction = relationship("Auction", back_populates="teams")
    purchased_players = relationship("TeamPlayer", back_populates="team", cascade="all, delete-orphan")
    bids = relationship("Bid", back_populates="team", cascade="all, delete-orphan")


class Player(Base):
    __tablename__ = "players"

    id = Column(Integer, primary_key=True, index=True)
    auction_id = Column(Integer, ForeignKey("auctions.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(120), nullable=False)
    photo_path = Column(String(512), nullable=True)
    role = Column(String(32), nullable=False)  # Batsman, Bowler, All-rounder, Wicketkeeper
    country = Column(String(80), nullable=False)
    base_price = Column(BigInteger, nullable=False)
    display_order = Column(Integer, nullable=False, default=0)
    status = Column(String(24), nullable=False, default="pending", index=True)  # pending, bidding, sold, unsold
    sold_price = Column(BigInteger, nullable=True)
    sold_team_id = Column(Integer, ForeignKey("teams.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint("base_price > 0 AND base_price <= 20000000", name="ck_player_base_price"),
        CheckConstraint(
            "role IN ('Batsman', 'Bowler', 'All-rounder', 'Wicketkeeper')",
            name="ck_player_role",
        ),
        Index("ix_player_auction_order", "auction_id", "display_order"),
    )

    auction = relationship("Auction", back_populates="players")
    sold_team = relationship("Team", foreign_keys=[sold_team_id])
    bids = relationship("Bid", back_populates="player", cascade="all, delete-orphan", order_by="Bid.bid_number")
    team_player = relationship("TeamPlayer", back_populates="player", uselist=False, cascade="all, delete-orphan")


class Bid(Base):
    __tablename__ = "bids"

    id = Column(Integer, primary_key=True, index=True)
    auction_id = Column(Integer, ForeignKey("auctions.id", ondelete="CASCADE"), nullable=False, index=True)
    player_id = Column(Integer, ForeignKey("players.id", ondelete="CASCADE"), nullable=False, index=True)
    team_id = Column(Integer, ForeignKey("teams.id", ondelete="CASCADE"), nullable=False, index=True)
    bid_number = Column(Integer, nullable=False)
    amount = Column(BigInteger, nullable=False)
    is_winning_bid = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_bid_amount"),
        UniqueConstraint("auction_id", "player_id", "bid_number", name="uq_bid_player_seq"),
        Index("ix_bid_auction_player", "auction_id", "player_id"),
    )

    auction = relationship("Auction", back_populates="bids")
    player = relationship("Player", back_populates="bids")
    team = relationship("Team", back_populates="bids")


class TeamPlayer(Base):
    __tablename__ = "team_players"

    id = Column(Integer, primary_key=True, index=True)
    auction_id = Column(Integer, ForeignKey("auctions.id", ondelete="CASCADE"), nullable=False, index=True)
    team_id = Column(Integer, ForeignKey("teams.id", ondelete="CASCADE"), nullable=False, index=True)
    player_id = Column(Integer, ForeignKey("players.id", ondelete="CASCADE"), nullable=False, unique=True)
    purchase_price = Column(BigInteger, nullable=False)
    purchased_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    auction = relationship("Auction", back_populates="team_players")
    team = relationship("Team", back_populates="purchased_players")
    player = relationship("Player", back_populates="team_player")


class AuctionResult(Base):
    __tablename__ = "auction_results"

    id = Column(Integer, primary_key=True, index=True)
    auction_id = Column(Integer, ForeignKey("auctions.id", ondelete="CASCADE"), nullable=False, unique=True)
    total_players = Column(Integer, nullable=False, default=0)
    total_auctioned = Column(Integer, nullable=False, default=0)
    total_sold = Column(Integer, nullable=False, default=0)
    total_unsold = Column(Integer, nullable=False, default=0)
    total_spending = Column(BigInteger, nullable=False, default=0)
    highest_player_id = Column(Integer, ForeignKey("players.id", ondelete="SET NULL"), nullable=True)
    lowest_player_id = Column(Integer, ForeignKey("players.id", ondelete="SET NULL"), nullable=True)
    highest_spending_team_id = Column(Integer, ForeignKey("teams.id", ondelete="SET NULL"), nullable=True)
    most_players_team_id = Column(Integer, ForeignKey("teams.id", ondelete="SET NULL"), nullable=True)
    summary_json = Column(Text, nullable=False, default="{}")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    auction = relationship("Auction", back_populates="result")


class AuctionEvent(Base):
    __tablename__ = "auction_events"

    id = Column(Integer, primary_key=True, index=True)
    auction_id = Column(Integer, ForeignKey("auctions.id", ondelete="CASCADE"), nullable=False, index=True)
    event_type = Column(String(64), nullable=False, index=True)
    actor_type = Column(String(24), nullable=False)  # host, team, system
    actor_id = Column(Integer, nullable=True)
    payload_json = Column(Text, nullable=False, default="{}")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    auction = relationship("Auction", back_populates="events")
