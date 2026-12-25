import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Download, Trophy, FileSpreadsheet, FileText } from 'lucide-react';
import { api, exportUrls, resolveMediaUrl } from '../api/api';
import { CallerRole, PlayerInfo, TeamInfo } from '../types';
import { formatINR } from '../utils/format';
import { Navbar } from '../components/Navbar';
import { PlayerAvatar } from '../components/PlayerAvatar';

export function FinalResultsPage() {
  const { roomId = '' } = useParams<{ roomId: string }>();
  const [data, setData] = useState<any>(null);
  const [role, setRole] = useState<CallerRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!roomId) return;
    setLoading(true);
    setError(null);
    api
      .getResults(roomId)
      .then(setData)
      .catch((err: any) => setError(err.message || 'Failed to load final results'))
      .finally(() => setLoading(false));
    api.getCallerRole(roomId).then(setRole).catch(() => {});
  }, [roomId]);

  const summary = data?.summary;
  const rosters: { team: TeamInfo; players: PlayerInfo[] }[] = data?.team_rosters || [];
  const unsold: PlayerInfo[] = data?.unsold_players || [];

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar roomId={roomId} callerRole={role} />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Trophy className="w-8 h-8 text-amber-400" />
            <div>
              <h1 className="font-display text-3xl font-bold text-white">
                Final Auction Results — {data?.auction?.name || roomId}
              </h1>
              <p className="text-xs text-slate-400">Complete team-wise squads, summary, and export downloads.</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={exportUrls.excel(roomId)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
            >
              <FileSpreadsheet className="w-4 h-4" /> Download Excel
            </a>
            <a
              href={exportUrls.pdf(roomId)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition"
            >
              <FileText className="w-4 h-4" /> Download PDF
            </a>
            <a
              href={exportUrls.biddingHistory(roomId)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition"
            >
              <Download className="w-4 h-4" /> Bidding History CSV
            </a>
            <a
              href={exportUrls.teamLists(roomId)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition"
            >
              <Download className="w-4 h-4" /> Team Lists CSV
            </a>
          </div>
        </div>

        {loading && (
          <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-10 text-center text-slate-400">
            Loading final auction results...
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/15 p-4 text-sm text-rose-300">
            {error}
          </div>
        )}

        {/* Overall Summary */}
        {summary && (
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {[
              { label: 'Total Players', val: summary.total_players },
              { label: 'Total Auctioned', val: summary.total_auctioned },
              { label: 'Players Sold', val: summary.total_sold },
              { label: 'Players Unsold', val: summary.total_unsold },
              { label: 'Total Spending', val: formatINR(summary.total_spending) },
              {
                label: 'Highest Priced',
                val: summary.highest_player
                  ? `${summary.highest_player.name} (${formatINR(summary.highest_player.sold_price)})`
                  : '—',
              },
              {
                label: 'Lowest Priced',
                val: summary.lowest_player
                  ? `${summary.lowest_player.name} (${formatINR(summary.lowest_player.sold_price)})`
                  : '—',
              },
              {
                label: 'Highest Spending Team',
                val: summary.highest_spending_team ? summary.highest_spending_team.name : '—',
              },
              {
                label: 'Most Players Purchased',
                val: summary.most_players_team ? summary.most_players_team.name : '—',
              },
            ].map((item) => (
              <div key={item.label} className="p-4 rounded-2xl border border-white/10 bg-slate-900/75">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">{item.label}</div>
                <div className="text-lg font-bold text-white mt-1 truncate">{item.val}</div>
              </div>
            ))}
          </section>
        )}

        {/* Team-Wise Squads */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {rosters.map(({ team, players }) => (
            <div key={team.id} className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 space-y-5">
              <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
                <div className="flex items-center gap-3">
                  {team.logo_url ? (
                    <img src={resolveMediaUrl(team.logo_url) || undefined} alt={team.name} className="w-12 h-12 rounded-xl object-cover" />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-slate-800 flex items-center justify-center font-bold text-amber-400">
                      T{team.slot_number}
                    </div>
                  )}
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white">{team.name}</h2>
                    <p className="text-xs text-slate-400">
                      Purchased: {players.length} • Spent: {formatINR(team.total_spent)} • Remaining:{' '}
                      {formatINR(team.remaining_purse)}
                    </p>
                  </div>
                </div>
              </div>

              {players.length === 0 ? (
                <p className="text-sm text-slate-400">No players purchased.</p>
              ) : (
                <div className="space-y-2.5">
                  {players.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950/70 border border-white/10"
                    >
                      <div className="flex items-center gap-3">
                        <PlayerAvatar photoUrl={p.photo_url} name={p.name} size="sm" />
                        <div>
                          <div className="font-bold text-white text-sm">{p.name}</div>
                          <div className="text-xs text-slate-400">
                            {p.role} • {p.country}
                          </div>
                        </div>
                      </div>
                      <div className="font-bold text-emerald-400 text-sm">{formatINR(p.sold_price)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </section>

        {/* Unsold Players */}
        {unsold.length > 0 && (
          <section className="rounded-2xl border border-white/10 bg-slate-900/75 p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-rose-300">Unsold Players ({unsold.length})</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {unsold.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center gap-3 p-3 rounded-xl bg-slate-950/70 border border-white/10"
                >
                  <PlayerAvatar photoUrl={p.photo_url} name={p.name} size="sm" />
                  <div className="min-w-0">
                    <div className="font-semibold text-white text-sm truncate">{p.name}</div>
                    <div className="text-xs text-slate-400">
                      {p.role} • Base {formatINR(p.base_price)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
