export type Suit = 'spades' | 'clubs' | 'diamonds' | 'hearts';

// 3..10, 11=J, 12=Q, 13=K, 14=A, 15=2
export type Rank = 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15;

export interface Card {
  id: string;
  rank: Rank;
  suit: Suit;
}

export type ComboType =
  | 'single'
  | 'pair'
  | 'triple'
  | 'straight'
  | 'quad'
  | 'three_pairs';

export interface EvaluatedCombo {
  type: ComboType;
  cards: Card[];
  highValue: number; // Rank comparison value (for straight A-2-3 => 3, 2-3-4 => 4, ..., Q-K-A => 14)
  label: string;
}

export interface RoomRules {
  baseStake: number; // Points per card (e.g. 1, 2, 5, 10)
  turnDurationSec: number; // Countdown per turn (e.g. 20)
  samDeclarationDurationSec: number; // Countdown for Bao Sam phase (e.g. 12)
  allowThreeConsecutivePairs: boolean; // 3 doi thong beats 2 & smaller 3 doi thong
  allowLowAceTwoStraight: boolean; // A-2-3 and 2-3-4 valid straights
  allowInstantWin: boolean; // An trang on deal
  forbidEndingWithTwo: boolean; // Cam ve bang 2 (Thoi 2)
  enforceDenBao: boolean; // Den Bao when next player has 1 card left
  minPlayersToStart: number; // Default 4 (can be set to 2 for testing)
}

export const DEFAULT_ROOM_RULES: RoomRules = {
  baseStake: 1,
  turnDurationSec: 20,
  samDeclarationDurationSec: 12,
  allowThreeConsecutivePairs: false,
  allowLowAceTwoStraight: true,
  allowInstantWin: true,
  forbidEndingWithTwo: true,
  enforceDenBao: true,
  minPlayersToStart: 4,
};

export type RoomStatus = 'waiting' | 'sam_declaration' | 'playing' | 'round_end';

export interface PlayerPublic {
  id: string;
  seatIndex: number; // 0..3
  name: string;
  avatar: string;
  score: number;
  cardCount: number;
  connected: boolean;
  isHost: boolean;
  hasPassed: boolean;
  hasPlayedAnyCard: boolean; // Used to detect Cong (0 cards played)
  declaredSam: boolean;
  samResponse: 'pending' | 'pass' | 'sam';
  isBaoOne: boolean; // True when cardCount === 1
  lastActionText?: string;
}

export interface TablePlay {
  playerId: string;
  playerName: string;
  combo: EvaluatedCombo;
  isChop: boolean;
  chopDescription?: string;
}

export interface ChopEvent {
  fromPlayerId: string;
  fromPlayerName: string;
  toPlayerId: string;
  toPlayerName: string;
  description: string;
  penaltyCards: number;
}

export type InstantWinType =
  | 'quad_twos'
  | 'dragon_straight'
  | 'same_color'
  | 'three_triples'
  | 'five_pairs';

export type RoundWinReason =
  | 'normal'
  | 'sam_success'
  | 'sam_failed'
  | 'instant_win'
  | 'den_bao';

export interface PlayerRoundBreakdown {
  playerId: string;
  playerName: string;
  seatIndex: number;
  remainingCards: Card[];
  isWinner: boolean;
  isCong: boolean;
  thoiTwosCount: number;
  thoiQuadsCount: number;
  chopPenaltyDelta: number; // + received, - paid
  cardPointsDelta: number;
  totalDelta: number;
  newTotalScore: number;
  note: string;
}

export interface RoundResult {
  roundNumber: number;
  winnerId: string;
  winnerName: string;
  reason: RoundWinReason;
  reasonLabel: string;
  breakdowns: PlayerRoundBreakdown[];
  chopEvents: ChopEvent[];
  timestamp: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export interface ClientGameState {
  roomCode: string;
  status: RoomStatus;
  rules: RoomRules;
  roundNumber: number;
  players: PlayerPublic[];
  myPlayerId: string;
  myHand: Card[];
  currentTurnPlayerId: string | null;
  turnDeadline: number | null; // epoch ms
  samDeadline: number | null; // epoch ms
  samDeclarerId: string | null;
  lastPlay: TablePlay | null;
  previousPlay: TablePlay | null;
  isFreshLead: boolean;
  chopEvents: ChopEvent[];
  lastRoundResult: RoundResult | null;
  bannerMessage: string | null;
  chatMessages: ChatMessage[];
}

export interface RoomJoinPayload {
  roomCode: string;
  playerName: string;
  avatar: string;
  playerToken?: string;
}

export interface CreateRoomPayload {
  playerName: string;
  avatar: string;
  rules?: Partial<RoomRules>;
}
