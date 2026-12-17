import {
  Card,
  ComboType,
  EvaluatedCombo,
  InstantWinType,
  Rank,
  RoomRules,
  Suit,
} from './types.js';

export const SUITS: Suit[] = ['spades', 'clubs', 'diamonds', 'hearts'];
export const RANKS: Rank[] = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

const SUIT_ORDER: Record<Suit, number> = {
  spades: 0,
  clubs: 1,
  diamonds: 2,
  hearts: 3,
};

export function rankToLabel(rank: Rank): string {
  switch (rank) {
    case 11:
      return 'J';
    case 12:
      return 'Q';
    case 13:
      return 'K';
    case 14:
      return 'A';
    case 15:
      return '2';
    default:
      return String(rank);
  }
}

export function suitToSymbol(suit: Suit): string {
  switch (suit) {
    case 'spades':
      return '♠';
    case 'clubs':
      return '♣';
    case 'diamonds':
      return '♦';
    case 'hearts':
      return '♥';
  }
}

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const rank of RANKS) {
    for (const suit of SUITS) {
      deck.push({
        id: `${rank}-${suit}`,
        rank,
        suit,
      });
    }
  }
  return deck;
}

export function shuffleDeck(cards: Card[], rng: () => number = Math.random): Card[] {
  const arr = [...cards];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function sortCards(cards: Card[]): Card[] {
  return [...cards].sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    return SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
  });
}

/**
 * Finds the index (within `hands`) of the player holding the lowest card
 * (used only to break ties for who opens the very first round in a room).
 */
export function findLowestCardHolderIndex(hands: Card[][]): number {
  let bestPlayerIdx = 0;
  let bestCard: Card | null = null;

  for (let p = 0; p < hands.length; p++) {
    for (const card of hands[p]) {
      if (
        !bestCard ||
        card.rank < bestCard.rank ||
        (card.rank === bestCard.rank && SUIT_ORDER[card.suit] < SUIT_ORDER[bestCard.suit])
      ) {
        bestCard = card;
        bestPlayerIdx = p;
      }
    }
  }
  return bestPlayerIdx;
}

function getStraightInfo(
  cards: Card[],
  allowLowAceTwoStraight: boolean
): { ordered: Card[]; highValue: number } | null {
  if (cards.length < 3 || cards.length > 12) return null;

  // Check duplicate ranks
  const seen = new Set<Rank>();
  for (const c of cards) {
    if (seen.has(c.rank)) return null;
    seen.add(c.rank);
  }

  const hasTwo = seen.has(15);

  if (!hasTwo) {
    // Standard straight from 3..14 (A)
    const sorted = sortCards(cards);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].rank !== sorted[i - 1].rank + 1) {
        return null;
      }
    }
    return {
      ordered: sorted,
      highValue: sorted[sorted.length - 1].rank,
    };
  }

  // Contains 2: only valid if allowLowAceTwoStraight and forms A-2-3... or 2-3-4...
  // K-A-2 is strictly forbidden in Sam Loc.
  if (!allowLowAceTwoStraight) return null;

  const toLowStraightValue = (rank: Rank): number => {
    if (rank === 14) return 1; // A
    if (rank === 15) return 2; // 2
    return rank; // 3..13
  };

  const mapped = [...cards].sort((a, b) => {
    const va = toLowStraightValue(a.rank);
    const vb = toLowStraightValue(b.rank);
    if (va !== vb) return va - vb;
    return SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
  });

  for (let i = 1; i < mapped.length; i++) {
    const prev = toLowStraightValue(mapped[i - 1].rank);
    const curr = toLowStraightValue(mapped[i].rank);
    if (curr !== prev + 1) {
      return null;
    }
  }

  const highValue = toLowStraightValue(mapped[mapped.length - 1].rank);
  return {
    ordered: mapped,
    highValue,
  };
}

function getThreeConsecutivePairsHighValue(cards: Card[]): number | null {
  if (cards.length !== 6) return null;
  const counts = new Map<Rank, number>();
  for (const c of cards) {
    if (c.rank === 15) return null; // 2 cannot be part of 3 consecutive pairs
    counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
  }
  if (counts.size !== 3) return null;
  for (const count of counts.values()) {
    if (count !== 2) return null;
  }
  const ranks = Array.from(counts.keys()).sort((a, b) => a - b);
  if (ranks[1] === ranks[0] + 1 && ranks[2] === ranks[1] + 1) {
    return ranks[2];
  }
  return null;
}

