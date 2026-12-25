import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api/api';
import { CallerRole, PlayerInfo } from '../types';
import { formatINR } from '../utils/format';
import { Navbar } from '../components/Navbar';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { PlayerHistoryModal } from '../components/PlayerHistoryModal';

export function PlayersPage() {
  const { roomId = '' } = useParams<{ roomId: string }>();
  const [players, setPlayers] = useState<PlayerInfo[]>([]);
  const [role, setRole] = useState<CallerRole | null>(null);
  const [filter, setFilter] = useState<string>('all');
  const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!roomId) return;
    setLoading(true);
    setError(null);
    api
      .getAuctionState(roomId)
      .then((s) => setPlayers(s.players || []))
      .catch((err: any) => setError(err.message || 'Failed to load players'))
      .finally(() => setLoading(false));
    api.getCallerRole(roomId).then(setRole).catch(() => {});
  }, [roomId]);

  const filtered = filter === 'all' ? players : players.filter((p) => p.status === filter);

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
            <h1 className="font-display text-3xl font-bold text-white">Auction Players ({players.length})</h1>
            <p className="text-xs text-slate-400">Click any player to view their complete bidding history.</p>
          </div>
          <div className="flex gap-2">
            {['all', 'pending', 'bidding', 'sold', 'unsold'].map((s) => (
              <button
                key={s}
                onClick={() => setFilter(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase transition ${
                  filter === s ? 'bg-amber-500 text-slate-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-10 text-center text-slate-400">
            Loading players...
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/15 p-4 text-sm text-rose-300">
            {error}
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((p) => (
            <button
              key={p.id}
              onClick={() => setSelectedPlayerId(p.id)}
              className="text-left rounded-2xl border border-white/10 bg-slate-900/75 hover:border-amber-400/40 p-4 flex items-center gap-4 transition"
            >
              <PlayerAvatar photoUrl={p.photo_url} name={p.name} size="md" />
              <div className="flex-1 min-w-0">
                <div className="font-bold text-white truncate">{p.name}</div>
                <div className="text-xs text-slate-400">
                  {p.role} • {p.country}
                </div>
                <div className="mt-1.5 flex items-center justify-between text-xs">
                  <span className="text-amber-400 font-semibold">Base: {formatINR(p.base_price)}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${
                      p.status === 'sold'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : p.status === 'unsold'
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {p.status}
                    {p.status === 'sold' && p.sold_price ? ` (${formatINR(p.sold_price)})` : ''}
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </main>
    </div>
  );
}
