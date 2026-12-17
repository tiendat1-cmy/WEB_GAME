import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Card,
  DEFAULT_ROOM_RULES,
  Rank,
  RoomRules,
  Suit,
  canBeat,
  canPlaySelection,
  countThoiPenalties,
  createDeck,
  detectInstantWin,
  didViolateDenBao,
  evaluateCombo,
  findLowestCardHolderIndex,
  hasAnyValidPlay,
  isChopPlay,
  pickAutoLeadCards,
  shuffleDeck,
} from './index.js';

function c(rank: Rank, suit: Suit = 'spades'): Card {
  return { id: `${rank}-${suit}`, rank, suit };
}

test('deck creation has 52 unique cards and dealing 4x10 leaves 12 cards', () => {
  const deck = shuffleDeck(createDeck());
  assert.equal(deck.length, 52);
  const ids = new Set(deck.map((x) => x.id));
  assert.equal(ids.size, 52);

  const hands = [0, 1, 2, 3].map((i) => deck.slice(i * 10, (i + 1) * 10));
  for (const h of hands) assert.equal(h.length, 10);
});

test('suit-independence in Sam Loc: equal rank cannot beat, higher rank beats regardless of suit', () => {
  const rules = DEFAULT_ROOM_RULES;
  const twoSpades = evaluateCombo([c(15, 'spades')], rules)!;
  const twoHearts = evaluateCombo([c(15, 'hearts')], rules)!;
  const aceHearts = evaluateCombo([c(14, 'hearts')], rules)!;
  const fourSpades = evaluateCombo([c(4, 'spades')], rules)!;
  const threeHearts = evaluateCombo([c(3, 'hearts')], rules)!;

  assert.equal(canBeat(twoHearts, twoSpades, rules), false);
  assert.equal(canBeat(twoSpades, aceHearts, rules), true);
  assert.equal(canBeat(fourSpades, threeHearts, rules), true);
});

test('straights: A-2-3 and 2-3-4 are valid, K-A-2 is strictly invalid', () => {
  const rules = DEFAULT_ROOM_RULES;
  const sA23 = evaluateCombo([c(14, 'spades'), c(15, 'clubs'), c(3, 'hearts')], rules);
  const s234 = evaluateCombo([c(15, 'spades'), c(3, 'clubs'), c(4, 'hearts')], rules);
  const s345 = evaluateCombo([c(3, 'spades'), c(4, 'clubs'), c(5, 'hearts')], rules);
  const sQKA = evaluateCombo([c(12, 'spades'), c(13, 'clubs'), c(14, 'hearts')], rules);
  const sKA2 = evaluateCombo([c(13, 'spades'), c(14, 'clubs'), c(15, 'hearts')], rules);

  assert.ok(sA23 && sA23.type === 'straight' && sA23.highValue === 3);
  assert.ok(s234 && s234.type === 'straight' && s234.highValue === 4);
  assert.ok(s345 && s345.type === 'straight' && s345.highValue === 5);
  assert.ok(sQKA && sQKA.type === 'straight' && sQKA.highValue === 14);
  assert.equal(sKA2, null);

  assert.equal(canBeat(s234, sA23, rules), true);
  assert.equal(canBeat(s345, s234, rules), true);
  assert.equal(canBeat(sA23, s234, rules), false);

  // When allowLowAceTwoStraight is disabled, A-2-3 is invalid
  const strictRules: RoomRules = { ...DEFAULT_ROOM_RULES, allowLowAceTwoStraight: false };
  assert.equal(evaluateCombo([c(14), c(15), c(3)], strictRules), null);
});

test('chat heo: Tu quy beats single 2 and smaller Tu quy', () => {
  const rules = DEFAULT_ROOM_RULES;
  const singleTwo = evaluateCombo([c(15, 'hearts')], rules)!;
  const pairTwos = evaluateCombo([c(15, 'hearts'), c(15, 'spades')], rules)!;
  const quad5 = evaluateCombo(
    [c(5, 'spades'), c(5, 'clubs'), c(5, 'diamonds'), c(5, 'hearts')],
    rules
  )!;
  const quad9 = evaluateCombo(
    [c(9, 'spades'), c(9, 'clubs'), c(9, 'diamonds'), c(9, 'hearts')],
    rules
  )!;

  assert.equal(canBeat(quad5, singleTwo, rules), true);
  assert.equal(isChopPlay(quad5, singleTwo), true);
  assert.equal(canBeat(quad5, pairTwos, rules), false); // 1 Tu quy cannot chop pair of 2s
  assert.equal(canBeat(quad9, quad5, rules), true);
  assert.equal(canBeat(quad5, quad9, rules), false);
});

