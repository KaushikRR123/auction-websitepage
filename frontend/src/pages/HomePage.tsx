import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Gavel, Users, PlusCircle, HelpCircle, Trophy, ArrowRight, Sparkles } from 'lucide-react';
import { api } from '../api/api';
import { formatINR } from '../utils/format';
import { Navbar } from '../components/Navbar';

export function HomePage() {
  const [auctions, setAuctions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    api
      .listAuctions()
      .then((res) => setAuctions(res.auctions || []))
      .catch((err: any) => setError(err.message || 'Failed to load recent auctions'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-10 space-y-14">
        {/* Hero */}
        <section className="relative rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900/90 via-slate-950 to-slate-900/90 p-8 sm:p-12 overflow-hidden shadow-2xl">
          <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-amber-500/15 blur-3xl pointer-events-none" />
          <div className="relative max-w-3xl space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              Real-Time Multiplayer IPL-Style Cricket Auction
            </div>
            <h1 className="font-display text-4xl sm:text-6xl font-bold tracking-tight text-white leading-[1.05]">
              Host Your Own <span className="text-amber-400">Premier League</span> Player Auction
            </h1>
            <p className="text-slate-300 text-base sm:text-lg leading-relaxed">
              Create an auction room in seconds, share the invitation link with two competing teams,
              manage your player pool with custom photos, and run live real-time bidding with instant
              purse tracking, SOLD/UNSOLD gavel moments, and full analytics.
            </p>
            <div className="flex flex-wrap gap-4 pt-2">
              <Link
                to="/create"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/25 transition"
              >
                <PlusCircle className="w-5 h-5" />
                Create New Auction
              </Link>
              <Link
                to="/join"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-sm transition"
              >
                <Users className="w-5 h-5 text-emerald-400" />
                Join Auction
              </Link>
            </div>
          </div>
        </section>

        {/* How to Play */}
        <section id="how-to-play" className="space-y-6">
          <div className="flex items-center gap-2.5">
            <HelpCircle className="w-6 h-6 text-amber-400" />
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">How to Play</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[
              {
                step: '01',
                title: 'Create Room',
                desc: 'Host sets purse (e.g. ₹100 Cr), bid increment (₹5 L), timer (20s), and gets a private Host Dashboard + public invite link.',
              },
              {
                step: '02',
                title: 'Two Teams Join',
                desc: 'Share the link via WhatsApp. Exactly two teams enter their unique names and wait for host approval.',
              },
              {
                step: '03',
                title: 'Upload Players',
                desc: 'Host manually adds players, uploads real player photos, sets roles & base prices (max ₹2 Cr), and arranges the order.',
              },
              {
                step: '04',
                title: 'Live Bidding',
                desc: 'Teams bid in real time! Server validates every bid, resets the timer, marks SOLD/UNSOLD, and generates rankings & Excel/PDF reports.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-white/10 bg-slate-900/60 p-6 space-y-3 hover:border-amber-500/30 transition"
              >
                <div className="font-display text-3xl font-bold text-amber-400/90">{item.step}</div>
                <h3 className="text-lg font-bold text-white">{item.title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Previous Auction Results */}
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Trophy className="w-6 h-6 text-emerald-400" />
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Recent & Previous Auctions
              </h2>
            </div>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-white/10 bg-slate-900/40 p-10 text-center text-slate-400">
              Loading auctions...
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/15 p-6 text-center text-sm text-rose-300">
              {error}
            </div>
          ) : auctions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-slate-900/40 p-10 text-center text-slate-400">
              No auctions created yet. Be the first to create an auction room!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {auctions.map((a) => (
                <div
                  key={a.room_id}
                  className="rounded-2xl border border-white/10 bg-slate-900/70 p-5 flex flex-col justify-between gap-4 hover:border-white/25 transition"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs px-2.5 py-1 rounded-md bg-white/10 text-amber-300 font-semibold">
                        {a.room_id}
                      </span>
                      <span
                        className={`text-xs font-bold uppercase px-2.5 py-0.5 rounded-full ${
                          a.status === 'completed'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : a.status === 'live'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {a.status}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-white">{a.name}</h3>
                    <p className="text-xs text-slate-400">
                      Purse: {formatINR(a.initial_purse)} • Players: {a.sold_players}/{a.total_players} Sold
                    </p>
                    {a.teams?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {a.teams.map((t: string) => (
                          <span
                            key={t}
                            className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-200 border border-white/10"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                    <Link
                      to={`/auction/${a.room_id}`}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition"
                    >
                      <Gavel className="w-3.5 h-3.5 text-amber-400" />
                      Open Room
                    </Link>
                    <Link
                      to={`/auction/${a.room_id}/results`}
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-semibold text-emerald-300 transition"
                    >
                      Results <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
