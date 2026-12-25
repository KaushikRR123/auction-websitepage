import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Gavel, Timer, Wifi, WifiOff, Users, Trophy, AlertCircle } from 'lucide-react';
import { api, resolveMediaUrl } from '../api/api';
import { useAuctionSocket } from '../hooks/useAuctionSocket';
import { CallerRole } from '../types';
import { formatINR, formatTime } from '../utils/format';
import { Navbar } from '../components/Navbar';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { SoldUnsoldOverlay } from '../components/SoldUnsoldOverlay';

export function LiveAuctionPage() {
  const { roomId = '' } = useParams<{ roomId: string }>();
  const { snapshot, connected, outcome, dismissOutcome, bidError, sendBid } = useAuctionSocket(roomId);
  const [role, setRole] = useState<CallerRole | null>(null);

  useEffect(() => {
    if (!roomId) return;
    api
      .getCallerRole(roomId)
      .then((r) => setRole(r))
      .catch(() => setRole({ role: 'spectator', team_id: null, team_status: null }));
  }, [roomId, snapshot?.teams.length]);

  const auction = snapshot?.auction;
  const teams = snapshot?.teams || [];
  const currentPlayer = snapshot?.current_player;
  const progress = snapshot?.progress;
  const recentBids = snapshot?.current_player_bids || [];

  const myTeam = role?.role === 'team' ? teams.find((t) => t.id === role.team_id) : null;
  const canJoinSlot =
    role?.role === 'spectator' &&
    teams.length < 2 &&
    auction &&
    (auction.status === 'lobby' || auction.status === 'setup');

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar roomId={roomId} callerRole={role} />
      <SoldUnsoldOverlay outcome={outcome} onDismiss={dismissOutcome} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Top Status Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-slate-900/80 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                connected ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'
              }`}
            >
              {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {connected ? 'LIVE SYNC' : 'RECONNECTING'}
            </span>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
              {auction?.name || `Room ${roomId}`}
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-xs font-bold uppercase">
              {auction?.status || '...'}
            </span>
          </div>

          {progress && (
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
              <span>
                Player:{' '}
                <strong className="text-white">
                  {progress.current_player_number ?? '-'}/{progress.total_players}
                </strong>
              </span>
              <span>
                Sold: <strong className="text-emerald-400">{progress.sold_count}</strong>
              </span>
              <span>
                Unsold: <strong className="text-rose-400">{progress.unsold_count}</strong>
              </span>
            </div>
          )}
        </div>

        {/* Join prompt if spectator and slot open */}
        {canJoinSlot && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/30 p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Users className="w-6 h-6 text-emerald-400" />
              <div>
                <div className="font-bold text-white">Team Slot Available ({teams.length}/2 Joined)</div>
                <div className="text-xs text-slate-300">
                  Are you one of the two bidding teams? Register your team name to participate.
                </div>
              </div>
            </div>
            <Link
              to={`/join?room=${roomId}`}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition"
            >
              Join as Team {teams.length + 1}
            </Link>
          </div>
        )}

        {role?.role === 'team' && myTeam?.status === 'pending' && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-950/30 p-4 text-sm text-amber-200">
            Your team <strong>{myTeam.name}</strong> has joined! Waiting for Host approval to start bidding.
          </div>
        )}

        {bidError && (
          <div className="flex items-center gap-2 p-3.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {bidError}
          </div>
        )}

        {/* Main Centerpiece: Current Player + Timer */}
        <section className="rounded-3xl border border-white/15 bg-gradient-to-b from-slate-900/95 to-slate-950/95 p-6 sm:p-8 shadow-2xl">
          {!currentPlayer ? (
            <div className="py-16 text-center space-y-3">
              <Trophy className="w-12 h-12 text-amber-400 mx-auto opacity-80" />
              <h2 className="font-display text-2xl font-bold text-white">
                {auction?.status === 'completed'
                  ? 'Auction Completed!'
                  : 'Waiting for Host to Present the Next Player'}
              </h2>
              {auction?.status === 'completed' && (
                <Link
                  to={`/auction/${roomId}/results`}
                  className="inline-block mt-2 px-6 py-3 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm"
                >
                  View Final Auction Results
                </Link>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              {/* Player Photo */}
              <div className="lg:col-span-4 flex flex-col items-center">
                <PlayerAvatar photoUrl={currentPlayer.photo_url} name={currentPlayer.name} size="xl" />
                <div className="mt-3 px-3 py-1 rounded-full bg-white/10 text-xs font-semibold text-slate-300">
                  {currentPlayer.role} • {currentPlayer.country}
                </div>
              </div>

              {/* Player Info & Current Bid */}
              <div className="lg:col-span-5 space-y-5 text-center lg:text-left">
                <div>
                  <div className="text-xs uppercase tracking-widest text-amber-400 font-bold">
                    {currentPlayer.status === 'bidding' ? 'Now On The Block' : `Status: ${currentPlayer.status.toUpperCase()}`}
                  </div>
                  <h2 className="font-display text-4xl sm:text-5xl font-bold text-white mt-1">
                    {currentPlayer.name}
                  </h2>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                    <div className="text-xs text-slate-400">Base Price</div>
                    <div className="text-xl font-bold text-slate-100 mt-0.5">
                      {formatINR(currentPlayer.base_price)}
                    </div>
                  </div>
                  <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30">
                    <div className="text-xs text-amber-300">Next Valid Bid</div>
                    <div className="text-xl font-bold text-amber-400 mt-0.5">
                      {auction?.next_valid_bid ? formatINR(auction.next_valid_bid) : '—'}
                    </div>
                  </div>
                </div>

                <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-950/70 to-slate-900 border border-emerald-500/30">
                  <div className="text-xs uppercase tracking-wider text-emerald-300">Current Highest Bid</div>
                  <div className="flex flex-wrap items-baseline justify-center lg:justify-start gap-3 mt-1">
                    <span className="font-display text-4xl font-bold text-white">
                      {auction?.current_highest_bid ? formatINR(auction.current_highest_bid) : 'No Bids Yet'}
                    </span>
                    {auction?.current_highest_team_name && (
                      <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-sm font-bold">
                        {auction.current_highest_team_name}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Countdown Timer */}
              <div className="lg:col-span-3 flex flex-col items-center justify-center p-6 rounded-2xl bg-slate-950/80 border border-white/10">
                <div className="flex items-center gap-1.5 text-xs uppercase tracking-widest text-slate-400 mb-2">
                  <Timer className="w-4 h-4 text-amber-400" />
                  Countdown
                </div>
                <div
                  className={`font-display text-7xl font-bold tabular-nums ${
                    (auction?.timer_remaining_seconds ?? 0) <= 5 && auction?.timer_running
                      ? 'text-rose-400 animate-pulse'
                      : 'text-amber-400'
                  }`}
                >
                  {auction?.timer_remaining_seconds ?? 0}s
                </div>
                <div className="text-xs text-slate-400 mt-2">
                  {auction?.timer_running ? 'Bidding Active' : 'Timer Paused / Idle'}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Side-by-Side Team Panels */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[0, 1].map((idx) => {
            const team = teams[idx];
            if (!team) {
              return (
                <div
                  key={idx}
                  className="rounded-2xl border border-dashed border-white/15 bg-slate-900/40 p-8 text-center text-slate-400"
                >
                  Waiting for Team {idx + 1} to join...
                </div>
              );
            }

            const isHighest = auction?.current_highest_team_id === team.id;
            const isMyTeam = myTeam?.id === team.id;
            const nextBid = auction?.next_valid_bid;
            const canBid =
              isMyTeam &&
              team.status === 'approved' &&
              auction?.status === 'live' &&
              currentPlayer?.status === 'bidding' &&
              auction?.timer_running &&
              !isHighest &&
              nextBid !== null &&
              nextBid !== undefined &&
              team.remaining_purse >= nextBid;

            return (
              <div
                key={team.id}
                className={`rounded-2xl border p-6 space-y-5 transition ${
                  isHighest
                    ? 'border-emerald-400/60 bg-emerald-950/20 shadow-[0_0_30px_rgba(16,185,129,0.12)]'
                    : 'border-white/10 bg-slate-900/75'
                }`}
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    {team.logo_url ? (
                      <img
                        src={resolveMediaUrl(team.logo_url) || undefined}
                        alt={team.name}
                        className="w-12 h-12 rounded-xl object-cover border border-white/15"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-slate-800 flex items-center justify-center font-display text-xl font-bold text-amber-400">
                        T{team.slot_number}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-xl font-bold text-white">{team.name}</h3>
                        {isMyTeam && (
                          <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold uppercase">
                            YOU
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">
                        Slot {team.slot_number} • {team.status.toUpperCase()}
                      </div>
                    </div>
                  </div>

                  {isHighest && (
                    <span className="px-3 py-1 rounded-full bg-emerald-500 text-slate-950 text-xs font-extrabold uppercase">
                      Highest Bidder
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-white/10">
                    <div className="text-[11px] text-slate-400">Remaining Purse</div>
                    <div className="text-base font-bold text-emerald-400 mt-0.5">
                      {formatINR(team.remaining_purse)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-white/10">
                    <div className="text-[11px] text-slate-400">Total Spent</div>
                    <div className="text-base font-bold text-amber-400 mt-0.5">
                      {formatINR(team.total_spent)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-white/10">
                    <div className="text-[11px] text-slate-400">Players Bought</div>
                    <div className="text-base font-bold text-white mt-0.5">{team.players_purchased}</div>
                  </div>
                </div>

                {isMyTeam && (
                  <button
                    onClick={() => sendBid(nextBid ?? undefined)}
                    disabled={!canBid}
                    className={`w-full py-4 rounded-xl font-display text-xl font-bold tracking-wide flex items-center justify-center gap-2 transition ${
                      canBid
                        ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 shadow-lg animate-bid-pulse'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Gavel className="w-5 h-5" />
                    {isHighest
                      ? 'YOU HOLD HIGHEST BID'
                      : nextBid && team.remaining_purse < nextBid
                      ? 'INSUFFICIENT PURSE'
                      : nextBid
                      ? `BID ${formatINR(nextBid)}`
                      : 'BIDDING PAUSED'}
                  </button>
                )}
              </div>
            );
          })}
        </section>

        {/* Live Bid Feed for Current Player */}
        {currentPlayer && (
          <section className="rounded-2xl border border-white/10 bg-slate-900/75 p-6 space-y-3">
            <h3 className="font-display text-lg font-bold text-white">
              Live Bid Feed — {currentPlayer.name}
            </h3>
            {recentBids.length === 0 ? (
              <p className="text-xs text-slate-400">No bids placed for {currentPlayer.name} yet.</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {recentBids.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-slate-950/70 border border-white/10 text-sm"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs text-slate-500">#{b.bid_number}</span>
                      <span className="font-bold text-white">{b.team_name}</span>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="font-bold text-amber-400">{formatINR(b.amount)}</span>
                      <span className="text-xs text-slate-500">{formatTime(b.created_at)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
