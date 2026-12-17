import { randomUUID } from 'node:crypto';
import {
  CHOP_QUAD_PENALTY_CARDS,
  CHOP_THREE_PAIRS_PENALTY_CARDS,
  CHOP_TWO_PENALTY_CARDS,
  CONG_PENALTY_CARDS,
  Card,
  ChatMessage,
  ChopEvent,
  ClientGameState,
  DEFAULT_ROOM_RULES,
  INSTANT_WIN_PENALTY_CARDS,
  PlayerPublic,
  PlayerRoundBreakdown,
  RoomRules,
  RoomStatus,
  RoundResult,
  RoundWinReason,
  SAM_PENALTY_CARDS,
  TablePlay,
  canPlaySelection,
  countThoiPenalties,
  createDeck,
  detectInstantWin,
  didViolateDenBao,
  findLowestCardHolderIndex,
  hasAnyValidPlay,
  isChopPlay,
  pickAutoLeadCards,
  shuffleDeck,
  sortCards,
} from '@sam-loc/shared';

export const MAX_ROOM_PLAYERS = 4;

export interface PlayerInternal {
  id: string;
  token: string;
  socketId: string | null;
  seatIndex: number;
  name: string;
  avatar: string;
  score: number;
  hand: Card[];
  connected: boolean;
  disconnectedAt: number | null;
  isHost: boolean;
  hasPassed: boolean;
  hasPlayedAnyCard: boolean;
  declaredSam: boolean;
  samResponse: 'pending' | 'pass' | 'sam';
  lastActionText?: string;
}

export interface ActionResult {
  ok: boolean;
  error?: string;
  roundEnded?: RoundResult;
}

export class GameRoomEngine {
  public readonly roomCode: string;
  public rules: RoomRules;
  public status: RoomStatus = 'waiting';
  public roundNumber = 0;
  public players: PlayerInternal[] = [];
  public currentTurnPlayerId: string | null = null;
  public turnDeadline: number | null = null;
  public samDeadline: number | null = null;
  public samDeclarerId: string | null = null;
  public lastPlay: TablePlay | null = null;
  public previousPlay: TablePlay | null = null;
  public isFreshLead = true;
  public chopEvents: ChopEvent[] = [];
  public lastRoundResult: RoundResult | null = null;
  public bannerMessage: string | null = null;
  public chatMessages: ChatMessage[] = [];

  private previousRoundWinnerId: string | null = null;
  private roundStartingPlayerId: string | null = null;
  private pendingDenBaoPlayerId: string | null = null;
  private pendingDenBaoTargetId: string | null = null;

  constructor(roomCode: string, rules?: Partial<RoomRules>) {
    this.roomCode = roomCode;
    this.rules = { ...DEFAULT_ROOM_RULES, ...rules };
    this.clampRules();
  }

  private clampRules(): void {
    this.rules.baseStake = Math.max(1, Math.min(100, Math.round(this.rules.baseStake)));
    this.rules.turnDurationSec = Math.max(10, Math.min(60, Math.round(this.rules.turnDurationSec)));
    this.rules.samDeclarationDurationSec = Math.max(
      5,
      Math.min(30, Math.round(this.rules.samDeclarationDurationSec))
    );
    this.rules.minPlayersToStart = Math.max(
      2,
      Math.min(MAX_ROOM_PLAYERS, Math.round(this.rules.minPlayersToStart))
    );
  }

  public updateRules(requesterId: string, partial: Partial<RoomRules>): ActionResult {
    const requester = this.getPlayer(requesterId);
    if (!requester || !requester.isHost) {
      return { ok: false, error: 'Chỉ chủ phòng mới có quyền thay đổi luật chơi.' };
    }
    if (this.status !== 'waiting' && this.status !== 'round_end') {
      return { ok: false, error: 'Không thể đổi luật khi ván đấu đang diễn ra.' };
    }
    this.rules = { ...this.rules, ...partial };
    this.clampRules();
    this.addSystemChat(`${requester.name} đã cập nhật cài đặt luật phòng.`);
    return { ok: true };
  }

