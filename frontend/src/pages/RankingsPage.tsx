import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Trophy, TrendingUp, TrendingDown } from 'lucide-react';
import { api } from '../api/api';
import { CallerRole, RankedPlayer } from '../types';
import { formatINR } from '../utils/format';
import { Navbar } from '../components/Navbar';
import { PlayerAvatar } from '../components/PlayerAvatar';

interface Props {
  mode: 'highest' | 'lowest';
}

export function RankingsPage({ mode }: Props) {
  const { roomId = '' } = useParams<{ roomId: string }>();
  const [highest, setHighest] = useState<RankedPlayer[]>([]);
  const [lowest, setLowest] = useState<RankedPlayer[]>([]);
  const [role, setRole] = useState<CallerRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!roomId) return;
    setLoading(true);
    setError(null);
    api
      .getRankings(roomId)
      .then((res) => {
        setHighest(res.highest || []);
        setLowest(res.lowest || []);
      })
      .catch((err: any) => setError(err.message || 'Failed to load rankings'))
      .finally(() => setLoading(false));
    api.getCallerRole(roomId).then(setRole).catch(() => {});
  }, [roomId]);

  const list = mode === 'highest' ? highest : lowest;
  const topPlayer = mode === 'highest' && list.length > 0 ? list[0] : null;

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar roomId={roomId} callerRole={role} />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {mode === 'highest' ? (
              <TrendingUp className="w-7 h-7 text-amber-400" />
            ) : (
              <TrendingDown className="w-7 h-7 text-emerald-400" />
            )}
            <div>
              <h1 className="font-display text-3xl font-bold text-white">
                {mode === 'highest' ? 'Highest Sold Player Rankings' : 'Lowest Sold Player Rankings'}
              </h1>
              <p className="text-xs text-slate-400">
                Includes only SOLD players with actual final sold prices. Equal prices share a rank.
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <Link
              to={`/auction/${roomId}/rankings/highest`}
              className={`px-4 py-2 rounded-xl text-xs font-bold ${
                mode === 'highest' ? 'bg-amber-500 text-slate-950' : 'bg-white/10 text-white'
              }`}
            >
              Highest Bids
            </Link>
            <Link
              to={`/auction/${roomId}/rankings/lowest`}
              className={`px-4 py-2 rounded-xl text-xs font-bold ${
                mode === 'lowest' ? 'bg-amber-500 text-slate-950' : 'bg-white/10 text-white'
              }`}
            >
              Lowest Bids
            </Link>
          </div>
        </div>

        {/* Trophy Presentation for Highest Sold Player */}
        {topPlayer && (
          <div className="rounded-3xl border border-amber-400/40 bg-gradient-to-r from-amber-500/15 via-slate-900 to-slate-950 p-6 flex flex-col sm:flex-row items-center gap-6 shadow-xl">
            <div className="relative">
              <PlayerAvatar photoUrl={topPlayer.photo_url} name={topPlayer.player_name} size="lg" />
              <div className="absolute -top-2 -right-2 w-8 h-8 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow-lg">
                <Trophy className="w-4 h-4" />
              </div>
            </div>
            <div className="flex-1 text-center sm:text-left">
              <div className="text-xs font-bold uppercase tracking-widest text-amber-400">
                #1 Top Auction Buy
              </div>
              <h2 className="font-display text-3xl font-bold text-white">{topPlayer.player_name}</h2>
              <p className="text-sm text-slate-300">
                {topPlayer.role} • {topPlayer.country} • Acquired by{' '}
                <strong className="text-emerald-300">{topPlayer.team_name}</strong>
              </p>
            </div>
            <div className="font-display text-4xl font-bold text-amber-400">
              {formatINR(topPlayer.sold_price)}
            </div>
          </div>
        )}

        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-900/75">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-950/80 text-slate-400 text-xs uppercase">
              <tr>
                <th className="px-4 py-3.5">Rank</th>
                <th className="px-4 py-3.5">Player</th>
                <th className="px-4 py-3.5">Role</th>
                <th className="px-4 py-3.5">Team</th>
                <th className="px-4 py-3.5 text-right">Sold Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-400">
                    Loading rankings...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-rose-300">
                    {error}
                  </td>
                </tr>
              ) : list.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-400">
                    No SOLD players yet.
                  </td>
                </tr>
              ) : (
                list.map((r) => (
                  <tr key={r.player_id} className="hover:bg-white/5">
                    <td className="px-4 py-3 font-display text-xl font-bold text-amber-400">#{r.rank}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <PlayerAvatar photoUrl={r.photo_url} name={r.player_name} size="sm" />
                        <div>
                          <div className="font-bold text-white">{r.player_name}</div>
                          <div className="text-xs text-slate-400">{r.country}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-300">{r.role}</td>
                    <td className="px-4 py-3 font-semibold text-emerald-300">{r.team_name}</td>
                    <td className="px-4 py-3 text-right font-bold text-amber-400 text-base">
                      {formatINR(r.sold_price)}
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
