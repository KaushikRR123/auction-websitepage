import { FormEvent, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Users, Upload, AlertCircle } from 'lucide-react';
import { api } from '../api/api';
import { setTeamToken } from '../utils/format';
import { Navbar } from '../components/Navbar';

export function JoinAuctionPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [roomId, setRoomId] = useState(searchParams.get('room') || '');
  const [teamName, setTeamName] = useState('');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanRoom = roomId.trim().toUpperCase();
    if (!cleanRoom) {
      setError('Please enter a valid Room ID');
      return;
    }
    setLoading(true);
    try {
      const res = await api.joinTeam(cleanRoom, teamName.trim());
      setTeamToken(cleanRoom, res.team_token);
      if (logoFile) {
        await api.uploadTeamLogo(cleanRoom, res.team.id, logoFile);
      }
      navigate(`/auction/${cleanRoom}`);
    } catch (err: any) {
      setError(err.message || 'Could not join auction');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-xl w-full mx-auto px-4 py-10">
        <div className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 sm:p-8 shadow-2xl space-y-6">
          <div>
            <h1 className="font-display text-3xl font-bold text-white">Join Auction as a Team</h1>
            <p className="text-sm text-slate-400 mt-1">
              Enter the Room ID shared by your host and choose your team name. Exactly 2 teams can join.
            </p>
          </div>

          {error && (
            <div className="flex items-center gap-2 p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          <form onSubmit={handleJoin} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
                Auction Room ID
              </label>
              <input
                type="text"
                required
                value={roomId}
                onChange={(e) => setRoomId(e.target.value.toUpperCase())}
                placeholder="e.g. FPL2027"
                className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-white/15 text-white font-mono uppercase focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
                Your Team Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="e.g. Chennai Super Kings"
                className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-white/15 text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
                Team Logo (Optional — JPG, PNG, WEBP)
              </label>
              <label className="flex items-center gap-3 px-4 py-3 rounded-xl bg-slate-950 border border-dashed border-white/20 hover:border-amber-400/50 cursor-pointer text-sm text-slate-300">
                <Upload className="w-4 h-4 text-amber-400" />
                <span className="truncate">{logoFile ? logoFile.name : 'Choose logo image...'}</span>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp"
                  className="hidden"
                  onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/20 disabled:opacity-60 transition"
            >
              <Users className="w-5 h-5" />
              {loading ? 'Joining...' : 'Request to Join Auction'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