  public addPlayer(params: {
    name: string;
    avatar: string;
    socketId: string;
    playerToken?: string;
  }): { ok: boolean; player?: PlayerInternal; reconnected?: boolean; error?: string } {
    const cleanName = params.name.trim().slice(0, 20) || 'Người chơi';
    const cleanAvatar = params.avatar || '🃏';

    // Check reconnect by token
    if (params.playerToken) {
      const existing = this.players.find((p) => p.token === params.playerToken);
      if (existing) {
        existing.socketId = params.socketId;
        existing.connected = true;
        existing.disconnectedAt = null;
        if (cleanName) existing.name = cleanName;
        if (cleanAvatar) existing.avatar = cleanAvatar;
        this.addSystemChat(`${existing.name} đã kết nối lại vào bàn.`);
        return { ok: true, player: existing, reconnected: true };
      }
    }

    if (this.status === 'sam_declaration' || this.status === 'playing') {
      return {
        ok: false,
        error: 'Ván đấu đang diễn ra, không thể tham gia giữa chừng.',
      };
    }

    if (this.players.length >= MAX_ROOM_PLAYERS) {
      return {
        ok: false,
        error: 'Phòng đã đủ 4 người chơi.',
      };
    }

    // Find lowest free seatIndex 0..3
    const usedSeats = new Set(this.players.map((p) => p.seatIndex));
    let seatIndex = 0;
    while (usedSeats.has(seatIndex) && seatIndex < MAX_ROOM_PLAYERS) {
      seatIndex++;
    }

    const isHost = this.players.length === 0;
    const player: PlayerInternal = {
      id: randomUUID(),
      token: randomUUID(),
      socketId: params.socketId,
      seatIndex,
      name: cleanName,
      avatar: cleanAvatar,
      score: 0,
      hand: [],
      connected: true,
      disconnectedAt: null,
      isHost,
      hasPassed: false,
      hasPlayedAnyCard: false,
      declaredSam: false,
      samResponse: 'pending',
    };

    this.players.push(player);
    this.players.sort((a, b) => a.seatIndex - b.seatIndex);
    this.addSystemChat(`${player.name} đã vào phòng (Ghế ${seatIndex + 1}).`);
    return { ok: true, player, reconnected: false };
  }

  public markDisconnected(socketId: string): PlayerInternal | null {
    const player = this.players.find((p) => p.socketId === socketId);
    if (!player) return null;
    player.connected = false;
    player.socketId = null;
    player.disconnectedAt = Date.now();
    this.addSystemChat(`${player.name} bị mất kết nối.`);
    return player;
  }

  public removePlayer(playerId: string): { removed?: PlayerInternal; hostTransferredTo?: PlayerInternal } {
    const idx = this.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return {};

    const [removed] = this.players.splice(idx, 1);
    this.addSystemChat(`${removed.name} đã rời phòng.`);

    let hostTransferredTo: PlayerInternal | undefined;
    if (removed.isHost && this.players.length > 0) {
      const nextHost = this.players.find((p) => p.connected) ?? this.players[0];
      nextHost.isHost = true;
      hostTransferredTo = nextHost;
      this.addSystemChat(`${nextHost.name} trở thành chủ phòng mới.`);
    }

    // If round was active and too few players remain, reset to waiting
    if (
      (this.status === 'sam_declaration' || this.status === 'playing') &&
      this.players.length < 2
    ) {
      this.resetToWaiting();
    }

    return { removed, hostTransferredTo };
  }

  public kickPlayer(requesterId: string, targetPlayerId: string): ActionResult {
    const requester = this.getPlayer(requesterId);
    if (!requester || !requester.isHost) {
      return { ok: false, error: 'Chỉ chủ phòng mới có thể mời người chơi ra.' };
    }
    if (requesterId === targetPlayerId) {
      return { ok: false, error: 'Không thể tự kick chính mình.' };
    }
    if (this.status !== 'waiting' && this.status !== 'round_end') {
      return { ok: false, error: 'Không thể đuổi người chơi khi đang đánh bài.' };
    }
    const { removed } = this.removePlayer(targetPlayerId);
    if (!removed) {
      return { ok: false, error: 'Không tìm thấy người chơi.' };
    }
    return { ok: true };
  }

  private resetToWaiting(): void {
    this.status = 'waiting';
    this.currentTurnPlayerId = null;
    this.turnDeadline = null;
    this.samDeadline = null;
    this.samDeclarerId = null;
    this.lastPlay = null;
    this.previousPlay = null;
    this.isFreshLead = true;
    this.chopEvents = [];
    this.bannerMessage = null;
    this.pendingDenBaoPlayerId = null;
    this.pendingDenBaoTargetId = null;
    for (const p of this.players) {
      p.hand = [];
      p.hasPassed = false;
      p.hasPlayedAnyCard = false;
      p.declaredSam = false;
      p.samResponse = 'pending';
      p.lastActionText = undefined;
    }
  }

