import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Crown,
  Link2,
  LogOut,
  Play,
  UserX,
  Users,
  WifiOff,
} from 'lucide-react';
import { ClientGameState } from '@sam-loc/shared';
import { ChatPanel } from './ChatPanel';

interface WaitingRoomProps {
  state: ClientGameState;
  onStartGame: () => void;
  onLeaveRoom: () => void;
  onKickPlayer: (playerId: string) => void;
  onSendChat: (text: string) => void;
  onOpenRules: () => void;
}

export const WaitingRoom: React.FC<WaitingRoomProps> = ({
  state,
  onStartGame,
  onLeaveRoom,
  onKickPlayer,
  onSendChat,
  onOpenRules,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const me = state.players.find((p) => p.id === state.myPlayerId);
  const isHost = Boolean(me?.isHost);
  const canStart = isHost && state.players.length >= state.rules.minPlayersToStart;

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?room=${state.roomCode}`
      : '';

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(state.roomCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen felt-table-bg flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-3xl bg-slate-900/85 backdrop-blur-xl border border-emerald-400/25 rounded-3xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-black/30 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs text-emerald-300 uppercase tracking-wider font-semibold">
              Phòng chờ Sâm Lốc (Tối đa 4 người)
            </span>
            <div className="flex items-center gap-2.5 mt-1">
              <span className="text-2xl sm:text-3xl font-black tracking-[0.2em] text-amber-300">
                {state.roomCode}
              </span>
              <button
                type="button"
                onClick={copyCode}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white transition"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCode ? 'Đã chép' : 'Mã'}
              </button>
              <button
                type="button"
                onClick={copyLink}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/30 text-xs text-emerald-200 transition"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Link2 className="w-3.5 h-3.5" />}
                {copiedLink ? 'Đã chép link!' : 'Sao chép link mời'}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenRules}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs sm:text-sm font-medium text-white transition"
            >
              <BookOpen className="w-4 h-4 text-amber-400" />
              Luật
            </button>
            <ChatPanel
              messages={state.chatMessages}
              myPlayerId={state.myPlayerId}
              onSend={onSendChat}
            />
          </div>
        </div>

        {/* 4 Seats Grid */}
        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between text-xs sm:text-sm text-slate-300">
            <span className="flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-400" />
              Đã vào phòng:{' '}
              <strong className="text-white">{state.players.length} / 4</strong> người
            </span>
            <span className="text-amber-300/90">
              Cược: {state.rules.baseStake}đ/lá • {state.rules.turnDurationSec}s/lượt
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[0, 1, 2, 3].map((seatIdx) => {
              const p = state.players.find((pl) => pl.seatIndex === seatIdx);
              if (!p) {
                return (
                  <div
                    key={seatIdx}
                    className="h-20 rounded-2xl border-2 border-dashed border-emerald-400/20 bg-black/20 flex items-center justify-center text-sm text-emerald-200/40"
                  >
                    Vị trí {seatIdx + 1} • Đang chờ người chơi...
                  </div>
                );
              }

              const isMe = p.id === state.myPlayerId;
              return (
                <div
                  key={p.id}
                  className={[
                    'h-20 rounded-2xl px-4 flex items-center justify-between border transition',
                    isMe
                      ? 'bg-emerald-950/80 border-emerald-400/50'
                      : 'bg-white/5 border-white/15',
                  ].join(' ')}
                >
                  <div className="flex items-center gap-3">
                    <div className="relative w-12 h-12 rounded-full bg-emerald-900 border border-amber-400/40 flex items-center justify-center text-2xl">
                      {p.avatar}
                      {p.isHost && (
                        <span className="absolute -top-1.5 -right-1 bg-amber-400 text-slate-950 rounded-full p-0.5">
                          <Crown className="w-3 h-3" />
                        </span>
                      )}
                      {!p.connected && (
                        <span className="absolute -bottom-1 -right-1 bg-rose-600 text-white rounded-full p-0.5">
                          <WifiOff className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <div>
                      <div className="font-bold text-white flex items-center gap-1.5">
                        {p.name}
                        {isMe && (
                          <span className="text-[11px] px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-300">
                            Bạn
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400">
                        Vị trí {seatIdx + 1} • {p.isHost ? 'Chủ phòng' : 'Thành viên'}
                      </p>
                    </div>
                  </div>

                  {isHost && !isMe && (
                    <button
                      type="button"
                      onClick={() => onKickPlayer(p.id)}
                      title="Mời ra khỏi phòng"
                      className="p-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 transition"
                    >
                      <UserX className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Active Rules Summary */}
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            <span className="px-2.5 py-1 rounded-full bg-white/10 text-slate-200">
              {state.rules.allowThreeConsecutivePairs ? '✓ 3 đôi thông chặt Heo' : '✗ Không dùng 3 đôi thông'}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white/10 text-slate-200">
              {state.rules.allowLowAceTwoStraight ? '✓ Sảnh A-2-3 & 2-3-4' : '✗ Sảnh 3→A'}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white/10 text-slate-200">
              {state.rules.allowInstantWin ? '✓ Có Ăn trắng' : '✗ Không Ăn trắng'}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white/10 text-slate-200">
              {state.rules.forbidEndingWithTwo ? '✓ Cấm về 2' : '✓ Cho phép về 2'}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white/10 text-slate-200">
              {state.rules.enforceDenBao ? '✓ Đền Báo 1 lá' : '✗ Không Đền Báo'}
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-4 bg-black/35 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onLeaveRoom}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-rose-500/25 text-white text-sm font-semibold transition"
          >
            <LogOut className="w-4 h-4" />
            Rời phòng
          </button>

          {isHost ? (
            <button
              type="button"
              disabled={!canStart}
              onClick={onStartGame}
              className="flex items-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 font-extrabold text-sm sm:text-base shadow-lg transition"
            >
              <Play className="w-4 h-4 fill-current" />
              {canStart
                ? 'Bắt đầu ván đấu'
                : `Chờ đủ ${state.rules.minPlayersToStart} người (${state.players.length}/${state.rules.minPlayersToStart})`}
            </button>
          ) : (
            <span className="text-xs sm:text-sm text-emerald-200/80 animate-pulse">
              Đang chờ chủ phòng bấm Bắt đầu...
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
