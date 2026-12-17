import React from 'react';
import { Award, Play, Trophy, Zap } from 'lucide-react';
import { RoundResult } from '@sam-loc/shared';
import { PlayingCard } from './PlayingCard';

interface ScoreboardModalProps {
  result: RoundResult | null;
  isHost: boolean;
  myPlayerId: string;
  onNextRound: () => void;
  onLeave: () => void;
}

export const ScoreboardModal: React.FC<ScoreboardModalProps> = ({
  result,
  isHost,
  myPlayerId,
  onNextRound,
  onLeave,
}) => {
  if (!result) return null;

  const sorted = [...result.breakdowns].sort((a, b) => b.totalDelta - a.totalDelta);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4 animate-banner-slide">
      <div className="w-full max-w-2xl max-h-[90vh] bg-slate-900 border border-amber-400/40 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-emerald-950 via-emerald-900 to-emerald-950 border-b border-amber-400/25 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/50 flex items-center justify-center">
              <Trophy className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <p className="text-xs text-amber-300 uppercase tracking-wider font-semibold">
                Kết quả Ván {result.roundNumber}
              </p>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                {result.reasonLabel}
              </h2>
            </div>
          </div>
        </div>

        {/* Breakdown List */}
        <div className="p-4 sm:p-5 overflow-y-auto custom-scrollbar space-y-3">
          {sorted.map((b) => {
            const isMe = b.playerId === myPlayerId;
            return (
              <div
                key={b.playerId}
                className={[
                  'rounded-xl p-3 border transition',
                  b.isWinner
                    ? 'bg-amber-500/10 border-amber-400/50'
                    : isMe
                      ? 'bg-white/10 border-emerald-400/40'
                      : 'bg-white/5 border-white/10',
                ].join(' ')}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    {b.isWinner ? (
                      <Award className="w-4 h-4 text-amber-400 flex-shrink-0" />
                    ) : (
                      <span className="w-4 h-4 rounded-full bg-white/10 inline-block flex-shrink-0" />
                    )}
                    <span className="font-bold text-sm sm:text-base text-white">
                      {b.playerName} {isMe && <span className="text-xs text-emerald-300">(Bạn)</span>}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-black/30 text-slate-200">
                      {b.note}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-right">
                    <span
                      className={[
                        'font-extrabold text-sm sm:text-base',
                        b.totalDelta > 0
                          ? 'text-emerald-400'
                          : b.totalDelta < 0
                            ? 'text-rose-400'
                            : 'text-slate-300',
                      ].join(' ')}
                    >
                      {b.totalDelta > 0 ? `+${b.totalDelta}` : b.totalDelta}đ
                    </span>
                    <span className="text-xs text-white/60">
                      Tổng: <strong className="text-amber-300">{b.newTotalScore}đ</strong>
                    </span>
                  </div>
                </div>

                {/* Remaining cards revealed */}
                {b.remainingCards.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {b.remainingCards.map((card) => (
                      <PlayingCard key={card.id} card={card} size="xs" />
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {result.chopEvents.length > 0 && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-400/25 p-3 space-y-1">
              <p className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5" />
                Chi tiết Chặt Heo / Tứ quý trong ván:
              </p>
              {result.chopEvents.map((ev, idx) => (
                <p key={idx} className="text-xs text-slate-200">
                  • {ev.description}
                </p>
              ))}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-white/10 bg-black/35 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onLeave}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-medium transition"
          >
            Rời phòng
          </button>

          {isHost ? (
            <button
              type="button"
              onClick={onNextRound}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-slate-950 font-extrabold text-sm shadow-lg transition"
            >
              <Play className="w-4 h-4 fill-current" />
              Chơi ván mới
            </button>
          ) : (
            <span className="text-xs sm:text-sm text-emerald-200/80 animate-pulse">
              Đang chờ chủ phòng bắt đầu ván mới...
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
