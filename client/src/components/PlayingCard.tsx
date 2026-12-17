import React from 'react';
import { Card, rankToLabel, suitToSymbol } from '@sam-loc/shared';

interface PlayingCardProps {
  card: Card;
  selected?: boolean;
  disabled?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  onClick?: () => void;
  className?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'w-9 h-12 rounded-md text-[10px]',
  sm: 'w-12 h-16 sm:w-14 sm:h-20 rounded-lg text-xs sm:text-sm',
  md: 'w-14 h-20 sm:w-16 sm:h-24 rounded-lg text-sm sm:text-base',
  lg: 'w-14 h-20 sm:w-[74px] sm:h-[106px] md:w-20 md:h-28 rounded-xl text-sm sm:text-base md:text-lg',
};

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  selected = false,
  disabled = false,
  size = 'lg',
  onClick,
  className = '',
}) => {
  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const rankText = rankToLabel(card.rank);
  const suitSym = suitToSymbol(card.suit);
  const colorClass = isRed ? 'text-red-600' : 'text-slate-900';

  return (
    <button
      type="button"
      disabled={disabled || !onClick}
      onClick={onClick}
      aria-label={`${rankText}${suitSym}`}
      className={[
        'relative select-none bg-white border border-slate-300 shadow-[0_3px_10px_rgba(0,0,0,0.38)]',
        'flex flex-col justify-between p-1 sm:p-1.5 transition-all duration-150 ease-out',
        SIZE_CLASSES[size],
        colorClass,
        onClick && !disabled ? 'cursor-pointer hover:-translate-y-1.5 active:scale-95' : 'cursor-default',
        selected ? '-translate-y-4 sm:-translate-y-6 ring-2 ring-amber-400 border-amber-400 shadow-[0_10px_24px_rgba(251,191,36,0.45)] z-20' : '',
        disabled && onClick ? 'opacity-90' : '',
        className,
      ].join(' ')}
    >
      {/* Top-left corner */}
      <div className="flex flex-col items-center leading-none self-start font-bold">
        <span className="tracking-tighter">{rankText}</span>
        <span className="text-[0.85em] -mt-0.5">{suitSym}</span>
      </div>

      {/* Center suit */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <span
          className={[
            size === 'xs' ? 'text-base' : size === 'sm' ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl md:text-4xl',
            'opacity-90',
          ].join(' ')}
        >
          {suitSym}
        </span>
      </div>

      {/* Bottom-right corner (rotated) */}
      {size !== 'xs' && (
        <div className="flex flex-col items-center leading-none self-end rotate-180 font-bold">
          <span className="tracking-tighter">{rankText}</span>
          <span className="text-[0.85em] -mt-0.5">{suitSym}</span>
        </div>
      )}
    </button>
  );
};

export const CardBack: React.FC<{ size?: 'xs' | 'sm'; className?: string }> = ({
  size = 'xs',
  className = '',
}) => {
  const dims = size === 'xs' ? 'w-6 h-9 rounded' : 'w-10 h-14 rounded-md';
  return (
    <div
      className={[
        dims,
        'bg-white p-0.5 shadow-md border border-slate-200 select-none',
        className,
      ].join(' ')}
    >
      <div className="w-full h-full rounded-[3px] bg-gradient-to-br from-blue-900 via-indigo-900 to-slate-900 border border-amber-400/50 flex items-center justify-center">
        <div className="w-2.5 h-2.5 rotate-45 border border-amber-300/60 bg-amber-400/20" />
      </div>
    </div>
  );
};
