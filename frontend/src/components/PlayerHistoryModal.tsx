import { useEffect, useState } from 'react';
import { X, Trophy, Clock } from 'lucide-react';
import { api } from '../api/api';
import { BidInfo, PlayerInfo } from '../types';
import { formatINR, formatTime } from '../utils/format';
import { PlayerAvatar } from './PlayerAvatar';

interface Props {
  roomId: string;
  playerId: number | null;
  onClose: () => void;
}

export function PlayerHistoryModal({ roomId, playerId, onClose }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [player, setPlayer] = useState<PlayerInfo | null>(null);
  const [bids, setBids] = useState<BidInfo[]>([]);

  useEffect(() => {
    if (!playerId) return;
    setLoading(true);
    setError(null);
    api
      .getPlayerHistory(roomId, playerId)
      .then((res) => {
        setPlayer(res.player);
        setBids(res.bids || []);
      })
      .catch((err: any) => setError(err.message || 'Failed to load player history'))
      .finally(() => setLoading(false));
  }, [roomId, playerId]);

  if (!playerId) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-white/15 bg-slate-900/95 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-slate-950/60">
          <h3 className="text-lg font-bold text-white">Player Auction History</h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 max-h-[80vh] overflow-y-auto">
          {error ? (
            <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-sm text-center">
              {error}
            </div>
          ) : loading || !player ? (
            <div className="py-12 text-center text-slate-400">Loading player history...</div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-xl bg-white/5 border border-white/10">
                <PlayerAvatar photoUrl={player.photo_url} name={player.name} size="lg" />
                <div className="flex-1 text-center sm:text-left">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <h4 className="text-2xl font-bold text-white">{player.name}</h4>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                        player.status === 'sold'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : player.status === 'unsold'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      }`}
                    >
                      {player.status}
                    </span>
                  </div>
                  <p className="text-sm text-slate-300 mt-1">
                    {player.role} • {player.country}
                  </p>
                  <div className="mt-3 flex flex-wrap justify-center sm:justify-start gap-4 text-sm">
                    <div>
                      <span className="text-slate-400">Base Price: </span>
                      <span className="font-semibold text-amber-400">{formatINR(player.base_price)}</span>
                    </div>
                    {player.status === 'sold' && (
                      <>
                        <div>
                          <span className="text-slate-400">Winning Team: </span>
                          <span className="font-semibold text-emerald-400">{player.sold_team_name}</span>
                        </div>
                        <div>
                          <span className="text-slate-400">Final Price: </span>
                          <span className="font-bold text-emerald-300">{formatINR(player.sold_price)}</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <h5 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-3">
                  Chronological Bid Log ({bids.length} bids)
                </h5>
                {bids.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-white/10 text-center text-slate-400 text-sm">
                    No bids were placed for this player.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-white/10">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-950/70 text-slate-400 text-xs uppercase">
                        <tr>
                          <th className="px-4 py-3">Bid #</th>
                          <th className="px-4 py-3">Team</th>
                          <th className="px-4 py-3">Amount</th>
                          <th className="px-4 py-3">Time</th>
                          <th className="px-4 py-3 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10">
                        {bids.map((b) => (
                          <tr key={b.id} className={b.is_winning_bid ? 'bg-emerald-500/10' : ''}>
                            <td className="px-4 py-2.5 font-mono text-slate-300">#{b.bid_number}</td>
                            <td className="px-4 py-2.5 font-semibold text-white">{b.team_name}</td>
                            <td className="px-4 py-2.5 font-bold text-amber-400">{formatINR(b.amount)}</td>
                            <td className="px-4 py-2.5 text-slate-400 flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5" />
                              {formatTime(b.created_at)}
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              {b.is_winning_bid && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold">
                                  <Trophy className="w-3 h-3" /> Winning Bid
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
