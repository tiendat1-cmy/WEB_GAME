import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Crown,
  Flame,
  Link2,
  LogOut,
  Maximize2,
  Minimize2,
  RotateCcw,
  Send,
  SkipForward,
  SortAsc,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  Card,
  ClientGameState,
  PlayerPublic,
  getComboHintForSelection,
  hasAnyValidPlay,
  sortCards,
} from '@sam-loc/shared';
import { sound } from '../utils/sound';
import { PlayingCard } from './PlayingCard';
import { OpponentSeat } from './OpponentSeat';
import { ChatPanel } from './ChatPanel';
import { ScoreboardModal } from './ScoreboardModal';

interface GameTableProps {
  state: ClientGameState;
  onPlayCards: (cardIds: string[]) => void;
  onPassTurn: () => void;
  onSamResponse: (action: 'sam' | 'pass') => void;
  onNextRound: () => void;
  onLeaveRoom: () => void;
  onSendChat: (text: string) => void;
  onOpenRules: () => void;
  actionError: string | null;
}

function groupCardsByCount(cards: Card[]): Card[] {
  const counts = new Map<number, number>();
  for (const c of cards) {
    counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
  }
  return [...cards].sort((a, b) => {
    const ca = counts.get(a.rank) ?? 1;
    const cb = counts.get(b.rank) ?? 1;
    if (ca !== cb) return cb - ca;
    if (a.rank !== b.rank) return a.rank - b.rank;
    return a.id.localeCompare(b.id);
  });
}

