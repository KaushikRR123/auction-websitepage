import { useCallback, useEffect, useRef, useState } from 'react';
import { WS_BASE_URL } from '../api/api';
import { AuctionSnapshot } from '../types';
import { getTeamToken } from '../utils/format';

export interface OutcomeBanner {
  type: 'sold' | 'unsold';
  player_id: number;
  player_name: string;
  photo_url: string | null;
  role: string;
  country: string;
  team_name?: string;
  team_logo_url?: string | null;
  sold_price?: number;
}

export function useAuctionSocket(roomId: string | undefined) {
  const [snapshot, setSnapshot] = useState<AuctionSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [outcome, setOutcome] = useState<OutcomeBanner | null>(null);
  const [bidError, setBidError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeout = useRef<number | null>(null);

  useEffect(() => {
    if (!roomId) return;
    let cancelled = false;
    let attempt = 0;

    const connect = () => {
      if (cancelled) return;
      const wsUrl = `${WS_BASE_URL}/ws/${roomId.toUpperCase()}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        setConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'state_sync') {
            setSnapshot(msg.data);
          } else if (msg.type === 'timer_tick') {
            setSnapshot((prev) =>
              prev
                ? {
                    ...prev,
                    auction: {
                      ...prev.auction,
                      timer_remaining_seconds: msg.data.timer_remaining_seconds,
                      timer_running: msg.data.timer_running,
                    },
                  }
                : prev
            );
          } else if (msg.type === 'player_sold') {
            setOutcome({ type: 'sold', ...msg.data });
          } else if (msg.type === 'player_unsold') {
            setOutcome({ type: 'unsold', ...msg.data });
          } else if (msg.type === 'bid_error') {
            setBidError(msg.message);
            window.setTimeout(() => setBidError(null), 4000);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!cancelled) {
          const delay = Math.min(1000 * Math.pow(1.5, attempt), 8000);
          attempt += 1;
          reconnectTimeout.current = window.setTimeout(connect, delay);
        }
      };
    };

    connect();
    const pingInterval = window.setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'ping' }));
      }
    }, 20000);

    return () => {
      cancelled = true;
      window.clearInterval(pingInterval);
      if (reconnectTimeout.current) window.clearTimeout(reconnectTimeout.current);
      wsRef.current?.close();
    };
  }, [roomId]);

  const sendBid = useCallback(
    (amount?: number) => {
      if (!roomId) return;
      const teamToken = getTeamToken(roomId);
      if (!teamToken) {
        setBidError('Team session token not found');
        return;
      }
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'place_bid',
            team_token: teamToken,
            amount: amount ?? null,
          })
        );
      } else {
        setBidError('WebSocket reconnecting... please try again');
      }
    },
    [roomId]
  );

  const dismissOutcome = useCallback(() => setOutcome(null), []);

  return {
    snapshot,
    setSnapshot,
    connected,
    outcome,
    dismissOutcome,
    bidError,
    sendBid,
  };
}