export function evaluateCombo(
  cards: Card[],
  rules: Pick<RoomRules, 'allowThreeConsecutivePairs' | 'allowLowAceTwoStraight'>
): EvaluatedCombo | null {
  if (cards.length === 0) return null;

  // Ensure unique card ids
  const idSet = new Set(cards.map((c) => c.id));
  if (idSet.size !== cards.length) return null;

  const sorted = sortCards(cards);

  if (sorted.length === 1) {
    return {
      type: 'single',
      cards: sorted,
      highValue: sorted[0].rank,
      label: `Lá ${rankToLabel(sorted[0].rank)}`,
    };
  }

  if (sorted.length === 2 && sorted[0].rank === sorted[1].rank) {
    return {
      type: 'pair',
      cards: sorted,
      highValue: sorted[0].rank,
      label: `Đôi ${rankToLabel(sorted[0].rank)}`,
    };
  }

  if (
    sorted.length === 3 &&
    sorted[0].rank === sorted[1].rank &&
    sorted[1].rank === sorted[2].rank
  ) {
    return {
      type: 'triple',
      cards: sorted,
      highValue: sorted[0].rank,
      label: `Sám cô ${rankToLabel(sorted[0].rank)}`,
    };
  }

  if (
    sorted.length === 4 &&
    sorted[0].rank === sorted[1].rank &&
    sorted[1].rank === sorted[2].rank &&
    sorted[2].rank === sorted[3].rank
  ) {
    return {
      type: 'quad',
      cards: sorted,
      highValue: sorted[0].rank,
      label: `Tứ quý ${rankToLabel(sorted[0].rank)}`,
    };
  }

  if (rules.allowThreeConsecutivePairs && sorted.length === 6) {
    const threePairsHigh = getThreeConsecutivePairsHighValue(sorted);
    if (threePairsHigh !== null) {
      return {
        type: 'three_pairs',
        cards: sorted,
        highValue: threePairsHigh,
        label: `3 đôi thông (tới ${rankToLabel(threePairsHigh as Rank)})`,
      };
    }
  }

  const straightInfo = getStraightInfo(sorted, rules.allowLowAceTwoStraight);
  if (straightInfo) {
    return {
      type: 'straight',
      cards: straightInfo.ordered,
      highValue: straightInfo.highValue,
      label: `Sảnh ${sorted.length} lá`,
    };
  }

  return null;
}

export function isChopPlay(combo: EvaluatedCombo, target: EvaluatedCombo | null): boolean {
  if (!target) return false;
  if (target.type === 'single' && target.highValue === 15) {
    return combo.type === 'quad' || combo.type === 'three_pairs';
  }
  if (target.type === 'three_pairs') {
    return combo.type === 'quad';
  }
  if (target.type === 'quad') {
    return combo.type === 'quad' && combo.highValue > target.highValue;
  }
  return false;
}

export function canBeat(
  candidate: EvaluatedCombo,
  target: EvaluatedCombo | null,
  rules: Pick<RoomRules, 'allowThreeConsecutivePairs'>
): boolean {
  if (!target) return true;

  // Chặt Heo (single 2): Tứ quý or (if enabled) 3 đôi thông
  if (target.type === 'single' && target.highValue === 15) {
    if (candidate.type === 'quad') return true;
    if (rules.allowThreeConsecutivePairs && candidate.type === 'three_pairs') return true;
    return false;
  }

  // Chặt 3 đôi thông: Tứ quý or higher 3 đôi thông
  if (target.type === 'three_pairs') {
    if (candidate.type === 'quad') return true;
    if (candidate.type === 'three_pairs') {
      return candidate.highValue > target.highValue;
    }
    return false;
  }

  // Chặt Tứ quý: higher Tứ quý
  if (target.type === 'quad') {
    return candidate.type === 'quad' && candidate.highValue > target.highValue;
  }

  // Normal plays (single, pair, triple, straight):
  // Suits do NOT break ties in Sam Loc; rank must be strictly higher.
  if (candidate.type !== target.type) return false;

  if (candidate.type === 'straight') {
    if (candidate.cards.length !== target.cards.length) return false;
  }

  return candidate.highValue > target.highValue;
}

export function isComboEndingWithTwo(combo: EvaluatedCombo): boolean {
  // Playing single 2, pair of 2s, triple 2s, or quad 2s as your final play counts as "ve bang 2".
  // Straights like A-2-3 or 2-3-4 are straights, not a Heo finish.
  return combo.type !== 'straight' && combo.highValue === 15;
}