  public startRound(requesterId: string, customHands?: Card[][]): ActionResult {
    const requester = this.getPlayer(requesterId);
    if (!requester || !requester.isHost) {
      return { ok: false, error: 'Chỉ chủ phòng mới có quyền bắt đầu ván đấu.' };
    }
    if (this.status !== 'waiting' && this.status !== 'round_end') {
      return { ok: false, error: 'Ván đấu đang diễn ra.' };
    }
    if (this.players.length < this.rules.minPlayersToStart) {
      return {
        ok: false,
        error: `Cần ít nhất ${this.rules.minPlayersToStart} người chơi để bắt đầu.`,
      };
    }

    this.roundNumber += 1;
    this.lastRoundResult = null;
    this.lastPlay = null;
    this.previousPlay = null;
    this.isFreshLead = true;
    this.chopEvents = [];
    this.samDeclarerId = null;
    this.bannerMessage = null;
    this.pendingDenBaoPlayerId = null;
    this.pendingDenBaoTargetId = null;

    // Deal 10 cards per player
    const deck = shuffleDeck(createDeck());
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      const rawHand = customHands?.[i]
        ? [...customHands[i]]
        : deck.slice(i * 10, (i + 1) * 10);
      p.hand = sortCards(rawHand);
      p.hasPassed = false;
      p.hasPlayedAnyCard = false;
      p.declaredSam = false;
      p.samResponse = 'pending';
      p.lastActionText = undefined;
    }

    // Determine starting player for normal play
    let startIdx = 0;
    if (this.previousRoundWinnerId) {
      const winnerIdx = this.players.findIndex((p) => p.id === this.previousRoundWinnerId);
      startIdx =
        winnerIdx !== -1
          ? winnerIdx
          : findLowestCardHolderIndex(this.players.map((p) => p.hand));
    } else {
      startIdx = findLowestCardHolderIndex(this.players.map((p) => p.hand));
    }
    this.roundStartingPlayerId = this.players[startIdx].id;

    // Check Instant Win (An trang)
    if (this.rules.allowInstantWin) {
      let bestWin: { player: PlayerInternal; priority: number; label: string } | null = null;
      for (let offset = 0; offset < this.players.length; offset++) {
        const p = this.players[(startIdx + offset) % this.players.length];
        const match = detectInstantWin(p.hand);
        if (match && (!bestWin || match.priority > bestWin.priority)) {
          bestWin = { player: p, priority: match.priority, label: match.label };
        }
      }

      if (bestWin) {
        const result = this.finishRoundWithFlatPenalty(
          bestWin.player.id,
          'instant_win',
          bestWin.label,
          INSTANT_WIN_PENALTY_CARDS
        );
        this.addSystemChat(`Ván ${this.roundNumber}: ${bestWin.player.name} ${bestWin.label}!`);
        return { ok: true, roundEnded: result };
      }
    }

