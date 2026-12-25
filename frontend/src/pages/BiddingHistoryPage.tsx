import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Trophy, ArrowUpDown } from 'lucide-react';
import { api } from '../api/api';
import { BidInfo, CallerRole } from '../types';
import { formatINR, formatTime } from '../utils/format';
import { Navbar } from '../components/Navbar';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { PlayerHistoryModal } from '../components/PlayerHistoryModal';

export function BiddingHistoryPage() {
  const { roomId = '' } = useParams<{ roomId: string }>();
  const [bids, setBids] = useState<BidInfo[]>([]);
  const [sort, setSort] = useState<'latest' | 'chronological'>('latest');
  const [role, setRole] = useState<CallerRole | null>(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!roomId) return;
    setLoading(true);
    setError(null);
    api
      .getBids(roomId, sort)
      .then((res) => setBids(res.bids || []))
      .catch((err: any) => setError(err.message || 'Failed to load bidding history'))
      .finally(() => setLoading(false));
    api.getCallerRole(roomId).then(setRole).catch(() => {});
  }, [roomId, sort]);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar roomId={roomId} callerRole={role} />
      <PlayerHistoryModal
        roomId={roomId}
        playerId={selectedPlayerId}
        onClose={() => setSelectedPlayerId(null)}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-white">Complete Bidding History</h1>
            <p className="text-xs text-slate-400">
              Every valid bid recorded by the server ({bids.length} total bids).
            </p>
          </div>
          <button
            onClick={() => setSort(sort === 'latest' ? 'chronological' : 'latest')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition"
          >
            <ArrowUpDown className="w-4 h-4 text-amber-400" />
            Sort: {sort === 'latest' ? 'Latest First' : 'Chronological'}
          </button>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-900/75">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-950/80 text-slate-400 text-xs uppercase">
              <tr>
                <th className="px-4 py-3.5">Player</th>
                <th className="px-4 py-3.5">Base Price</th>
                <th className="px-4 py-3.5">Bid #</th>
                <th className="px-4 py-3.5">Team</th>
                <th className="px-4 py-3.5">Bid Amount</th>
                <th className="px-4 py-3.5">Time</th>
                <th className="px-4 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                    Loading bidding history...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-rose-300">
                    {error}
                  </td>
                </tr>
              ) : bids.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                    No bids recorded yet.
                  </td>
                </tr>
              ) : (
                bids.map((b) => (
                  <tr key={b.id} className={b.is_winning_bid ? 'bg-emerald-500/10' : 'hover:bg-white/5'}>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => setSelectedPlayerId(b.player_id)}
                        className="flex items-center gap-2.5 text-left hover:underline"
                      >
                        <PlayerAvatar photoUrl={b.player_photo_url} name={b.player_name} size="sm" />
                        <span className="font-semibold text-white">{b.player_name}</span>
                      </button>
                    </td>
                    <td className="px-4 py-3 text-slate-300">{formatINR(b.base_price)}</td>
                    <td className="px-4 py-3 font-mono text-slate-400">#{b.bid_number}</td>
                    <td className="px-4 py-3 font-semibold text-white">{b.team_name}</td>
                    <td className="px-4 py-3 font-bold text-amber-400">{formatINR(b.amount)}</td>
                    <td className="px-4 py-3 text-xs text-slate-400">{formatTime(b.created_at)}</td>
                    <td className="px-4 py-3">
                      {b.is_winning_bid ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold">
                          <Trophy className="w-3 h-3" /> WON ({b.player_status.toUpperCase()})
                        </span>
                      ) : (
                        <span className="text-xs uppercase text-slate-400">{b.player_status}</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
