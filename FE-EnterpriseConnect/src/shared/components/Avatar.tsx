import React from 'react';
import { cn } from '@/shared/utils/cn';
import { ENV } from '@/core/config/env';

export interface AvatarProps {
  name: string;
  src?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  status?: 'online' | 'offline' | 'busy' | 'away';
  className?: string;
  isSelf?: boolean;
}

export const Avatar: React.FC<AvatarProps> = ({
  name,
  src,
  size = 'md',
  status,
  className,
  isSelf = false,
}) => {
  const [prevSrc, setPrevSrc] = React.useState(src);
  const [hasError, setHasError] = React.useState(false);

  if (prevSrc !== src) {
    setPrevSrc(src);
    setHasError(false);
  }

  const sizeMap = {
    xs: 'w-5 h-5 text-[9px]',
    sm: 'w-7 h-7 text-xs',
    md: 'w-9 h-9 text-sm',
    lg: 'w-11 h-11 text-base',
    xl: 'w-14 h-14 text-lg',
    '2xl': 'w-24 h-24 text-2xl',
  };

  const statusSizeMap = {
    xs: 'w-1.5 h-1.5',
    sm: 'w-2 h-2',
    md: 'w-2.5 h-2.5',
    lg: 'w-3 h-3',
    xl: 'w-3.5 h-3.5',
    '2xl': 'w-4 h-4',
  };

  const statusColorMap = {
    online: 'bg-emerald-500',
    offline: 'bg-slate-500',
    busy: 'bg-rose-500',
    away: 'bg-amber-500',
  };

  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  const initials =
    parts.length === 0
      ? 'EC'
      : parts.length === 1
      ? parts[0].slice(0, 2).toUpperCase()
      : (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();

  const formatAvatarUrl = (url?: string | null): string | null => {
    if (!url) return null;
    const trimmed = url.trim();
    if (trimmed === '' || trimmed === 'string' || trimmed.length <= 5) return null;
    // Bỏ qua URL placeholder demo Cloudinary không tồn tại
    if (trimmed.includes('cloudinary.com/demo/') || trimmed.includes('/demo/image/upload/')) {
      return null;
    }
    if (
      trimmed.startsWith('http://') ||
      trimmed.startsWith('https://') ||
      trimmed.startsWith('blob:') ||
      trimmed.startsWith('data:')
    ) {
      return trimmed;
    }
    if (trimmed.startsWith('/')) {
      return `${ENV.API_BASE_URL}${trimmed}`;
    }
    return `${ENV.API_BASE_URL}/${trimmed}`;
  };

  const cachedActiveAvatar = isSelf ? localStorage.getItem('ec_custom_avatar_active') : null;
  const formattedSrc = formatAvatarUrl(src) || (cachedActiveAvatar ? formatAvatarUrl(cachedActiveAvatar) : null);
  const isValidSrc = !!formattedSrc && !hasError;

  const isCustomFill = Boolean(className && className.includes('w-') && className.includes('h-'));
  const innerDimensionClass = isCustomFill ? 'w-full h-full' : sizeMap[size];

  return (
    <div className={cn('relative inline-flex items-center justify-center flex-shrink-0', className)}>
      {isValidSrc ? (
        <img
          src={formattedSrc!}
          alt={name}
          onError={() => setHasError(true)}
          className={cn('rounded-full object-cover border border-slate-700/60 shadow-sm', innerDimensionClass)}
        />
      ) : (
        <div
          className={cn(
            'flex items-center justify-center rounded-full bg-[#0052cc] font-bold text-white shadow-inner select-none',
            innerDimensionClass
          )}
        >
          {initials}
        </div>
      )}

      {status && (
        <span
          className={cn(
            'absolute bottom-0 right-0 rounded-full ring-2 ring-slate-950',
            statusSizeMap[size],
            statusColorMap[status]
          )}
        />
      )}
    </div>
  );
};
