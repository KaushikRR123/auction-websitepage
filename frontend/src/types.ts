export type PlayerRole = 'Batsman' | 'Bowler' | 'All-rounder' | 'Wicketkeeper';

export interface AuctionInfo {
  id: number;
  room_id: string;
  name: string;
  initial_purse: number;
  bid_increment: number;
  timer_seconds: number;
  max_base_price: number;
  status: 'setup' | 'lobby' | 'live' | 'paused' | 'completed';
  current_player_id: number | null;
  current_highest_bid: number | null;
  current_highest_team_id: number | null;
  current_highest_team_name: string | null;
  next_valid_bid: number | null;
  timer_remaining_seconds: number;
  timer_running: boolean;
  created_at: string;
  ended_at: string | null;
}

export interface TeamInfo {
  id: number;
  auction_id: number;
  slot_number: 1 | 2;
  name: string;
  logo_url: string | null;
  status: 'pending' | 'approved' | 'rejected';
  initial_purse: number;
  remaining_purse: number;
  total_spent: number;
  players_purchased: number;
  highest_purchase: number | null;
  lowest_purchase: number | null;
}

export interface PlayerInfo {
  id: number;
  auction_id: number;
  name: string;
  photo_url: string | null;
  role: PlayerRole;
  country: string;
  base_price: number;
  display_order: number;
  status: 'pending' | 'bidding' | 'sold' | 'unsold';
  sold_price: number | null;
  sold_team_id: number | null;
  sold_team_name: string | null;
}

export interface BidInfo {
  id: number;
  auction_id: number;
  player_id: number;
  player_name: string;
  player_photo_url: string | null;
  base_price: number;
  bid_number: number;
  team_id: number;
  team_name: string;
  amount: number;
  is_winning_bid: boolean;
  player_status: string;
  created_at: string;
}

export interface AuctionProgress {
  total_players: number;
  current_player_number: number | null;
  auctioned_count: number;
  sold_count: number;
  unsold_count: number;
  remaining_count: number;
}

export interface AuctionSnapshot {
  auction: AuctionInfo;
  teams: TeamInfo[];
  players: PlayerInfo[];
  current_player: PlayerInfo | null;
  current_player_bids: BidInfo[];
  progress: AuctionProgress;
}

export interface RankedPlayer {
  rank: number;
  player_id: number;
  player_name: string;
  photo_url: string | null;
  role: string;
  country: string;
  base_price: number;
  sold_price: number;
  team_id: number | null;
  team_name: string | null;
  team_logo_url: string | null;
}

export interface TeamStat {
  team_id: number;
  slot_number: number;
  team_name: string;
  logo_url: string | null;
  status: string;
  initial_purse: number;
  total_spent: number;
  remaining_purse: number;
  total_bids_placed: number;
  total_players_purchased: number;
  players_lost_after_bidding: number;
  highest_successful_bid: number | null;
  lowest_successful_bid: number | null;
  average_purchase_price: number;
  bids_won: number;
  bids_lost: number;
}

export interface CallerRole {
  role: 'host' | 'team' | 'spectator';
  team_id: number | null;
  team_name?: string;
  team_status: string | null;
}
