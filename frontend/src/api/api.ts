import { getHostToken, getTeamToken } from '../utils/format';

export const BACKEND_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'
).replace(/\/+$/, '');

export const API_BASE_URL = `${BACKEND_URL}/api`;
export const WS_BASE_URL = BACKEND_URL.replace(/^http/i, 'ws');

export function resolveMediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith('/')) return `${BACKEND_URL}${path}`;
  return `${BACKEND_URL}/${path}`;
}

export const exportUrls = {
  excel: (roomId: string) => `${API_BASE_URL}/auctions/${roomId}/export/excel`,
  pdf: (roomId: string) => `${API_BASE_URL}/auctions/${roomId}/export/pdf`,
  biddingHistory: (roomId: string) => `${API_BASE_URL}/auctions/${roomId}/export/bidding-history`,
  teamLists: (roomId: string) => `${API_BASE_URL}/auctions/${roomId}/export/team-lists`,
};

async function request<T>(
  path: string,
  options: RequestInit = {},
  roomId?: string
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (roomId) {
    const hostToken = getHostToken(roomId);
    const teamToken = getTeamToken(roomId);
    if (hostToken) headers.set('X-Host-Token', hostToken);
    if (teamToken) headers.set('X-Team-Token', teamToken);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new Error(`Unable to reach backend server at ${BACKEND_URL}`);
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (typeof data.detail === 'string') message = data.detail;
      else if (Array.isArray(data.detail)) {
        message = data.detail.map((d: any) => d.msg || String(d)).join(', ');
      }
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(message);
  }

  return res.json();
}

export const api = {
  healthCheck: () => request<{ status: string; app: string }>('/health'),

  // Auctions
  listAuctions: () => request<{ auctions: any[] }>('/auctions'),
  createAuction: (body: {
    name: string;
    initial_purse: number;
    bid_increment: number;
    timer_seconds: number;
    max_base_price: number;
  }) =>
    request<{ auction: any; invitation_path: string; host_token: string }>('/auctions', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getAuctionState: (roomId: string) => request<any>(`/auctions/${roomId}`, {}, roomId),
  getCallerRole: (roomId: string) => request<any>(`/auctions/${roomId}/role`, {}, roomId),
  updateAuction: (roomId: string, body: any) =>
    request<any>(`/auctions/${roomId}`, { method: 'PATCH', body: JSON.stringify(body) }, roomId),
  startAuction: (roomId: string) =>
    request<any>(`/auctions/${roomId}/start`, { method: 'POST' }, roomId),
  pauseAuction: (roomId: string) =>
    request<any>(`/auctions/${roomId}/pause`, { method: 'POST' }, roomId),
  resumeAuction: (roomId: string) =>
    request<any>(`/auctions/${roomId}/resume`, { method: 'POST' }, roomId),
  startBidding: (roomId: string, playerId?: number) =>
    request<any>(
      `/auctions/${roomId}/bidding/start${playerId ? `?player_id=${playerId}` : ''}`,
      { method: 'POST' },
      roomId
    ),
  endBidding: (roomId: string) =>
    request<any>(`/auctions/${roomId}/bidding/end`, { method: 'POST' }, roomId),
  markSold: (roomId: string) =>
    request<any>(`/auctions/${roomId}/bidding/sold`, { method: 'POST' }, roomId),
  markUnsold: (roomId: string) =>
    request<any>(`/auctions/${roomId}/bidding/unsold`, { method: 'POST' }, roomId),
  nextPlayer: (roomId: string, autoStart = false) =>
    request<any>(`/auctions/${roomId}/next-player?auto_start=${autoStart}`, { method: 'POST' }, roomId),
  endAuction: (roomId: string) =>
    request<any>(`/auctions/${roomId}/end`, { method: 'POST' }, roomId),

  // Teams
  joinTeam: (roomId: string, name: string) =>
    request<{ team: any; team_token: string }>(
      `/auctions/${roomId}/teams/join`,
      { method: 'POST', body: JSON.stringify({ name }) },
      roomId
    ),
  uploadTeamLogo: (roomId: string, teamId: number, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<any>(`/auctions/${roomId}/teams/${teamId}/logo`, { method: 'POST', body: fd }, roomId);
  },
  approveTeam: (roomId: string, teamId: number, action: 'approve' | 'reject') =>
    request<any>(
      `/auctions/${roomId}/teams/${teamId}/approve`,
      { method: 'POST', body: JSON.stringify({ action }) },
      roomId
    ),

  // Players
  addPlayer: (roomId: string, body: { name: string; role: string; country: string; base_price: number }) =>
    request<any>(`/auctions/${roomId}/players`, { method: 'POST', body: JSON.stringify(body) }, roomId),
  uploadPlayerPhoto: (roomId: string, playerId: number, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<any>(`/auctions/${roomId}/players/${playerId}/photo`, { method: 'POST', body: fd }, roomId);
  },
  updatePlayer: (roomId: string, playerId: number, body: any) =>
    request<any>(`/auctions/${roomId}/players/${playerId}`, { method: 'PATCH', body: JSON.stringify(body) }, roomId),
  deletePlayer: (roomId: string, playerId: number) =>
    request<any>(`/auctions/${roomId}/players/${playerId}`, { method: 'DELETE' }, roomId),
  reorderPlayers: (roomId: string, playerIds: number[]) =>
    request<any>(
      `/auctions/${roomId}/players/reorder`,
      { method: 'POST', body: JSON.stringify({ player_ids: playerIds }) },
      roomId
    ),

  // Bidding, History, Rankings, Stats, Results
  placeBid: (roomId: string, amount?: number) =>
    request<any>(`/auctions/${roomId}/bid`, { method: 'POST', body: JSON.stringify({ amount: amount ?? null }) }, roomId),
  getBids: (roomId: string, sort: 'latest' | 'chronological' = 'latest', playerId?: number) =>
    request<any>(
      `/auctions/${roomId}/bids?sort=${sort}${playerId ? `&player_id=${playerId}` : ''}`,
      {},
      roomId
    ),
  getPlayerHistory: (roomId: string, playerId: number) =>
    request<any>(`/auctions/${roomId}/players/${playerId}/history`, {}, roomId),
  getRankings: (roomId: string) => request<any>(`/auctions/${roomId}/rankings`, {}, roomId),
  getTeamStats: (roomId: string) => request<any>(`/auctions/${roomId}/team-stats`, {}, roomId),
  getResults: (roomId: string) => request<any>(`/auctions/${roomId}/results`, {}, roomId),
};
