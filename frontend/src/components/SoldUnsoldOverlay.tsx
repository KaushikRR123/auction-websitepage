import { Gavel, ShieldAlert } from 'lucide-react';
import { resolveMediaUrl } from '../api/api';
import { OutcomeBanner } from '../hooks/useAuctionSocket';
import { formatINR } from '../utils/format';
import { PlayerAvatar } from './PlayerAvatar';

interface Props {
  outcome: OutcomeBanner | null;
  onDismiss: () => void;
}

export function SoldUnsoldOverlay({ outcome, onDismiss }: Props) {
  if (!outcome) return null;
  const isSold = outcome.type === 'sold';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
      onClick={onDismiss}
    >
      <div
        className={`relative w-full max-w-lg rounded-3xl border p-8 text-center shadow-2xl ${
          isSold
            ? 'border-emerald-400/40 bg-gradient-to-b from-emerald-950/90 via-slate-900 to-slate-950'
            : 'border-rose-400/40 bg-gradient-to-b from-rose-950/90 via-slate-900 to-slate-950'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`inline-flex items-center gap-2 px-6 py-2 rounded-xl border-2 font-display text-3xl font-bold tracking-widest uppercase animate-stamp mb-6 ${
            isSold
              ? 'border-emerald-400 text-emerald-300 bg-emerald-500/20 shadow-[0_0_30px_rgba(16,185,129,0.4)]'
              : 'border-rose-400 text-rose-300 bg-rose-500/20 shadow-[0_0_30px_rgba(244,63,94,0.4)]'
          }`}
        >
          {isSold ? <Gavel className="w-7 h-7" /> : <ShieldAlert className="w-7 h-7" />}
          {isSold ? 'SOLD!' : 'UNSOLD'}
        </div>

        <div className="flex justify-center mb-5">
          <PlayerAvatar photoUrl={outcome.photo_url} name={outcome.player_name} size="xl" />
        </div>

        <h2 className="text-3xl font-extrabold text-white">{outcome.player_name}</h2>
        <p className="text-slate-300 mt-1">
          {outcome.role} • {outcome.country}
        </p>

        {isSold ? (
          <div className="mt-6 p-5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
            <div className="text-xs uppercase tracking-widest text-slate-400">Acquired By</div>
            <div className="flex items-center justify-center gap-3">
              {outcome.team_logo_url && (
                <img
                  src={resolveMediaUrl(outcome.team_logo_url) || undefined}
                  alt={outcome.team_name}
                  className="w-10 h-10 rounded-lg object-cover border border-white/20"
                />
              )}
              <span className="text-2xl font-bold text-emerald-300">{outcome.team_name}</span>
            </div>
            <div className="text-3xl font-display font-bold text-amber-400 pt-1">
              {formatINR(outcome.sold_price)}
            </div>
          </div>
        ) : (
          <div className="mt-6 p-4 rounded-2xl bg-white/5 border border-white/10 text-slate-300 text-sm">
            No bids were placed. Added to the Unsold Players list.
          </div>
        )}

        <button
          onClick={onDismiss}
          className="mt-6 px-6 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm transition"
        >
          Continue
        </button>
      </div>
    </div>
  );
}
