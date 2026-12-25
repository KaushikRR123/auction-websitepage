import { FormEvent, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Share2,
  Copy,
  Check,
  UserPlus,
  Upload,
  Trash2,
  ArrowUp,
  ArrowDown,
  Play,
  Pause,
  Gavel,
  SkipForward,
  Flag,
  CheckCircle2,
  XCircle,
  Edit3,
  ShieldAlert,
} from 'lucide-react';
import { api, resolveMediaUrl } from '../api/api';
import { useAuctionSocket } from '../hooks/useAuctionSocket';
import { CallerRole, PlayerInfo, PlayerRole } from '../types';
import { formatINR } from '../utils/format';
import { Navbar } from '../components/Navbar';
import { PlayerAvatar } from '../components/PlayerAvatar';

export function HostDashboardPage() {
  const { roomId = '' } = useParams<{ roomId: string }>();
  const { snapshot, setSnapshot } = useAuctionSocket(roomId);
  const [role, setRole] = useState<CallerRole | null>(null);
  const [loadingRole, setLoadingRole] = useState(true);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Add Player form
  const [pName, setPName] = useState('');
  const [pRole, setPRole] = useState<PlayerRole>('Batsman');
  const [pCountry, setPCountry] = useState('India');
  const [pBaseLakhs, setPBaseLakhs] = useState(20);
  const [pPhoto, setPPhoto] = useState<File | null>(null);
  const [addingPlayer, setAddingPlayer] = useState(false);

  // Edit Player state
  const [editingPlayer, setEditingPlayer] = useState<PlayerInfo | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<PlayerRole>('Batsman');
  const [editCountry, setEditCountry] = useState('');
  const [editBaseLakhs, setEditBaseLakhs] = useState(20);

  // Edit Auction settings
  const [editAuctionName, setEditAuctionName] = useState('');
  const [editIncrementLakhs, setEditIncrementLakhs] = useState(5);
  const [editTimerSec, setEditTimerSec] = useState(20);

  useEffect(() => {
    if (!roomId) return;
    setLoadingRole(true);
    api
      .getCallerRole(roomId)
      .then((r) => setRole(r))
      .catch(() => setRole({ role: 'spectator', team_id: null, team_status: null }))
      .finally(() => setLoadingRole(false));
  }, [roomId]);

  useEffect(() => {
    if (snapshot?.auction) {
      setEditAuctionName(snapshot.auction.name);
      setEditIncrementLakhs(Math.round(snapshot.auction.bid_increment / 100_000));
      setEditTimerSec(snapshot.auction.timer_seconds);
    }
  }, [snapshot?.auction?.id]);

  const notify = (type: 'ok' | 'err', msg: string) => {
    setFeedback({ type, msg });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const inviteUrl = `${window.location.origin}/auction/${roomId.toUpperCase()}`;

  const copyInvite = () => {
    navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(
    `Join our Cricket Player Auction "${snapshot?.auction.name || roomId}"!\nRoom ID: ${roomId.toUpperCase()}\nLink: ${inviteUrl}`
  )}`;

  const handleAction = async (fn: () => Promise<any>, successMsg: string) => {
    try {
      const updated = await fn();
      if (updated?.auction) setSnapshot(updated);
      notify('ok', successMsg);
    } catch (err: any) {
      notify('err', err.message || 'Operation failed');
    }
  };

  const handleAddPlayer = async (e: FormEvent) => {
    e.preventDefault();
    if (pBaseLakhs > 200) {
      notify('err', 'Base price cannot exceed ₹2 Crore (200 Lakhs)');
      return;
    }
    setAddingPlayer(true);
    try {
      const created = await api.addPlayer(roomId, {
        name: pName,
        role: pRole,
        country: pCountry,
        base_price: Math.round(pBaseLakhs * 100_000),
      });
      if (pPhoto) {
        await api.uploadPlayerPhoto(roomId, created.id, pPhoto);
      }
      const fresh = await api.getAuctionState(roomId);
      setSnapshot(fresh);
      setPName('');
      setPPhoto(null);
      notify('ok', `Added ${created.name}`);
    } catch (err: any) {
      notify('err', err.message || 'Failed to add player');
    } finally {
      setAddingPlayer(false);
    }
  };

  const handleUploadPhoto = async (playerId: number, file: File) => {
    try {
      await api.uploadPlayerPhoto(roomId, playerId, file);
      const fresh = await api.getAuctionState(roomId);
      setSnapshot(fresh);
      notify('ok', 'Player photo uploaded');
    } catch (err: any) {
      notify('err', err.message || 'Photo upload failed');
    }
  };

  const openEditPlayer = (p: PlayerInfo) => {
    setEditingPlayer(p);
    setEditName(p.name);
    setEditRole(p.role);
    setEditCountry(p.country);
    setEditBaseLakhs(Math.round(p.base_price / 100_000));
  };

  const saveEditPlayer = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingPlayer) return;
    if (editBaseLakhs > 200) {
      notify('err', 'Base price cannot exceed ₹2 Crore (200 Lakhs)');
      return;
    }
    try {
      await api.updatePlayer(roomId, editingPlayer.id, {
        name: editName,
        role: editRole,
        country: editCountry,
        base_price: Math.round(editBaseLakhs * 100_000),
      });
      const fresh = await api.getAuctionState(roomId);
      setSnapshot(fresh);
      setEditingPlayer(null);
      notify('ok', 'Player updated');
    } catch (err: any) {
      notify('err', err.message || 'Update failed');
    }
  };

  const movePlayer = async (index: number, dir: -1 | 1) => {
    if (!snapshot) return;
    const list = [...snapshot.players];
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    try {
      const updated = await api.reorderPlayers(
        roomId,
        list.map((p) => p.id)
      );
      setSnapshot(updated);
    } catch (err: any) {
      notify('err', err.message || 'Reorder failed');
    }
  };

  if (loadingRole) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar roomId={roomId} callerRole={role} />
        <div className="flex-1 flex items-center justify-center text-slate-400">Verifying host session...</div>
      </div>
    );
  }

  if (role?.role !== 'host') {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar roomId={roomId} callerRole={role} />
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-rose-500/30 bg-slate-900/90 p-8 text-center space-y-4">
            <ShieldAlert className="w-12 h-12 text-rose-400 mx-auto" />
            <h1 className="text-2xl font-bold text-white">Host Authorization Required</h1>
            <p className="text-sm text-slate-400">
              Only the auction creator with a valid host session token can access the Host Dashboard.
            </p>
            <Link
              to={`/auction/${roomId}`}
              className="inline-block px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm"
            >
              Go to Live Auction Room
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const auction = snapshot?.auction;
  const teams = snapshot?.teams || [];
  const players = snapshot?.players || [];
  const currentPlayer = snapshot?.current_player;

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar roomId={roomId} callerRole={role} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
        {feedback && (
          <div
            className={`fixed bottom-6 right-6 z-50 px-5 py-3 rounded-xl shadow-2xl border text-sm font-semibold ${
              feedback.type === 'ok'
                ? 'bg-emerald-950/95 border-emerald-400/40 text-emerald-200'
                : 'bg-rose-950/95 border-rose-400/40 text-rose-200'
            }`}
          >
            {feedback.msg}
          </div>
        )}

        {/* Top Bar: Invitation Link & Status */}
        <section className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <h1 className="font-display text-3xl font-bold text-white">
                {auction?.name || `Room ${roomId}`}
              </h1>
              <span className="px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-bold uppercase">
                {auction?.status || 'lobby'}
              </span>
            </div>
            <p className="text-sm text-slate-400">
              Share this public link with the two teams. Your private host token is never included in the link.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="px-3.5 py-2 rounded-xl bg-slate-950 border border-white/15 font-mono text-xs text-slate-200">
              {inviteUrl}
            </div>
            <button
              onClick={copyInvite}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied' : 'Copy Link'}
            </button>
            <a
              href={whatsappShareUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition"
            >
              <Share2 className="w-4 h-4" />
              WhatsApp
            </a>
          </div>
        </section>

        {/* Live Auction Control Center */}
        <section className="rounded-2xl border border-amber-500/25 bg-slate-900/80 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Auction Control Center</h2>
              <p className="text-xs text-slate-400">
                Current Player: <span className="text-amber-300 font-semibold">{currentPlayer ? currentPlayer.name : 'None selected'}</span>
                {auction?.current_highest_bid ? ` • Highest Bid: ${formatINR(auction.current_highest_bid)} (${auction.current_highest_team_name})` : ''}
                {auction ? ` • Timer: ${auction.timer_remaining_seconds}s` : ''}
              </p>
            </div>
            <Link
              to={`/auction/${roomId}`}
              className="px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-400/30 text-amber-300 text-xs font-bold hover:bg-amber-500/30 transition"
            >
              Open Live Auction Screen
            </Link>
          </div>

          <div className="flex flex-wrap gap-3">
            {auction?.status === 'lobby' && (
              <button
                onClick={() => handleAction(() => api.startAuction(roomId), 'Auction started!')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition"
              >
                <Play className="w-4 h-4" /> Start Auction
              </button>
            )}

            {auction?.status === 'live' && (
              <button
                onClick={() => handleAction(() => api.pauseAuction(roomId), 'Auction paused')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition"
              >
                <Pause className="w-4 h-4" /> Pause Auction
              </button>
            )}

            {auction?.status === 'paused' && (
              <button
                onClick={() => handleAction(() => api.resumeAuction(roomId), 'Auction resumed')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition"
              >
                <Play className="w-4 h-4" /> Resume Auction
              </button>
            )}

            <button
              onClick={() => handleAction(() => api.startBidding(roomId), 'Bidding started for current player')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-500 hover:bg-blue-400 text-white font-bold text-xs transition"
            >
              <Gavel className="w-4 h-4" /> Start Bidding
            </button>

            <button
              onClick={() => handleAction(() => api.endBidding(roomId), 'Bidding ended')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs transition"
            >
              End Bidding
            </button>

            <button
              onClick={() => handleAction(() => api.markSold(roomId), 'Player marked SOLD!')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition"
            >
              <CheckCircle2 className="w-4 h-4" /> Mark SOLD
            </button>

            <button
              onClick={() => handleAction(() => api.markUnsold(roomId), 'Player marked UNSOLD')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition"
            >
              <XCircle className="w-4 h-4" /> Mark UNSOLD
            </button>

            <button
              onClick={() => handleAction(() => api.nextPlayer(roomId, false), 'Moved to next player')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition"
            >
              <SkipForward className="w-4 h-4" /> Next Player
            </button>

            <button
              onClick={() => {
                if (window.confirm('End the complete auction and generate final results?')) {
                  handleAction(() => api.endAuction(roomId), 'Auction completed!');
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/20 border border-rose-500/40 hover:bg-rose-500/30 text-rose-200 font-bold text-xs transition ml-auto"
            >
              <Flag className="w-4 h-4" /> End Complete Auction
            </button>
          </div>
        </section>

        {/* Teams Approval + Auction Settings */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Teams */}
          <section className="rounded-2xl border border-white/10 bg-slate-900/75 p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-white">
              Participating Teams ({teams.length}/2)
            </h2>
            {teams.length === 0 ? (
              <p className="text-sm text-slate-400">
                Waiting for Team 1 and Team 2 to join using the invitation link...
              </p>
            ) : (
              <div className="space-y-3">
                {teams.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-4 p-4 rounded-xl bg-slate-950/70 border border-white/10"
                  >
                    <div className="flex items-center gap-3">
                      {t.logo_url ? (
                        <img src={resolveMediaUrl(t.logo_url) || undefined} alt={t.name} className="w-10 h-10 rounded-lg object-cover" />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-slate-800 flex items-center justify-center font-bold text-amber-400">
                          T{t.slot_number}
                        </div>
                      )}
                      <div>
                        <div className="font-bold text-white">{t.name}</div>
                        <div className="text-xs text-slate-400">
                          Purse: {formatINR(t.remaining_purse)} • Status:{' '}
                          <span
                            className={
                              t.status === 'approved' ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'
                            }
                          >
                            {t.status.toUpperCase()}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {t.status !== 'approved' && (
                        <button
                          onClick={() => handleAction(() => api.approveTeam(roomId, t.id, 'approve'), `${t.name} approved`)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs"
                        >
                          Approve
                        </button>
                      )}
                      {auction?.status === 'lobby' && (
                        <button
                          onClick={() => handleAction(() => api.approveTeam(roomId, t.id, 'reject'), `${t.name} rejected`)}
                          className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 font-semibold text-xs"
                        >
                          Reject
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Edit Auction Details */}
          <section className="rounded-2xl border border-white/10 bg-slate-900/75 p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-white">Auction Settings</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-3">
                <label className="text-xs text-slate-400">Auction Name</label>
                <input
                  value={editAuctionName}
                  onChange={(e) => setEditAuctionName(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Increment (₹ Lakhs)</label>
                <input
                  type="number"
                  min={1}
                  value={editIncrementLakhs}
                  onChange={(e) => setEditIncrementLakhs(Number(e.target.value))}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Timer (Seconds)</label>
                <input
                  type="number"
                  min={5}
                  max={300}
                  value={editTimerSec}
                  onChange={(e) => setEditTimerSec(Number(e.target.value))}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-sm text-white"
                />
              </div>
              <div className="flex items-end">
                <button
                  onClick={() =>
                    handleAction(
                      () =>
                        api.updateAuction(roomId, {
                          name: editAuctionName,
                          bid_increment: editIncrementLakhs * 100_000,
                          timer_seconds: editTimerSec,
                        }),
                      'Auction settings saved'
                    )
                  }
                  className="w-full py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition"
                >
                  Save Settings
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Add Player Form */}
        <section className="rounded-2xl border border-white/10 bg-slate-900/75 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-amber-400" />
            <h2 className="font-display text-xl font-bold text-white">Add Player (Max Base Price: ₹2 Crore)</h2>
          </div>

          <form onSubmit={handleAddPlayer} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div className="lg:col-span-2">
              <label className="text-xs text-slate-400">Player Name</label>
              <input
                type="text"
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder="e.g. Virat Kohli"
                className="mt-1 w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-sm text-white"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400">Role</label>
              <select
                value={pRole}
                onChange={(e) => setPRole(e.target.value as PlayerRole)}
                className="mt-1 w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-sm text-white"
              >
                <option value="Batsman">Batsman</option>
                <option value="Bowler">Bowler</option>
                <option value="All-rounder">All-rounder</option>
                <option value="Wicketkeeper">Wicketkeeper</option>
              </select>
            </div>

            <div>
              <label className="text-xs text-slate-400">Country</label>
              <input
                type="text"
                required
                value={pCountry}
                onChange={(e) => setPCountry(e.target.value)}
                className="mt-1 w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-sm text-white"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400">Base Price (₹ Lakhs, Max 200)</label>
              <input
                type="number"
                required
                min={1}
                max={200}
                value={pBaseLakhs}
                onChange={(e) => setPBaseLakhs(Number(e.target.value))}
                className="mt-1 w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-sm text-white"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400">Player Photo</label>
              <label className="mt-1 flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-950 border border-dashed border-white/20 hover:border-amber-400 cursor-pointer text-xs text-slate-300">
                <Upload className="w-3.5 h-3.5 text-amber-400" />
                <span className="truncate">{pPhoto ? pPhoto.name : 'Upload Photo'}</span>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp"
                  className="hidden"
                  onChange={(e) => setPPhoto(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <div className="sm:col-span-2 lg:col-span-6 flex justify-end">
              <button
                type="submit"
                disabled={addingPlayer}
                className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition"
              >
                {addingPlayer ? 'Adding...' : 'Add Player'}
              </button>
            </div>
          </form>
        </section>

        {/* Player List & Ordering */}
        <section className="rounded-2xl border border-white/10 bg-slate-900/75 p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-white">
            Complete Player Pool ({players.length})
          </h2>

          {players.length === 0 ? (
            <p className="text-sm text-slate-400">No players added yet.</p>
          ) : (
            <div className="space-y-2.5">
              {players.map((p, idx) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-4 p-3.5 rounded-xl bg-slate-950/70 border border-white/10"
                >
                  <div className="flex items-center gap-3.5">
                    <span className="text-xs font-mono text-slate-500 w-6">#{idx + 1}</span>
                    <PlayerAvatar photoUrl={p.photo_url} name={p.name} size="sm" />
                    <div>
                      <div className="font-bold text-white">{p.name}</div>
                      <div className="text-xs text-slate-400">
                        {p.role} • {p.country} • Base: <span className="text-amber-400 font-semibold">{formatINR(p.base_price)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                        p.status === 'sold'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : p.status === 'unsold'
                          ? 'bg-rose-500/20 text-rose-300'
                          : p.status === 'bidding'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {p.status}
                      {p.status === 'sold' && p.sold_price ? ` • ${formatINR(p.sold_price)}` : ''}
                    </span>

                    <label className="p-2 rounded-lg bg-white/5 hover:bg-white/15 cursor-pointer text-slate-300" title="Upload/Change Photo">
                      <Upload className="w-4 h-4" />
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadPhoto(p.id, f);
                        }}
                      />
                    </label>

                    {p.status === 'pending' && (
                      <button
                        onClick={() => handleAction(() => api.startBidding(roomId, p.id), `Started bidding for ${p.name}`)}
                        className="px-2.5 py-1.5 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 text-xs font-semibold"
                      >
                        Bid Now
                      </button>
                    )}

                    {p.status !== 'sold' && (
                      <button
                        onClick={() => openEditPlayer(p)}
                        className="p-2 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300"
                        title="Edit Player"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      onClick={() => movePlayer(idx, -1)}
                      disabled={idx === 0}
                      className="p-2 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-30 text-slate-300"
                      title="Move Up"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => movePlayer(idx, 1)}
                      disabled={idx === players.length - 1}
                      className="p-2 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-30 text-slate-300"
                      title="Move Down"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>

                    {p.status !== 'sold' && p.status !== 'bidding' && (
                      <button
                        onClick={() => handleAction(() => api.deletePlayer(roomId, p.id), `Deleted ${p.name}`)}
                        className="p-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300"
                        title="Delete Player"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Edit Player Modal */}
        {editingPlayer && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <form
              onSubmit={saveEditPlayer}
              className="w-full max-w-md rounded-2xl border border-white/15 bg-slate-900 p-6 space-y-4"
            >
              <h3 className="text-lg font-bold text-white">Edit Player</h3>
              <div>
                <label className="text-xs text-slate-400">Name</label>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-white text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Role</label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as PlayerRole)}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-white text-sm"
                >
                  <option value="Batsman">Batsman</option>
                  <option value="Bowler">Bowler</option>
                  <option value="All-rounder">All-rounder</option>
                  <option value="Wicketkeeper">Wicketkeeper</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Country</label>
                <input
                  required
                  value={editCountry}
                  onChange={(e) => setEditCountry(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-white text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Base Price (₹ Lakhs, Max 200)</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={200}
                  value={editBaseLakhs}
                  onChange={(e) => setEditBaseLakhs(Number(e.target.value))}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-white text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingPlayer(null)}
                  className="px-4 py-2 rounded-lg bg-white/10 text-sm text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold text-sm"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