test('3 doi thong only valid and beats 2 when allowThreeConsecutivePairs is true', () => {
  const threePairsCards = [
    c(6, 'spades'),
    c(6, 'hearts'),
    c(7, 'spades'),
    c(7, 'clubs'),
    c(8, 'diamonds'),
    c(8, 'hearts'),
  ];
  const offRules: RoomRules = { ...DEFAULT_ROOM_RULES, allowThreeConsecutivePairs: false };
  const onRules: RoomRules = { ...DEFAULT_ROOM_RULES, allowThreeConsecutivePairs: true };

  assert.equal(evaluateCombo(threePairsCards, offRules), null);

  const threePairs = evaluateCombo(threePairsCards, onRules);
  assert.ok(threePairs && threePairs.type === 'three_pairs' && threePairs.highValue === 8);

  const singleTwo = evaluateCombo([c(15, 'hearts')], onRules)!;
  const quad4 = evaluateCombo(
    [c(4, 'spades'), c(4, 'clubs'), c(4, 'diamonds'), c(4, 'hearts')],
    onRules
  )!;

  assert.equal(canBeat(threePairs, singleTwo, onRules), true);
  assert.equal(canBeat(quad4, threePairs, onRules), true);
  assert.equal(canBeat(threePairs, quad4, onRules), false);
});

test('forbid ending with 2 (Thoi 2 rule)', () => {
  const rules = DEFAULT_ROOM_RULES;
  const hand = [c(15, 'spades')];
  const res = canPlaySelection(hand, hand, null, rules);
  assert.equal(res.valid, false);

  // Pair of 2s as last 2 cards also forbidden
  const pairHand = [c(15, 'spades'), c(15, 'hearts')];
  assert.equal(canPlaySelection(pairHand, pairHand, null, rules).valid, false);
  // Playing one 2 while keeping the other 2 is allowed
  assert.equal(canPlaySelection([c(15, 'spades')], pairHand, null, rules).valid, true);

  // Straight A-2-3 as last cards IS allowed (it is a straight, not ending with Heo)
  const straightHand = [c(14, 'spades'), c(15, 'clubs'), c(3, 'hearts')];
  assert.equal(canPlaySelection(straightHand, straightHand, null, rules).valid, true);

  // Pick auto-lead skips 2 when non-2 exists, returns null if only one 2 left
  assert.deepEqual(pickAutoLeadCards([c(15, 'spades')], rules), null);
  assert.deepEqual(pickAutoLeadCards([c(4, 'hearts'), c(15, 'spades')], rules), [c(4, 'hearts')]);
});

test('hasAnyValidPlay detects when player can beat or must pass', () => {
  const rules = DEFAULT_ROOM_RULES;
  const hand = [c(3, 'spades'), c(4, 'clubs'), c(9, 'diamonds'), c(9, 'hearts')];
  const targetPair10 = evaluateCombo([c(10, 'spades'), c(10, 'clubs')], rules)!;
  const targetPair8 = evaluateCombo([c(8, 'spades'), c(8, 'clubs')], rules)!;

  assert.equal(hasAnyValidPlay(hand, targetPair10, rules), false);
  assert.equal(hasAnyValidPlay(hand, targetPair8, rules), true);
});

test('instant win (An trang) detection and thoi penalties', () => {
  const quadTwosHand = [
    c(15, 'spades'),
    c(15, 'clubs'),
    c(15, 'diamonds'),
    c(15, 'hearts'),
    c(3),
    c(4),
    c(5),
    c(6),
    c(7),
    c(8),
  ];
  assert.equal(detectInstantWin(quadTwosHand)?.type, 'quad_twos');

  const dragonHand = [
    c(3, 'spades'),
    c(4, 'clubs'),
    c(5, 'diamonds'),
    c(6, 'hearts'),
    c(7, 'spades'),
    c(8, 'clubs'),
    c(9, 'diamonds'),
    c(10, 'hearts'),
    c(11, 'spades'),
    c(12, 'clubs'),
  ];
  assert.equal(detectInstantWin(dragonHand)?.type, 'dragon_straight');

  const fivePairsHand = [
    c(3, 'spades'),
    c(3, 'hearts'),
    c(5, 'spades'),
    c(5, 'hearts'),
    c(7, 'spades'),
    c(7, 'hearts'),
    c(9, 'spades'),
    c(9, 'hearts'),
    c(11, 'spades'),
    c(11, 'hearts'),
  ];
  assert.equal(detectInstantWin(fivePairsHand)?.type, 'five_pairs');

  const thoi = countThoiPenalties([
    c(15, 'spades'),
    c(15, 'hearts'),
    c(7, 'spades'),
    c(7, 'clubs'),
    c(7, 'diamonds'),
    c(7, 'hearts'),
  ]);
  assert.equal(thoi.twosCount, 2);
  assert.equal(thoi.quadsCount, 1);
  assert.equal(thoi.penaltyCards, 20);
});

test('Den Bao detection and lowest card holder index', () => {
  const rules = DEFAULT_ROOM_RULES;
  const handBefore = [c(5, 'spades'), c(14, 'hearts')];
  const playedLow = evaluateCombo([c(5, 'spades')], rules)!;
  const playedHigh = evaluateCombo([c(14, 'hearts')], rules)!;

  assert.equal(didViolateDenBao(playedLow, handBefore, 1, true), true);
  assert.equal(didViolateDenBao(playedHigh, handBefore, 1, true), false);
  assert.equal(didViolateDenBao(playedLow, handBefore, 2, true), false);

  const idx = findLowestCardHolderIndex([
    [c(4, 'spades'), c(10, 'hearts')],
    [c(3, 'hearts'), c(9, 'clubs')],
    [c(3, 'spades'), c(12, 'diamonds')],
    [c(5, 'clubs'), c(15, 'hearts')],
  ]);
  assert.equal(idx, 2);
});