export function canPlaySelection(
  selectedCards: Card[],
  hand: Card[],
  targetCombo: EvaluatedCombo | null,
  rules: RoomRules
): { valid: boolean; combo?: EvaluatedCombo; error?: string } {
  if (selectedCards.length === 0) {
    return { valid: false, error: 'Chưa chọn lá bài nào.' };
  }

  // Verify every selected card actually belongs to hand
  const handIds = new Set(hand.map((c) => c.id));
  for (const card of selectedCards) {
    if (!handIds.has(card.id)) {
      return { valid: false, error: 'Lá bài không thuộc bộ bài trên tay.' };
    }
  }

  const combo = evaluateCombo(selectedCards, rules);
  if (!combo) {
    return { valid: false, error: 'Tổ hợp bài không hợp lệ theo luật Sâm Lốc.' };
  }

  const emptiesHand = selectedCards.length === hand.length;
  if (emptiesHand && rules.forbidEndingWithTwo && isComboEndingWithTwo(combo)) {
    return {
      valid: false,
      error: 'Không được về nhất bằng lá 2 (Thối 2).',
    };
  }

  if (!canBeat(combo, targetCombo, rules)) {
    return { valid: false, error: 'Bộ bài đã chọn không chặn được bài trên bàn.' };
  }

  return { valid: true, combo };
}

/**
 * Checks whether a hand has ANY legal play against `targetCombo` (or on fresh lead).
 */
