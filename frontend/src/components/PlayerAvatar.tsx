import { User } from 'lucide-react';
import { resolveMediaUrl } from '../api/api';

interface PlayerAvatarProps {
  photoUrl: string | null | undefined;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const sizeMap = {
  sm: 'w-10 h-10',
  md: 'w-14 h-14',
  lg: 'w-24 h-24',
  xl: 'w-44 h-44 sm:w-52 sm:h-52',
};

export function PlayerAvatar({ photoUrl, name, size = 'md', className = '' }: PlayerAvatarProps) {
  const dims = sizeMap[size];
  const resolvedPhotoUrl = resolveMediaUrl(photoUrl);
  if (resolvedPhotoUrl) {
    return (
      <img
        src={resolvedPhotoUrl}
        alt={name}
        className={`${dims} rounded-2xl object-cover border border-white/15 bg-slate-900 shadow-lg ${className}`}
      />
    );
  }
  return (
    <div
      className={`${dims} rounded-2xl border border-white/10 bg-gradient-to-br from-slate-800 to-slate-900 flex flex-col items-center justify-center text-slate-400 ${className}`}
      title="No photo uploaded yet"
    >
      <User className={size === 'xl' ? 'w-16 h-16 opacity-60' : 'w-1/2 h-1/2 opacity-60'} />
      {size === 'xl' && <span className="text-xs mt-2 text-slate-500">No Photo Uploaded</span>}
    </div>
  );
}
