import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BarChart3 } from 'lucide-react';
import { api } from '../api/api';
import { CallerRole, TeamStat } from '../types';
import { formatINR } from '../utils/format';
import { Navbar } from '../components/Navbar';

export function TeamStatsPage() {
  const { roomId = '' } = useParams<{ roomId: string }>();
  const [stats, setStats] = useState<TeamStat[]>([]);
  const [role, setRole] = useState<CallerRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!roomId) return;
    setLoading(true);
    setError(null);
    api
      .getTeamStats(roomId)
      .then((res) => setStats(res.teams || []))
      .catch((err: any) => setError(err.message || 'Failed to load team statistics'))
      .finally(() => setLoading(false));
    api.getCallerRole(roomId).then(setRole).catch(() => {});
  }, [roomId]);

  const rows: { label: string; getValue: (t: TeamStat) => string | number }[] = [
    { label: 'Initial Purse', getValue: (t) => formatINR(t.initial_purse) },
    { label: 'Total Amount Spent', getValue: (t) => formatINR(t.total_spent) },
    { label: 'Remaining Purse', getValue: (t) => formatINR(t.remaining_purse) },
    { label: 'Total Players Purchased', getValue: (t) => t.total_players_purchased },
    { label: 'Total Bids Placed', getValue: (t) => t.total_bids_placed },
    { label: 'Bids Won', getValue: (t) => t.bids_won },
    { label: 'Bids Lost', getValue: (t) => t.bids_lost },
    { label: 'Players Lost After Bidding', getValue: (t) => t.players_lost_after_bidding },
    { label: 'Highest Successful Bid', getValue: (t) => (t.highest_successful_bid ? formatINR(t.highest_successful_bid) : '—') },
    { label: 'Lowest Successful Bid', getValue: (t) => (t.lowest_successful_bid ? formatINR(t.lowest_successful_bid) : '—') },
    { label: 'Average Purchase Price', getValue: (t) => formatINR(t.average_purchase_price) },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar roomId={roomId} callerRole={role} />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex items-center gap-3">
          <BarChart3 className="w-7 h-7 text-amber-400" />
          <div>
            <h1 className="font-display text-3xl font-bold text-white">Team-Wise Bidding Statistics</h1>
            <p className="text-xs text-slate-400">Head-to-head comparison between both participating teams.</p>
          </div>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-10 text-center text-slate-400">
            Loading team statistics...
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/15 p-4 text-sm text-rose-300">
            {error}
          </div>
        ) : stats.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center text-slate-400">
            No teams have joined this auction yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-900/75">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-950/80 text-slate-300">
                <tr>
                  <th className="px-5 py-4 text-xs uppercase text-slate-400">Metric</th>
                  {stats.map((t) => (
                    <th key={t.team_id} className="px-5 py-4 font-display text-xl font-bold text-amber-400">
                      {t.team_name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {rows.map((r) => (
                  <tr key={r.label} className="hover:bg-white/5">
                    <td className="px-5 py-3.5 text-slate-300 font-medium">{r.label}</td>
                    {stats.map((t) => (
                      <td key={t.team_id} className="px-5 py-3.5 font-bold text-white">
                        {r.getValue(t)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