export function hasAnyValidPlay(
  hand: Card[],
  targetCombo: EvaluatedCombo | null,
  rules: RoomRules
): boolean {
  if (hand.length === 0) return false;

  if (!targetCombo) {
    // On fresh lead, player can play any single card unless ONLY 2s remain and forbidEndingWithTwo is true.
    if (!rules.forbidEndingWithTwo) return true;
    const hasNonTwo = hand.some((c) => c.rank !== 15);
    if (hasNonTwo) return true;
    // Only 2s left: can play a single 2 only if hand.length >= 2 (leaves at least one 2)
    return hand.length >= 2;
  }

  const byRank = new Map<Rank, Card[]>();
  for (const c of sortCards(hand)) {
    const list = byRank.get(c.rank) ?? [];
    list.push(c);
    byRank.set(c.rank, list);
  }

  const tryCombo = (cards: Card[]): boolean => {
    return canPlaySelection(cards, hand, targetCombo, rules).valid;
  };

  // Check quads (can beat single, single 2, 3 pairs, smaller quad)
  for (const [, cards] of byRank) {
    if (cards.length === 4 && tryCombo(cards)) {
      return true;
    }
  }

  // Check 3 consecutive pairs
  if (rules.allowThreeConsecutivePairs) {
    const pairRanks = Array.from(byRank.entries())
      .filter(([r, list]) => r !== 15 && list.length >= 2)
      .map(([r]) => r)
      .sort((a, b) => a - b);

    for (let i = 0; i <= pairRanks.length - 3; i++) {
      if (pairRanks[i + 1] === pairRanks[i] + 1 && pairRanks[i + 2] === pairRanks[i + 1] + 1) {
        const cards = [
          ...byRank.get(pairRanks[i])!.slice(0, 2),
          ...byRank.get(pairRanks[i + 1])!.slice(0, 2),
          ...byRank.get(pairRanks[i + 2])!.slice(0, 2),
        ];
        if (tryCombo(cards)) return true;
      }
    }
  }

  if (targetCombo.type === 'single') {
    for (const c of hand) {
      if (tryCombo([c])) return true;
    }
  } else if (targetCombo.type === 'pair') {
    for (const [, cards] of byRank) {
      if (cards.length >= 2 && tryCombo(cards.slice(0, 2))) return true;
    }
  } else if (targetCombo.type === 'triple') {
    for (const [, cards] of byRank) {
      if (cards.length >= 3 && tryCombo(cards.slice(0, 3))) return true;
    }
  } else if (targetCombo.type === 'straight') {
    const len = targetCombo.cards.length;
    // Try standard straights 3..14
    for (let start = 3; start <= 14 - len + 1; start++) {
      const seq: Card[] = [];
      let ok = true;
      for (let r = start; r < start + len; r++) {
        const list = byRank.get(r as Rank);
        if (!list || list.length === 0) {
          ok = false;
          break;
        }
        seq.push(list[0]);
      }
      if (ok && tryCombo(seq)) return true;
    }
    // Try low straights starting at A(1) or 2(2)
    if (rules.allowLowAceTwoStraight) {
      const lowOrder: Rank[] = [14, 15, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
      for (let startIdx = 0; startIdx <= 1; startIdx++) {
        if (startIdx + len <= lowOrder.length) {
          const seq: Card[] = [];
          let ok = true;
          for (let k = 0; k < len; k++) {
            const list = byRank.get(lowOrder[startIdx + k]);
            if (!list || list.length === 0) {
              ok = false;
              break;
            }
            seq.push(list[0]);
          }
          if (ok && tryCombo(seq)) return true;
        }
      }
    }
  }

  return false;
}

/**
 * Picks the lowest safe single card for auto-play on timeout when opening a fresh lead.
 */
export function pickAutoLeadCards(hand: Card[], rules: RoomRules): Card[] | null {
  const sorted = sortCards(hand);
  if (sorted.length === 0) return null;

  for (const card of sorted) {
    if (canPlaySelection([card], hand, null, rules).valid) {
      return [card];
    }
  }
  return null;
}

/**
 * Checks if a player violated Den Bao (when next active player has 1 card left,
 * and this player led a single card smaller than their highest single card in hand).
 */
export function didViolateDenBao(
  playedCombo: EvaluatedCombo,
  handBeforePlay: Card[],
  nextPlayerCardCount: number,
  isFreshLead: boolean
): boolean {
  if (!isFreshLead) return false;
  if (nextPlayerCardCount !== 1) return false;
  if (playedCombo.type !== 'single') return false;

  const maxRankInHand = Math.max(...handBeforePlay.map((c) => c.rank));
  return playedCombo.highValue < maxRankInHand;
}

export interface InstantWinMatch {
  type: InstantWinType;
  priority: number;
  label: string;
}

export function detectInstantWin(hand: Card[]): InstantWinMatch | null {
  if (hand.length !== 10) return null;

  const byRank = new Map<Rank, Card[]>();
  for (const c of hand) {
    const list = byRank.get(c.rank) ?? [];
    list.push(c);
    byRank.set(c.rank, list);
  }

  // 1. Tứ quý 2
  if ((byRank.get(15)?.length ?? 0) === 4) {
    return { type: 'quad_twos', priority: 5, label: 'Ăn trắng: Tứ quý 2' };
  }

  // 2. Sảnh rồng (10 consecutive cards)
  if (getStraightInfo(hand, true) !== null) {
    return { type: 'dragon_straight', priority: 4, label: 'Ăn trắng: Sảnh rồng 10 lá' };
  }

  // 3. Đồng hoa (10 cards same color: all red or all black)
  const allRed = hand.every((c) => c.suit === 'hearts' || c.suit === 'diamonds');
  const allBlack = hand.every((c) => c.suit === 'spades' || c.suit === 'clubs');
  if (allRed || allBlack) {
    return { type: 'same_color', priority: 3, label: 'Ăn trắng: Đồng hoa 10 lá' };
  }

  // 4. 3 Sám cô (3 distinct ranks with >= 3 cards)
  let tripleCount = 0;
  for (const list of byRank.values()) {
    if (list.length >= 3) tripleCount++;
  }
  if (tripleCount >= 3) {
    return { type: 'three_triples', priority: 2, label: 'Ăn trắng: 3 Sám cô' };
  }

  // 5. 5 Đôi (5 pairs; 4 of a kind counts as 2 pairs)
  let pairCount = 0;
  for (const list of byRank.values()) {
    pairCount += Math.floor(list.length / 2);
  }
  if (pairCount >= 5) {
    return { type: 'five_pairs', priority: 1, label: 'Ăn trắng: 5 Đôi' };
  }

  return null;
}

export function countThoiPenalties(hand: Card[]): {
  twosCount: number;
  quadsCount: number;
  penaltyCards: number;
} {
  const byRank = new Map<Rank, number>();
  for (const c of hand) {
    byRank.set(c.rank, (byRank.get(c.rank) ?? 0) + 1);
  }

  const twosCount = byRank.get(15) ?? 0;
  let quadsCount = 0;
  for (const [rank, count] of byRank.entries()) {
    if (rank !== 15 && count === 4) {
      quadsCount++;
    }
  }

  // Standard Sam Loc: 5 cards per Thoi 2, 10 cards per Thoi Tu quy
  const penaltyCards = twosCount * 5 + quadsCount * 10;
  return { twosCount, quadsCount, penaltyCards };
}

export const INSTANT_WIN_PENALTY_CARDS = 20;
export const SAM_PENALTY_CARDS = 20;
export const CONG_PENALTY_CARDS = 15;
export const CHOP_TWO_PENALTY_CARDS = 10;
export const CHOP_THREE_PAIRS_PENALTY_CARDS = 10;
export const CHOP_QUAD_PENALTY_CARDS = 15;

export function getComboHintForSelection(
  selectedCards: Card[],
  hand: Card[],
  targetCombo: EvaluatedCombo | null,
  rules: RoomRules
): { canPlay: boolean; comboLabel?: string; reason?: string } {
  if (selectedCards.length === 0) {
    return { canPlay: false };
  }
  const result = canPlaySelection(selectedCards, hand, targetCombo, rules);
  if (result.valid && result.combo) {
    const chop = isChopPlay(result.combo, targetCombo);
    return {
      canPlay: true,
      comboLabel: chop ? `Chặt (${result.combo.label})` : result.combo.label,
    };
  }
  return {
    canPlay: false,
    reason: result.error,
  };
}

export function createComboSignature(type: ComboType, highValue: number): string {
  return `${type}:${highValue}`;
}
