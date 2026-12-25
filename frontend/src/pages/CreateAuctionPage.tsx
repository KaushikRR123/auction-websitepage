import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlusCircle, AlertCircle } from 'lucide-react';
import { api } from '../api/api';
import { setHostToken } from '../utils/format';
import { Navbar } from '../components/Navbar';

export function CreateAuctionPage() {
  const navigate = useNavigate();
  const [name, setName] = useState('Friends Premier League 2027');
  const [initialPurseCrores, setInitialPurseCrores] = useState(100);
  const [bidIncrementLakhs, setBidIncrementLakhs] = useState(5);
  const [timerSeconds, setTimerSeconds] = useState(20);
  const [maxBasePriceLakhs, setMaxBasePriceLakhs] = useState(200); // 200 Lakhs = ₹2 Cr
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (maxBasePriceLakhs > 200) {
      setError('Maximum base price can never exceed ₹2 Crore (200 Lakhs).');
      return;
    }
    setLoading(true);
    try {
      const res = await api.createAuction({
        name,
        initial_purse: Math.round(initialPurseCrores * 10_000_000),
        bid_increment: Math.round(bidIncrementLakhs * 100_000),
        timer_seconds: timerSeconds,
        max_base_price: Math.round(maxBasePriceLakhs * 100_000),
      });
      setHostToken(res.auction.room_id, res.host_token);
      navigate(`/auction/${res.auction.room_id}/host`);
    } catch (err: any) {
      setError(err.message || 'Failed to create auction');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-10">
        <div className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 sm:p-8 shadow-2xl space-y-6">
          <div>
            <h1 className="font-display text-3xl font-bold text-white">Create New Auction</h1>
            <p className="text-sm text-slate-400 mt-1">
              Configure your auction rules. A private host session will be saved to your browser.
            </p>
          </div>

          {error && (
            <div className="flex items-center gap-2 p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
                Auction Name
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Friends Premier League 2027"
                className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-white/15 text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
                  Initial Purse Per Team (₹ Crores)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={1000}
                  value={initialPurseCrores}
                  onChange={(e) => setInitialPurseCrores(Number(e.target.value))}
                  className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-white/15 text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
                  Bidding Increment (₹ Lakhs)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={100}
                  value={bidIncrementLakhs}
                  onChange={(e) => setBidIncrementLakhs(Number(e.target.value))}
                  className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-white/15 text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
                  Bidding Timer (Seconds)
                </label>
                <input
                  type="number"
                  required
                  min={5}
                  max={300}
                  value={timerSeconds}
                  onChange={(e) => setTimerSeconds(Number(e.target.value))}
                  className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-white/15 text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
                  Max Base Price (₹ Lakhs, Max 200 = ₹2 Cr)
                </label>
                <input
                  type="number"
                  required
                  min={5}
                  max={200}
                  value={maxBasePriceLakhs}
                  onChange={(e) => setMaxBasePriceLakhs(Number(e.target.value))}
                  className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-white/15 text-white focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 disabled:opacity-60 transition"
            >
              <PlusCircle className="w-5 h-5" />
              {loading ? 'Creating Room...' : 'Create Auction & Open Host Dashboard'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
