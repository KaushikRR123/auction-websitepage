import { Link, useLocation } from 'react-router-dom';
import { Trophy, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { CallerRole } from '../types';

interface NavbarProps {
  roomId?: string;
  callerRole?: CallerRole | null;
}

export function Navbar({ roomId, callerRole }: NavbarProps) {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const isHost = callerRole?.role === 'host';

  const baseLinks = [
    { label: 'Home', to: '/' },
    { label: 'Create Auction', to: '/create' },
    { label: 'Join Auction', to: '/join' },
  ];

  const roomLinks = roomId
    ? [
        ...(isHost ? [{ label: 'Host Dashboard', to: `/auction/${roomId}/host` }] : []),
        { label: 'Live Auction', to: `/auction/${roomId}` },
        { label: 'Players', to: `/auction/${roomId}/players` },
        { label: 'Bidding History', to: `/auction/${roomId}/history` },
        { label: 'Highest Bids', to: `/auction/${roomId}/rankings/highest` },
        { label: 'Lowest Bids', to: `/auction/${roomId}/rankings/lowest` },
        { label: 'Team Statistics', to: `/auction/${roomId}/stats` },
        { label: 'Final Results', to: `/auction/${roomId}/results` },
      ]
    : [];

  const links = [...baseLinks, ...roomLinks];

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#060913]/85 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center shadow-lg shadow-amber-500/20">
            <Trophy className="w-5 h-5 text-slate-950" />
          </div>
          <div>
            <div className="font-display font-bold text-lg leading-none tracking-wide text-white">
              CRIC<span className="text-amber-400">AUCTION</span>
            </div>
            {roomId && (
              <div className="text-[11px] font-mono text-emerald-400">ROOM: {roomId}</div>
            )}
          </div>
        </Link>

        <nav className="hidden xl:flex items-center gap-1 overflow-x-auto">
          {links.map((l) => {
            const active = location.pathname === l.to;
            return (
              <Link
                key={l.to}
                to={l.to}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                  active
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>

        <button
          onClick={() => setOpen(!open)}
          className="xl:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          aria-label="Toggle Menu"
        >
          {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {open && (
        <div className="xl:hidden border-t border-white/10 bg-slate-950/95 px-4 py-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
          {links.map((l) => {
            const active = location.pathname === l.to;
            return (
              <Link
                key={l.to}
                to={l.to}
                onClick={() => setOpen(false)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold text-center transition ${
                  active
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 bg-white/5 hover:bg-white/10'
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </div>
      )}
    </header>
  );
}