    // Enter Bao Sam declaration phase
    this.status = 'sam_declaration';
    this.currentTurnPlayerId = null;
    this.turnDeadline = null;
    this.samDeadline = Date.now() + this.rules.samDeclarationDurationSec * 1000;
    this.bannerMessage = 'Giai đoạn Báo Sâm — Chọn Báo Sâm hoặc Không Sâm';
    this.addSystemChat(`Ván ${this.roundNumber} bắt đầu! Mời chọn Báo Sâm.`);
    return { ok: true };
  }

  public respondSam(playerId: string, action: 'sam' | 'pass'): ActionResult {
    if (this.status !== 'sam_declaration') {
      return { ok: false, error: 'Hiện không ở giai đoạn Báo Sâm.' };
    }
    const player = this.getPlayer(playerId);
    if (!player) {
      return { ok: false, error: 'Không tìm thấy người chơi.' };
    }

    if (action === 'sam') {
      player.declaredSam = true;
      player.samResponse = 'sam';
      player.lastActionText = 'Báo Sâm!';
      this.samDeclarerId = player.id;
      this.status = 'playing';
      this.samDeadline = null;
      this.currentTurnPlayerId = player.id;
      this.isFreshLead = true;
      this.turnDeadline = Date.now() + this.rules.turnDurationSec * 1000;
      this.bannerMessage = `${player.name} đã BÁO SÂM!`;
      this.addSystemChat(`🔥 ${player.name} BÁO SÂM!`);
      return { ok: true };
    }

    player.samResponse = 'pass';
    player.lastActionText = 'Không Sâm';

    const allResponded = this.players.every((p) => p.samResponse !== 'pending');
    if (allResponded) {
      this.beginNormalPlayAfterSam();
    }
    return { ok: true };
  }

  public handleSamTimeout(): boolean {
    if (this.status !== 'sam_declaration') return false;
    this.beginNormalPlayAfterSam();
    return true;
  }

  private beginNormalPlayAfterSam(): void {
    this.status = 'playing';
    this.samDeadline = null;
    this.samDeclarerId = null;
    for (const p of this.players) {
      p.lastActionText = undefined;
    }
    const starterId = this.roundStartingPlayerId ?? this.players[0].id;
    const starter = this.getPlayer(starterId) ?? this.players[0];
    this.currentTurnPlayerId = starter.id;
    this.isFreshLead = true;
    this.turnDeadline = Date.now() + this.rules.turnDurationSec * 1000;
    this.bannerMessage = `${starter.name} đánh trước!`;
    this.addSystemChat(`Bắt đầu ván: ${starter.name} đi trước.`);
  }

  public playCards(playerId: string, cardIds: string[]): ActionResult {
    if (this.status !== 'playing') {
      return { ok: false, error: 'Ván đấu chưa ở trạng thái đánh bài.' };
    }
    if (this.currentTurnPlayerId !== playerId) {
      return { ok: false, error: 'Chưa đến lượt của bạn.' };
    }

    const player = this.getPlayer(playerId);
    if (!player) {
      return { ok: false, error: 'Không tìm thấy người chơi.' };
    }

    const cardMap = new Map(player.hand.map((c) => [c.id, c]));
    const selectedCards: Card[] = [];
    for (const id of cardIds) {
      const found = cardMap.get(id);
      if (!found) {
        return { ok: false, error: 'Lá bài không hợp lệ hoặc không có trên tay.' };
      }
      selectedCards.push(found);
    }

    const targetCombo = this.isFreshLead ? null : this.lastPlay?.combo ?? null;
    const validation = canPlaySelection(selectedCards, player.hand, targetCombo, this.rules);
    if (!validation.valid || !validation.combo) {
      return { ok: false, error: validation.error ?? 'Nước đi không hợp lệ.' };
    }

    const combo = validation.combo;
    const nextActive = this.getNextActivePlayer(player.id);

    // Track Den Bao violation before removing cards
    if (
      this.rules.enforceDenBao &&
      !this.samDeclarerId &&
      this.isFreshLead &&
      nextActive &&
      didViolateDenBao(combo, player.hand, nextActive.hand.length, true)
    ) {
      this.pendingDenBaoPlayerId = player.id;
      this.pendingDenBaoTargetId = nextActive.id;
    } else if (this.pendingDenBaoTargetId !== player.id) {
      // Any intervening action that isn't the 1-card player winning clears pending Den Bao
      this.pendingDenBaoPlayerId = null;
      this.pendingDenBaoTargetId = null;
    }

    // Remove played cards from hand
    const playedSet = new Set(cardIds);
    const handBeforePlayCount = player.hand.length;
    player.hand = player.hand.filter((c) => !playedSet.has(c.id));
    player.hasPlayedAnyCard = true;
    player.lastActionText = combo.label;

    const chop = isChopPlay(combo, targetCombo);
    let chopDesc: string | undefined;
    if (chop && this.lastPlay && targetCombo) {
      let penaltyCards = CHOP_TWO_PENALTY_CARDS;
      if (targetCombo.type === 'quad') {
        penaltyCards = CHOP_QUAD_PENALTY_CARDS;
        chopDesc = `Chặt đè ${targetCombo.label}!`;
      } else if (targetCombo.type === 'three_pairs') {
        penaltyCards = CHOP_THREE_PAIRS_PENALTY_CARDS;
        chopDesc = `Chặt ${targetCombo.label}!`;
      } else {
        chopDesc = `Chặt Heo!`;
      }

      const chopEvent: ChopEvent = {
        fromPlayerId: this.lastPlay.playerId,
        fromPlayerName: this.lastPlay.playerName,
        toPlayerId: player.id,
        toPlayerName: player.name,
        description: `${player.name} ${chopDesc} (${this.lastPlay.playerName})`,
        penaltyCards,
      };
      this.chopEvents.push(chopEvent);
      this.addSystemChat(`⚡ ${chopEvent.description} (-${penaltyCards * this.rules.baseStake}đ)`);
    }

    this.previousPlay = this.lastPlay;
    this.lastPlay = {
      playerId: player.id,
      playerName: player.name,
      combo,
      isChop: chop,
      chopDescription: chopDesc,
    };
    this.isFreshLead = false;

    // 1. If Sam Declarer is blocked by someone else -> Chat Sam immediately!
    if (this.samDeclarerId && player.id !== this.samDeclarerId) {
      const samPlayer = this.getPlayer(this.samDeclarerId)!;
      const totalCards = SAM_PENALTY_CARDS * (this.players.length - 1);
      const result = this.finishSamFailed(player, samPlayer, totalCards);
      this.addSystemChat(`💥 ${player.name} CHẶT SÂM thành công ${samPlayer.name}!`);
      return { ok: true, roundEnded: result };
    }

    // 2. If Sam Declarer empties hand -> Sam Success!
    if (this.samDeclarerId && player.id === this.samDeclarerId && player.hand.length === 0) {
      const result = this.finishRoundWithFlatPenalty(
        player.id,
        'sam_success',
        `${player.name} Báo Sâm thành công!`,
        SAM_PENALTY_CARDS
      );
      this.addSystemChat(`🏆 ${player.name} BÁO SÂM THÀNH CÔNG!`);
      return { ok: true, roundEnded: result };
    }

    // 3. Normal Win (emptied hand)
    if (player.hand.length === 0) {
      const denBaoCulprit =
        this.pendingDenBaoPlayerId &&
        this.pendingDenBaoTargetId === player.id &&
        handBeforePlayCount === 1
          ? this.getPlayer(this.pendingDenBaoPlayerId)
          : undefined;

      const result = this.finishNormalRound(player, denBaoCulprit ?? undefined);
      return { ok: true, roundEnded: result };
    }

    // Clear pending Den Bao if the target played without winning
    if (this.pendingDenBaoTargetId === player.id) {
      this.pendingDenBaoPlayerId = null;
      this.pendingDenBaoTargetId = null;
    }

    // Check Bao 1 la
    if (player.hand.length === 1) {
      this.bannerMessage = `${player.name} BÁO 1 LÁ!`;
      this.addSystemChat(`⚠️ ${player.name} còn 1 lá (BÁO)!`);
    } else if (chopDesc) {
      this.bannerMessage = `${player.name}: ${chopDesc}`;
    } else {
      this.bannerMessage = null;
    }

    // Advance turn to next active player
    const upcoming = this.getNextActivePlayer(player.id);
    this.currentTurnPlayerId = upcoming ? upcoming.id : player.id;
    this.turnDeadline = Date.now() + this.rules.turnDurationSec * 1000;

    return { ok: true };
  }

  public passTurn(playerId: string): ActionResult {
    if (this.status !== 'playing') {
      return { ok: false, error: 'Ván đấu chưa ở trạng thái đánh bài.' };
    }
    if (this.currentTurnPlayerId !== playerId) {
      return { ok: false, error: 'Chưa đến lượt của bạn.' };
    }

    const player = this.getPlayer(playerId);
    if (!player) {
      return { ok: false, error: 'Không tìm thấy người chơi.' };
    }

    // On a fresh lead, passing is forbidden UNLESS player only holds a single 2 and forbidEndingWithTwo prevents playing it.
    if (this.isFreshLead) {
      if (hasAnyValidPlay(player.hand, null, this.rules)) {
        return { ok: false, error: 'Bạn đang được mở vòng mới, không thể bỏ lượt.' };
      }
      // Edge case: only last 2 left on fresh lead -> pass lead safely to next player
      const nextSeat = this.getNextSeatPlayer(player.id);
      player.lastActionText = 'Còn 2 cuối';
      this.currentTurnPlayerId = nextSeat.id;
      this.isFreshLead = true;
      this.lastPlay = null;
      this.previousPlay = null;
      this.turnDeadline = Date.now() + this.rules.turnDurationSec * 1000;
      this.bannerMessage = `${player.name} chỉ còn lá 2 cuối — chuyển vòng cho ${nextSeat.name}!`;
      return { ok: true };
    }

    player.hasPassed = true;
    player.lastActionText = 'Bỏ lượt';

    if (this.pendingDenBaoTargetId === player.id) {
      this.pendingDenBaoPlayerId = null;
      this.pendingDenBaoTargetId = null;
    }

    const remainingActive = this.players.filter((p) => !p.hasPassed);
    if (remainingActive.length <= 1) {
      // Everyone else passed -> trick owner wins the trick and opens a fresh lead
      const trickOwnerId = this.lastPlay?.playerId ?? remainingActive[0]?.id ?? player.id;
      for (const p of this.players) {
        p.hasPassed = false;
        p.lastActionText = undefined;
      }
      this.lastPlay = null;
      this.previousPlay = null;
      this.isFreshLead = true;
      this.pendingDenBaoPlayerId = null;
      this.pendingDenBaoTargetId = null;

      let leadPlayer = this.getPlayer(trickOwnerId) ?? this.players[0];
      // If trickOwner somehow only has a single 2 left and cannot lead it
      if (!hasAnyValidPlay(leadPlayer.hand, null, this.rules)) {
        const nextSeat = this.getNextSeatPlayer(leadPlayer.id);
        this.bannerMessage = `${leadPlayer.name} chỉ còn lá 2 cuối — ${nextSeat.name} mở vòng mới!`;
        leadPlayer = nextSeat;
      } else {
        this.bannerMessage = `${leadPlayer.name} mở vòng mới!`;
      }

      this.currentTurnPlayerId = leadPlayer.id;
      this.turnDeadline = Date.now() + this.rules.turnDurationSec * 1000;
      return { ok: true };
    }

    const nextActive = this.getNextActivePlayer(player.id);
    this.currentTurnPlayerId = nextActive ? nextActive.id : player.id;
    this.turnDeadline = Date.now() + this.rules.turnDurationSec * 1000;
    return { ok: true };
  }

  public handleTurnTimeout(): ActionResult {
    if (this.status !== 'playing' || !this.currentTurnPlayerId) {
      return { ok: false };
    }
    const player = this.getPlayer(this.currentTurnPlayerId);
    if (!player) return { ok: false };

    if (!this.isFreshLead) {
      return this.passTurn(player.id);
    }

    const autoCards = pickAutoLeadCards(player.hand, this.rules);
    if (!autoCards) {
      return this.passTurn(player.id);
    }
    return this.playCards(player.id, autoCards.map((c) => c.id));
  }

  private getNextSeatPlayer(fromPlayerId: string): PlayerInternal {
    const idx = this.players.findIndex((p) => p.id === fromPlayerId);
    const nextIdx = (idx + 1) % this.players.length;
    return this.players[nextIdx];
  }

  private getNextActivePlayer(fromPlayerId: string): PlayerInternal | null {
    const idx = this.players.findIndex((p) => p.id === fromPlayerId);
    if (idx === -1) return null;
    for (let step = 1; step <= this.players.length; step++) {
      const candidate = this.players[(idx + step) % this.players.length];
      if (!candidate.hasPassed) {
        return candidate;
      }
    }
    return null;
  }

  private computeChopNetCardsMap(): Map<string, number> {
    const net = new Map<string, number>();
    for (const p of this.players) net.set(p.id, 0);
    for (const ev of this.chopEvents) {
      net.set(ev.fromPlayerId, (net.get(ev.fromPlayerId) ?? 0) - ev.penaltyCards);
      net.set(ev.toPlayerId, (net.get(ev.toPlayerId) ?? 0) + ev.penaltyCards);
    }
    return net;
  }

  private finishNormalRound(
    winner: PlayerInternal,
    denBaoCulprit?: PlayerInternal
  ): RoundResult {
    const chopMap = this.computeChopNetCardsMap();
    const stake = this.rules.baseStake;

    let totalCardPointsWon = 0;
    const rawLosses = new Map<
      string,
      { isCong: boolean; twos: number; quads: number; cardPoints: number }
    >();

    for (const p of this.players) {
      if (p.id === winner.id) continue;
      const isCong = !p.hasPlayedAnyCard;
      const thoi = countThoiPenalties(p.hand);
      const baseCards = isCong ? CONG_PENALTY_CARDS : p.hand.length;
      const totalCards = baseCards + thoi.penaltyCards;
      totalCardPointsWon += totalCards * stake;
      rawLosses.set(p.id, {
        isCong,
        twos: thoi.twosCount,
        quads: thoi.quadsCount,
        cardPoints: totalCards * stake,
      });
    }

    const breakdowns: PlayerRoundBreakdown[] = this.players.map((p) => {
      const chopDelta = (chopMap.get(p.id) ?? 0) * stake;
      if (p.id === winner.id) {
        const totalDelta = totalCardPointsWon + chopDelta;
        p.score += totalDelta;
        return {
          playerId: p.id,
          playerName: p.name,
          seatIndex: p.seatIndex,
          remainingCards: [],
          isWinner: true,
          isCong: false,
          thoiTwosCount: 0,
          thoiQuadsCount: 0,
          chopPenaltyDelta: chopDelta,
          cardPointsDelta: totalCardPointsWon,
          totalDelta,
          newTotalScore: p.score,
          note: denBaoCulprit ? 'Về nhất (Đền Báo)' : 'Về nhất',
        };
      }

      const info = rawLosses.get(p.id)!;
      let cardPointsDelta = -info.cardPoints;
      const notes: string[] = [];

      if (denBaoCulprit) {
        if (p.id === denBaoCulprit.id) {
          cardPointsDelta = -totalCardPointsWon;
          notes.push('Đền Báo toàn bàn');
        } else {
          cardPointsDelta = 0;
          notes.push('Được miễn (có người Đền Báo)');
        }
      } else {
        if (info.isCong) notes.push('Cóng');
        else notes.push(`Còn ${p.hand.length} lá`);
        if (info.twos > 0) notes.push(`Thối ${info.twos} lá 2`);
        if (info.quads > 0) notes.push(`Thối ${info.quads} Tứ quý`);
      }

      const totalDelta = cardPointsDelta + chopDelta;
      p.score += totalDelta;

      return {
        playerId: p.id,
        playerName: p.name,
        seatIndex: p.seatIndex,
        remainingCards: sortCards(p.hand),
        isWinner: false,
        isCong: info.isCong,
        thoiTwosCount: info.twos,
        thoiQuadsCount: info.quads,
        chopPenaltyDelta: chopDelta,
        cardPointsDelta,
        totalDelta,
        newTotalScore: p.score,
        note: notes.join(' • '),
      };
    });

    const reason: RoundWinReason = denBaoCulprit ? 'den_bao' : 'normal';
    const reasonLabel = denBaoCulprit
      ? `${winner.name} về nhất — ${denBaoCulprit.name} Đền Báo!`
      : `${winner.name} về nhất!`;

    this.addSystemChat(`🏁 Ván ${this.roundNumber}: ${reasonLabel}`);
    return this.finalizeRound(winner.id, winner.name, reason, reasonLabel, breakdowns);
  }

  private finishRoundWithFlatPenalty(
    winnerId: string,
    reason: RoundWinReason,
    reasonLabel: string,
    penaltyCardsPerOpponent: number
  ): RoundResult {
    const chopMap = this.computeChopNetCardsMap();
    const stake = this.rules.baseStake;
    const perOpponent = penaltyCardsPerOpponent * stake;
    const totalWon = perOpponent * (this.players.length - 1);

    const winner = this.getPlayer(winnerId)!;
    const breakdowns: PlayerRoundBreakdown[] = this.players.map((p) => {
      const chopDelta = (chopMap.get(p.id) ?? 0) * stake;
      if (p.id === winnerId) {
        const totalDelta = totalWon + chopDelta;
        p.score += totalDelta;
        return {
          playerId: p.id,
          playerName: p.name,
          seatIndex: p.seatIndex,
          remainingCards: sortCards(p.hand),
          isWinner: true,
          isCong: false,
          thoiTwosCount: 0,
          thoiQuadsCount: 0,
          chopPenaltyDelta: chopDelta,
          cardPointsDelta: totalWon,
          totalDelta,
          newTotalScore: p.score,
          note: reason === 'sam_success' ? 'Thắng Sâm' : 'Ăn trắng',
        };
      }

      const cardPointsDelta = -perOpponent;
      const totalDelta = cardPointsDelta + chopDelta;
      p.score += totalDelta;
      return {
        playerId: p.id,
        playerName: p.name,
        seatIndex: p.seatIndex,
        remainingCards: sortCards(p.hand),
        isWinner: false,
        isCong: false,
        thoiTwosCount: 0,
        thoiQuadsCount: 0,
        chopPenaltyDelta: chopDelta,
        cardPointsDelta,
        totalDelta,
        newTotalScore: p.score,
        note: reason === 'sam_success' ? 'Thua Sâm (-20 lá)' : 'Thua Ăn trắng (-20 lá)',
      };
    });

    return this.finalizeRound(winner.id, winner.name, reason, reasonLabel, breakdowns);
  }

  private finishSamFailed(
    blocker: PlayerInternal,
    samDeclarer: PlayerInternal,
    totalPenaltyCards: number
  ): RoundResult {
    const chopMap = this.computeChopNetCardsMap();
    const stake = this.rules.baseStake;
    const samPoints = totalPenaltyCards * stake;

    const breakdowns: PlayerRoundBreakdown[] = this.players.map((p) => {
      const chopDelta = (chopMap.get(p.id) ?? 0) * stake;
      let cardPointsDelta = 0;
      let note = 'Hòa';

      if (p.id === blocker.id) {
        cardPointsDelta = samPoints;
        note = `Chặt Sâm ${samDeclarer.name}`;
      } else if (p.id === samDeclarer.id) {
        cardPointsDelta = -samPoints;
        note = `Đền Sâm (-${totalPenaltyCards} lá)`;
      }

      const totalDelta = cardPointsDelta + chopDelta;
      p.score += totalDelta;
      return {
        playerId: p.id,
        playerName: p.name,
        seatIndex: p.seatIndex,
        remainingCards: sortCards(p.hand),
        isWinner: p.id === blocker.id,
        isCong: false,
        thoiTwosCount: 0,
        thoiQuadsCount: 0,
        chopPenaltyDelta: chopDelta,
        cardPointsDelta,
        totalDelta,
        newTotalScore: p.score,
        note,
      };
    });

    return this.finalizeRound(
      blocker.id,
      blocker.name,
      'sam_failed',
      `${blocker.name} bắt Sâm thành công ${samDeclarer.name}!`,
      breakdowns
    );
  }

  private finalizeRound(
    winnerId: string,
    winnerName: string,
    reason: RoundWinReason,
    reasonLabel: string,
    breakdowns: PlayerRoundBreakdown[]
  ): RoundResult {
    this.status = 'round_end';
    this.currentTurnPlayerId = null;
    this.turnDeadline = null;
    this.samDeadline = null;
    this.previousRoundWinnerId = winnerId;
    this.bannerMessage = reasonLabel;

    const result: RoundResult = {
      roundNumber: this.roundNumber,
      winnerId,
      winnerName,
      reason,
      reasonLabel,
      breakdowns,
      chopEvents: [...this.chopEvents],
      timestamp: Date.now(),
    };
    this.lastRoundResult = result;
    return result;
  }

  public addChatMessage(playerId: string, text: string): ChatMessage | null {
    const player = this.getPlayer(playerId);
    if (!player) return null;
    const clean = text.trim().slice(0, 240);
    if (!clean) return null;
    const msg: ChatMessage = {
      id: randomUUID(),
      senderId: player.id,
      senderName: player.name,
      text: clean,
      timestamp: Date.now(),
    };
    this.chatMessages.push(msg);
    if (this.chatMessages.length > 80) {
      this.chatMessages.shift();
    }
    return msg;
  }

  private addSystemChat(text: string): void {
    this.chatMessages.push({
      id: randomUUID(),
      senderId: 'system',
      senderName: 'Hệ thống',
      text,
      timestamp: Date.now(),
      isSystem: true,
    });
    if (this.chatMessages.length > 80) {
      this.chatMessages.shift();
    }
  }

  public getPlayer(playerId: string): PlayerInternal | undefined {
    return this.players.find((p) => p.id === playerId);
  }

  public getPlayerBySocketId(socketId: string): PlayerInternal | undefined {
    return this.players.find((p) => p.socketId === socketId);
  }

  /**
   * Produces a strictly sanitized game state for a specific player:
   * ONLY includes `myHand` for `forPlayerId`, never any other player's cards!
   */
  public getClientStateForPlayer(forPlayerId: string): ClientGameState {
    const me = this.getPlayer(forPlayerId);
    const playersPublic: PlayerPublic[] = this.players.map((p) => ({
      id: p.id,
      seatIndex: p.seatIndex,
      name: p.name,
      avatar: p.avatar,
      score: p.score,
      cardCount: p.hand.length,
      connected: p.connected,
      isHost: p.isHost,
      hasPassed: p.hasPassed,
      hasPlayedAnyCard: p.hasPlayedAnyCard,
      declaredSam: p.declaredSam,
      samResponse: p.samResponse,
      isBaoOne: this.status === 'playing' && p.hand.length === 1,
      lastActionText: p.lastActionText,
    }));

    return {
      roomCode: this.roomCode,
      status: this.status,
      rules: { ...this.rules },
      roundNumber: this.roundNumber,
      players: playersPublic,
      myPlayerId: forPlayerId,
      myHand: me ? sortCards(me.hand) : [],
      currentTurnPlayerId: this.currentTurnPlayerId,
      turnDeadline: this.turnDeadline,
      samDeadline: this.samDeadline,
      samDeclarerId: this.samDeclarerId,
      lastPlay: this.lastPlay,
      previousPlay: this.previousPlay,
      isFreshLead: this.isFreshLead,
      chopEvents: [...this.chopEvents],
      lastRoundResult: this.lastRoundResult,
      bannerMessage: this.bannerMessage,
      chatMessages: [...this.chatMessages],
    };
  }
}
