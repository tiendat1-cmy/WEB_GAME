import React from 'react';
import { Crown, WifiOff } from 'lucide-react';
import { PlayerPublic, RoomStatus } from '@sam-loc/shared';
import { CardBack } from './PlayingCard';

interface OpponentSeatProps {
  player: PlayerPublic | null;
  position: 'top' | 'left' | 'right';
  isCurrentTurn: boolean;
  isSamDeclarer: boolean;
  status: RoomStatus;
  remainingSeconds: number | null;
  totalSeconds: number;
}

export const OpponentSeat: React.FC<OpponentSeatProps> = ({
  player,
  position,
  isCurrentTurn,
  isSamDeclarer,
  status,
  remainingSeconds,
  totalSeconds,
}) => {
  if (!player) {
    return (
      <div className="flex flex-col items-center justify-center px-3 py-2 rounded-2xl border border-dashed border-emerald-400/25 bg-black/20 text-emerald-200/50 text-xs min-w-[100px] sm:min-w-[128px]">
        <span>Ghế trống</span>
      </div>
    );
  }

  const progressPct =
    isCurrentTurn && remainingSeconds !== null && totalSeconds > 0
      ? Math.max(0, Math.min(100, (remainingSeconds / totalSeconds) * 100))
      : 0;

  const isHorizontal = position === 'top';
  const miniCardCount = Math.min(player.cardCount, 5);

  return (
    <div
      className={[
        'relative flex items-center gap-2 sm:gap-2.5 px-2.5 py-2 sm:px-3.5 sm:py-2.5 rounded-2xl transition-all duration-200 backdrop-blur-md',
        isHorizontal ? 'flex-row' : 'flex-col sm:flex-row',
        isCurrentTurn
          ? 'bg-emerald-950/90 ring-2 ring-amber-400 animate-pulse-glow'
          : 'bg-black/45 border border-white/10',
        player.hasPassed ? 'opacity-65' : '',
      ].join(' ')}
    >
      {/* Avatar & Turn Timer */}
      <div className="relative flex-shrink-0">
        <div
          className={[
            'w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center text-xl sm:text-2xl shadow-inner border-2',
            isCurrentTurn
              ? 'bg-amber-500/20 border-amber-400'
              : 'bg-emerald-900/80 border-emerald-500/40',
          ].join(' ')}
        >
          {player.avatar}
        </div>

        {player.isHost && (
          <span
            title="Chủ phòng"
            className="absolute -top-1.5 -right-1 bg-amber-400 text-slate-950 rounded-full p-0.5 shadow"
          >
            <Crown className="w-3 h-3" />
          </span>
        )}

        {!player.connected && (
          <span
            title="Mất kết nối"
            className="absolute -bottom-1 -right-1 bg-rose-600 text-white rounded-full p-0.5 shadow"
          >
            <WifiOff className="w-3 h-3" />
          </span>
        )}

        {isCurrentTurn && remainingSeconds !== null && (
          <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-950 font-bold text-[10px] shadow">
            {remainingSeconds}s
          </span>
        )}
      </div>

      {/* Info & Badges */}
      <div className="flex flex-col min-w-[74px] sm:min-w-[92px]">
        <div className="flex items-center gap-1">
          <span className="font-semibold text-xs sm:text-sm text-white truncate max-w-[90px] sm:max-w-[115px]">
            {player.name}
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-emerald-200/80">
          <span className={player.score >= 0 ? 'text-amber-300 font-semibold' : 'text-rose-300 font-semibold'}>
            {player.score > 0 ? `+${player.score}` : player.score}đ
          </span>
          {status !== 'waiting' && (
            <span className="text-white/60">• {player.cardCount} lá</span>
          )}
        </div>

        {/* Turn timer bar */}
        {isCurrentTurn && (
          <div className="w-full h-1 bg-white/15 rounded-full overflow-hidden mt-1">
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-yellow-300 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}

        {/* Action / Status Pills */}
        <div className="flex flex-wrap gap-1 mt-1">
          {isSamDeclarer && (
            <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-extrabold text-[10px] uppercase tracking-wider shadow">
              Báo Sâm
            </span>
          )}
          {player.isBaoOne && (
            <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white font-extrabold text-[10px] uppercase animate-bounce">
              Báo 1 lá!
            </span>
          )}
          {!player.isBaoOne && player.lastActionText && (
            <span className="px-1.5 py-0.5 rounded bg-white/15 text-emerald-100 text-[10px] font-medium">
              {player.lastActionText}
            </span>
          )}
        </div>
      </div>

      {/* Opponent Card Backs */}
      {(status === 'sam_declaration' || status === 'playing') && player.cardCount > 0 && (
        <div className="hidden sm:flex items-center pl-1">
          <div className="flex -space-x-4">
            {Array.from({ length: miniCardCount }).map((_, idx) => (
              <CardBack key={idx} size="xs" />
            ))}
          </div>
          <span className="ml-1.5 inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-950 border border-amber-400/50 text-amber-300 font-bold text-xs shadow">
            {player.cardCount}
          </span>
        </div>
      )}
    </div>
  );
};