export const GameTable: React.FC<GameTableProps> = ({
  state,
  onPlayCards,
  onPassTurn,
  onSamResponse,
  onNextRound,
  onLeaveRoom,
  onSendChat,
  onOpenRules,
  actionError,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sortMode, setSortMode] = useState<'rank' | 'group'>('rank');
  const [muted, setMuted] = useState<boolean>(() => sound.isMuted());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const prevTurnRef = useRef<string | null>(null);
  const prevPlayIdRef = useRef<string | null>(null);
  const prevSamRef = useRef<string | null>(null);
  const prevRoundResultTsRef = useRef<number | null>(null);

  // Live 250ms ticker for smooth countdowns
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Clear invalid card selections when hand changes
  useEffect(() => {
    const handSet = new Set(state.myHand.map((c) => c.id));
    setSelectedIds((prev) => prev.filter((id) => handSet.has(id)));
  }, [state.myHand]);

  // Sound cues on state transitions
  useEffect(() => {
    if (
      state.status === 'playing' &&
      state.currentTurnPlayerId === state.myPlayerId &&
      prevTurnRef.current !== state.myPlayerId
    ) {
      sound.playTurnAlert();
    }
    prevTurnRef.current = state.currentTurnPlayerId;
  }, [state.status, state.currentTurnPlayerId, state.myPlayerId]);

  useEffect(() => {
    const playKey = state.lastPlay
      ? `${state.lastPlay.playerId}:${state.lastPlay.combo.cards.map((c) => c.id).join(',')}`
      : null;
    if (playKey && playKey !== prevPlayIdRef.current) {
      if (state.lastPlay?.isChop) {
        sound.playChop();
      } else {
        sound.playCard();
      }
    }
    prevPlayIdRef.current = playKey;
  }, [state.lastPlay]);

  useEffect(() => {
    if (state.samDeclarerId && state.samDeclarerId !== prevSamRef.current) {
      sound.playSam();
    }
    prevSamRef.current = state.samDeclarerId;
  }, [state.samDeclarerId]);

  useEffect(() => {
    const ts = state.lastRoundResult?.timestamp ?? null;
    if (ts && ts !== prevRoundResultTsRef.current) {
      if (state.lastRoundResult?.winnerId === state.myPlayerId) {
        sound.playWin();
      } else {
        sound.playLose();
      }
    }
    prevRoundResultTsRef.current = ts;
  }, [state.lastRoundResult, state.myPlayerId]);

  const me = useMemo(
    () => state.players.find((p) => p.id === state.myPlayerId) ?? state.players[0],
    [state.players, state.myPlayerId]
  );

  // Arrange opponents around table relative to my seatIndex
  const { rightPlayer, topPlayer, leftPlayer } = useMemo(() => {
    const mySeat = me?.seatIndex ?? 0;
    const findOffset = (offset: number): PlayerPublic | null => {
      const targetSeat = (mySeat + offset) % 4;
      return state.players.find((p) => p.seatIndex === targetSeat) ?? null;
    };
    return {
      rightPlayer: findOffset(1),
      topPlayer: findOffset(2),
      leftPlayer: findOffset(3),
    };
  }, [state.players, me]);

  const displayedHand = useMemo(() => {
    return sortMode === 'rank' ? sortCards(state.myHand) : groupCardsByCount(state.myHand);
  }, [state.myHand, sortMode]);

  const selectedCards = useMemo(() => {
    const selSet = new Set(selectedIds);
    return state.myHand.filter((c) => selSet.has(c.id));
  }, [state.myHand, selectedIds]);

  const targetCombo = state.isFreshLead ? null : state.lastPlay?.combo ?? null;
  const selectionHint = useMemo(
    () => getComboHintForSelection(selectedCards, state.myHand, targetCombo, state.rules),
    [selectedCards, state.myHand, targetCombo, state.rules]
  );

  const isMyTurn =
    state.status === 'playing' && state.currentTurnPlayerId === state.myPlayerId;

  const stuckWithOnlyTwo =
    isMyTurn &&
    state.isFreshLead &&
    !hasAnyValidPlay(state.myHand, null, state.rules);

  const canPass = isMyTurn && (!state.isFreshLead || stuckWithOnlyTwo);

  // Check if next active player has 1 card (for Den Bao reminder)
  const nextActiveHasOneCard = useMemo(() => {
    if (!isMyTurn || !state.isFreshLead || !state.rules.enforceDenBao || state.samDeclarerId) {
      return false;
    }
    const ordered = [...state.players].sort((a, b) => a.seatIndex - b.seatIndex);
    const myIdx = ordered.findIndex((p) => p.id === state.myPlayerId);
    if (myIdx === -1) return false;
    for (let step = 1; step < ordered.length; step++) {
      const cand = ordered[(myIdx + step) % ordered.length];
      if (!cand.hasPassed) {
        return cand.cardCount === 1;
      }
    }
    return false;
  }, [isMyTurn, state]);

  const turnRemainingSec =
    state.turnDeadline !== null
      ? Math.max(0, Math.ceil((state.turnDeadline - nowMs) / 1000))
      : null;

  const samRemainingSec =
    state.samDeadline !== null
      ? Math.max(0, Math.ceil((state.samDeadline - nowMs) / 1000))
      : null;

  const toggleCard = (cardId: string) => {
    sound.playSelect();
    setSelectedIds((prev) =>
      prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId]
    );
  };

  const toggleSound = () => {
    const next = !muted;
    sound.setMuted(next);
    setMuted(next);
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore on unsupported mobile browsers
    }
  };

  const copyInviteLink = async () => {
    try {
      const url = `${window.location.origin}${window.location.pathname}?room=${state.roomCode}`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
  };

  const handlePlayClick = () => {
    if (!isMyTurn || !selectionHint.canPlay) return;
    onPlayCards(selectedCards.map((c) => c.id));
  };

  const handlePassClick = () => {
    if (!canPass) return;
    sound.playPass();
    onPassTurn();
  };

  const currentTurnPlayer = state.players.find((p) => p.id === state.currentTurnPlayerId);

  return (
    <div className="h-screen w-screen overflow-hidden felt-table-bg felt-ring flex flex-col justify-between select-none">
      {/* Top Header Bar */}
      <header className="px-3 py-2 sm:px-5 sm:py-2.5 bg-black/35 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-2 z-30">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="px-2.5 py-1 rounded-xl bg-emerald-950/90 border border-amber-400/35 flex items-center gap-1.5">
            <span className="text-[11px] text-emerald-300 hidden sm:inline">Phòng</span>
            <strong className="text-xs sm:text-sm tracking-widest text-amber-300">
              {state.roomCode}
            </strong>
          </div>
          <button
            type="button"
            onClick={copyInviteLink}
            title="Sao chép link mời"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs text-white transition"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
            <span className="hidden md:inline">{copiedLink ? 'Đã chép' : 'Mời bạn'}</span>
          </button>
          <span className="text-xs sm:text-sm font-semibold text-emerald-100 truncate">
            Ván {state.roundNumber}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={toggleSound}
            title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            className="p-2 rounded-xl bg-black/40 hover:bg-black/65 border border-white/15 text-white transition"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4 text-emerald-300" />}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
            className="p-2 rounded-xl bg-black/40 hover:bg-black/65 border border-white/15 text-white transition"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenRules}
            className="p-2 sm:px-3 sm:py-2 rounded-xl bg-black/40 hover:bg-black/65 border border-white/15 text-white text-xs sm:text-sm flex items-center gap-1.5 transition"
          >
            <BookOpen className="w-4 h-4 text-amber-400" />
            <span className="hidden sm:inline">Luật</span>
          </button>

          <ChatPanel
            messages={state.chatMessages}
            myPlayerId={state.myPlayerId}
            onSend={onSendChat}
          />

          <button
            type="button"
            onClick={onLeaveRoom}
            title="Rời phòng"
            className="p-2 sm:px-3 sm:py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/30 text-rose-200 text-xs sm:text-sm flex items-center gap-1.5 transition"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Rời</span>
          </button>
        </div>
      </header>

      {/* Main Playfield */}
      <main className="relative flex-1 flex flex-col justify-between px-2 py-2 sm:px-6 sm:py-3 min-h-0">
        {/* Top Seat */}
        <div className="flex justify-center z-20">
          <OpponentSeat
            player={topPlayer}
            position="top"
            isCurrentTurn={topPlayer?.id === state.currentTurnPlayerId}
            isSamDeclarer={topPlayer?.id === state.samDeclarerId}
            status={state.status}
            remainingSeconds={turnRemainingSec}
            totalSeconds={state.rules.turnDurationSec}
          />
        </div>

        {/* Middle Row: Left Seat + Center Table + Right Seat */}
        <div className="flex-1 grid grid-cols-[auto_1fr_auto] items-center gap-1.5 sm:gap-4 my-1 min-h-0">
          {/* Left Seat */}
          <div className="flex justify-start z-20">
            <OpponentSeat
              player={leftPlayer}
              position="left"
              isCurrentTurn={leftPlayer?.id === state.currentTurnPlayerId}
              isSamDeclarer={leftPlayer?.id === state.samDeclarerId}
              status={state.status}
              remainingSeconds={turnRemainingSec}
              totalSeconds={state.rules.turnDurationSec}
            />
          </div>

          {/* Center Felt Arena */}
          <div className="relative flex flex-col items-center justify-center min-h-[150px] sm:min-h-[210px] px-2">
            {/* Banner Message */}
            {state.bannerMessage && (
              <div className="mb-2 sm:mb-3 px-3.5 py-1 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-200 text-xs sm:text-sm font-bold text-center shadow animate-banner-slide">
                {state.bannerMessage}
              </div>
            )}

            {/* Bao Sam Phase Box */}
            {state.status === 'sam_declaration' && (
              <div className="p-4 sm:p-5 rounded-3xl bg-black/55 backdrop-blur-md border border-amber-400/45 shadow-2xl text-center max-w-md space-y-3 animate-banner-slide">
                <div className="flex items-center justify-center gap-2 text-amber-300 font-extrabold text-base sm:text-lg">
                  <Flame className="w-5 h-5 text-orange-400 animate-pulse" />
                  Báo Sâm? ({samRemainingSec ?? 0}s)
                </div>
                <p className="text-xs text-slate-300">
                  Báo Sâm để được đánh trước và thắng x20 lá nếu về nhất không bị ai chặn!
                </p>
                {me?.samResponse === 'pending' ? (
                  <div className="flex items-center justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => onSamResponse('sam')}
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-black text-sm shadow-lg transition transform hover:scale-105"
                    >
                      🔥 BÁO SÂM
                    </button>
                    <button
                      type="button"
                      onClick={() => onSamResponse('pass')}
                      className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm transition"
                    >
                      Không Sâm
                    </button>
                  </div>
                ) : (
                  <p className="text-xs font-semibold text-emerald-300">
                    Bạn đã chọn Không Sâm — đang chờ người chơi khác...
                  </p>
                )}
              </div>
            )}

            {/* Center Played Cards */}
            {state.status === 'playing' && (
              <div className="flex flex-col items-center justify-center">
                {state.lastPlay && !state.isFreshLead ? (
                  <div className="relative flex flex-col items-center">
                    {/* Subtle previous play */}
                    {state.previousPlay && (
                      <div className="flex -space-x-6 opacity-35 scale-75 -mb-10 pointer-events-none">
                        {state.previousPlay.combo.cards.map((card) => (
                          <PlayingCard key={card.id} card={card} size="sm" />
                        ))}
                      </div>
                    )}

                    {/* Latest play */}
                    <div
                      key={`${state.lastPlay.playerId}-${state.lastPlay.combo.cards
                        .map((c) => c.id)
                        .join('-')}`}
                      className="flex -space-x-4 sm:-space-x-3 animate-card-pop z-10"
                    >
                      {state.lastPlay.combo.cards.map((card) => (
                        <PlayingCard key={card.id} card={card} size="md" />
                      ))}
                    </div>

                    <div className="mt-2.5 flex items-center gap-2 px-3 py-1 rounded-full bg-black/50 border border-white/15 text-xs">
                      <span className="font-semibold text-amber-300">
                        {state.lastPlay.playerName}
                      </span>
                      <span className="text-white/60">•</span>
                      <span className="text-white font-medium">
                        {state.lastPlay.isChop
                          ? state.lastPlay.chopDescription
                          : state.lastPlay.combo.label}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="px-4 py-2.5 rounded-2xl bg-black/35 border border-dashed border-emerald-400/30 text-center">
                    <p className="text-xs sm:text-sm text-emerald-100/90 font-medium">
                      {currentTurnPlayer
                        ? `Vòng mới — Lượt của ${currentTurnPlayer.id === state.myPlayerId ? 'BẠN' : currentTurnPlayer.name}`
                        : 'Đang chuẩn bị lượt...'}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Seat */}
          <div className="flex justify-end z-20">
            <OpponentSeat
              player={rightPlayer}
              position="right"
              isCurrentTurn={rightPlayer?.id === state.currentTurnPlayerId}
              isSamDeclarer={rightPlayer?.id === state.samDeclarerId}
              status={state.status}
              remainingSeconds={turnRemainingSec}
              totalSeconds={state.rules.turnDurationSec}
            />
          </div>
        </div>

        {/* Bottom Area: My Info + Hints + Hand + Action Buttons */}
        <div className="flex flex-col items-center gap-2 pb-1 z-30">
          {/* Action error / Den Bao warning / Combo Preview */}
          <div className="flex flex-wrap items-center justify-center gap-2 min-h-[26px]">
            {actionError && (
              <span className="px-3 py-1 rounded-full bg-rose-500/25 border border-rose-400/50 text-rose-200 text-xs font-semibold">
                {actionError}
              </span>
            )}
            {!actionError && nextActiveHasOneCard && (
              <span className="px-3 py-1 rounded-full bg-amber-500/25 border border-amber-400/50 text-amber-200 text-xs font-semibold flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                Người kế tiếp Báo 1 lá! Nếu đánh lẻ hãy đánh lá lớn nhất.
              </span>
            )}
            {!actionError && stuckWithOnlyTwo && (
              <span className="px-3 py-1 rounded-full bg-amber-500/25 border border-amber-400/50 text-amber-200 text-xs font-semibold">
                Chỉ còn lá 2 cuối (cấm về 2) — hãy bấm Bỏ lượt để nhường vòng!
              </span>
            )}
            {!actionError && selectedIds.length > 0 && (
              <span
                className={[
                  'px-3 py-1 rounded-full text-xs font-bold border',
                  selectionHint.canPlay
                    ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                    : 'bg-black/45 border-white/15 text-slate-300',
                ].join(' ')}
              >
                {selectionHint.canPlay
                  ? `Hợp lệ: ${selectionHint.comboLabel}`
                  : selectionHint.reason}
              </span>
            )}
          </div>

          {/* My Hand */}
          <div className="flex items-end justify-center px-2 pt-4 pb-1 max-w-full overflow-x-auto">
            <div className="flex -space-x-5 sm:-space-x-3.5 md:-space-x-2">
              {displayedHand.map((card) => (
                <PlayingCard
                  key={card.id}
                  card={card}
                  size="lg"
                  selected={selectedIds.includes(card.id)}
                  onClick={() => toggleCard(card.id)}
                />
              ))}
            </div>
          </div>

          {/* Bottom Controls Row */}
          <div className="w-full max-w-4xl flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-black/45 backdrop-blur-md border border-white/10">
            {/* My Player Badge */}
            {me && (
              <div className="flex items-center gap-2.5">
                <div
                  className={[
                    'relative w-10 h-10 rounded-full flex items-center justify-center text-xl border-2',
                    isMyTurn
                      ? 'bg-amber-500/25 border-amber-400 animate-pulse-glow'
                      : 'bg-emerald-900 border-emerald-500/40',
                  ].join(' ')}
                >
                  {me.avatar}
                  {me.isHost && (
                    <span className="absolute -top-1.5 -right-1 bg-amber-400 text-slate-950 rounded-full p-0.5">
                      <Crown className="w-3 h-3" />
                    </span>
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-sm text-white">{me.name}</span>
                    {me.id === state.samDeclarerId && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-extrabold text-[10px]">
                        BÁO SÂM
                      </span>
                    )}
                    {me.isBaoOne && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white font-extrabold text-[10px]">
                        BÁO 1 LÁ
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-amber-300 font-bold">
                      {me.score > 0 ? `+${me.score}` : me.score}đ
                    </span>
                    {isMyTurn && turnRemainingSec !== null && (
                      <span className="text-amber-400 font-extrabold animate-pulse">
                        • Lượt của bạn ({turnRemainingSec}s)
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex items-center gap-1.5 sm:gap-2 ml-auto">
              <button
                type="button"
                onClick={() => setSortMode((m) => (m === 'rank' ? 'group' : 'rank'))}
                title="Đổi kiểu xếp bài"
                className="flex items-center gap-1 px-2.5 sm:px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-medium transition"
              >
                <SortAsc className="w-4 h-4 text-emerald-300" />
                <span className="hidden sm:inline">
                  {sortMode === 'rank' ? 'Xếp đôi' : 'Xếp số'}
                </span>
              </button>

              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="flex items-center gap-1 px-2.5 sm:px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-medium transition"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span className="hidden sm:inline">Bỏ chọn</span>
                </button>
              )}

              <button
                type="button"
                disabled={!canPass}
                onClick={handlePassClick}
                className="flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-rose-500/25 hover:bg-rose-500/40 disabled:opacity-35 disabled:cursor-not-allowed border border-rose-400/40 text-rose-100 text-xs sm:text-sm font-bold transition"
              >
                <SkipForward className="w-4 h-4" />
                Bỏ lượt
              </button>

              <button
                type="button"
                disabled={!isMyTurn || !selectionHint.canPlay}
                onClick={handlePlayClick}
                className="flex items-center gap-1.5 px-4 sm:px-6 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 disabled:opacity-35 disabled:cursor-not-allowed text-slate-950 text-xs sm:text-sm font-extrabold shadow-lg transition"
              >
                <Send className="w-4 h-4" />
                Đánh bài
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* End of Round Scoreboard Modal */}
      {state.status === 'round_end' && state.lastRoundResult && (
        <ScoreboardModal
          result={state.lastRoundResult}
          isHost={Boolean(me?.isHost)}
          myPlayerId={state.myPlayerId}
          onNextRound={onNextRound}
          onLeave={onLeaveRoom}
        />
      )}
    </div>
  );
};
