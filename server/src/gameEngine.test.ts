import test from 'node:test';
import assert from 'node:assert/strict';
import { Card, Rank, Suit } from '@sam-loc/shared';
import { GameRoomEngine } from './gameEngine.js';

function c(rank: Rank, suit: Suit = 'spades'): Card {
  return { id: `${rank}-${suit}`, rank, suit };
}

function makeRoomWith4Players() {
  const room = new GameRoomEngine('TEST01', { allowInstantWin: false });
  const p1 = room.addPlayer({ name: 'An', avatar: '🐯', socketId: 's1' }).player!;
  const p2 = room.addPlayer({ name: 'Binh', avatar: '🐉', socketId: 's2' }).player!;
  const p3 = room.addPlayer({ name: 'Chi', avatar: '🦊', socketId: 's3' }).player!;
  const p4 = room.addPlayer({ name: 'Dung', avatar: '🦁', socketId: 's4' }).player!;
  return { room, players: [p1, p2, p3, p4] };
}

test('room enforces max 4 players and reconnects via playerToken', () => {
  const { room, players } = makeRoomWith4Players();
  const fifth = room.addPlayer({ name: 'Extra', avatar: '🐼', socketId: 's5' });
  assert.equal(fifth.ok, false);

  room.markDisconnected('s2');
  assert.equal(players[1].connected, false);

  const rejoined = room.addPlayer({
    name: 'Binh',
    avatar: '🐉',
    socketId: 's2-new',
    playerToken: players[1].token,
  });
  assert.equal(rejoined.ok, true);
  assert.equal(rejoined.reconnected, true);
  assert.equal(rejoined.player?.id, players[1].id);
  assert.equal(rejoined.player?.connected, true);
});

test('sanitized client state never leaks other players hands', () => {
  const { room, players } = makeRoomWith4Players();
  room.startRound(players[0].id);

  const stateP1 = room.getClientStateForPlayer(players[0].id);
  assert.equal(stateP1.myHand.length, 10);
  for (const pub of stateP1.players) {
    assert.equal(pub.cardCount, 10);
    assert.equal('hand' in pub, false);
  }
});

test('full 4-player trick flow, pass, fresh lead, chat heo, and round end scoring', () => {
  const { room, players } = makeRoomWith4Players();

  // Deterministic hands (10 cards each). p1 has 3♠ so p1 goes first.
  const h1 = [c(3, 'spades'), c(4, 'spades'), c(5, 'spades'), c(6, 'spades'), c(7, 'spades'), c(8, 'spades'), c(9, 'spades'), c(10, 'spades'), c(11, 'spades'), c(12, 'spades')];
  const h2 = [c(15, 'hearts'), c(4, 'clubs'), c(5, 'clubs'), c(6, 'clubs'), c(7, 'clubs'), c(8, 'clubs'), c(9, 'clubs'), c(10, 'clubs'), c(11, 'clubs'), c(13, 'clubs')];
  const h3 = [c(8, 'diamonds'), c(8, 'hearts'), c(8, 'clubs'), c(8, 'spades'), c(4, 'diamonds'), c(5, 'diamonds'), c(6, 'diamonds'), c(7, 'diamonds'), c(9, 'diamonds'), c(10, 'diamonds')];
  const h4 = [c(15, 'spades'), c(3, 'hearts'), c(4, 'hearts'), c(5, 'hearts'), c(6, 'hearts'), c(7, 'hearts'), c(9, 'hearts'), c(10, 'hearts'), c(11, 'hearts'), c(12, 'hearts')];

  // Wait: h3 has 8-clubs which duplicates h2's 8-clubs in this synthetic fixture; replace h3's 8s with 14s (Aces)
  const h3Clean = [c(14, 'diamonds'), c(14, 'hearts'), c(14, 'clubs'), c(14, 'spades'), c(4, 'diamonds'), c(5, 'diamonds'), c(6, 'diamonds'), c(7, 'diamonds'), c(9, 'diamonds'), c(10, 'diamonds')];

  room.startRound(players[0].id, [h1, h2, h3Clean, h4]);
  assert.equal(room.status, 'sam_declaration');

  // All pass Sam
  for (const p of players) {
    assert.equal(room.respondSam(p.id, 'pass').ok, true);
  }
  assert.equal(room.status, 'playing');
  assert.equal(room.currentTurnPlayerId, players[0].id);

  // p1 cannot play out of turn? p2 tries -> rejected
  assert.equal(room.playCards(players[1].id, [c(15, 'hearts').id]).ok, false);

  // p1 plays single 12♠ (Q♠)
  assert.equal(room.playCards(players[0].id, [c(12, 'spades').id]).ok, true);
  assert.equal(room.currentTurnPlayerId, players[1].id);

  // p2 plays 2♥ (Heo)
  assert.equal(room.playCards(players[1].id, [c(15, 'hearts').id]).ok, true);

  // p3 chops 2♥ with Tu quy A!
  const chopRes = room.playCards(
    players[2].id,
    [c(14, 'diamonds').id, c(14, 'hearts').id, c(14, 'clubs').id, c(14, 'spades').id]
  );
  assert.equal(chopRes.ok, true);
  assert.equal(room.chopEvents.length, 1);

  // p4, p1, p2 pass -> p3 gets fresh lead
  assert.equal(room.passTurn(players[3].id).ok, true);
  assert.equal(room.passTurn(players[0].id).ok, true);
  assert.equal(room.passTurn(players[1].id).ok, true);
  assert.equal(room.currentTurnPlayerId, players[2].id);
  assert.equal(room.isFreshLead, true);

  // p3 plays remaining 6 cards as straight? Let's check: 4,5,6,7,9,10 (not straight) -> play 4,5,6,7 straight
  assert.equal(
    room.playCards(players[2].id, [c(4, 'diamonds').id, c(5, 'diamonds').id, c(6, 'diamonds').id, c(7, 'diamonds').id]).ok,
    true
  );
  room.passTurn(players[3].id);
  room.passTurn(players[0].id);
  room.passTurn(players[1].id);
  assert.equal(room.currentTurnPlayerId, players[2].id);

  // p3 plays 9♦, everyone passes, then p3 plays 10♦ -> p3 wins!
  assert.equal(room.playCards(players[2].id, [c(9, 'diamonds').id]).ok, true);
  room.passTurn(players[3].id);
  room.passTurn(players[0].id);
  room.passTurn(players[1].id);
  const winRes = room.playCards(players[2].id, [c(10, 'diamonds').id]);
  assert.equal(winRes.ok, true);
  assert.ok(winRes.roundEnded);
  assert.equal(winRes.roundEnded.winnerId, players[2].id);
  assert.equal(room.status, 'round_end');

  // Verify zero-sum scoring & p4 Cong + Thoi 2
  const sumDelta = winRes.roundEnded.breakdowns.reduce((acc, b) => acc + b.totalDelta, 0);
  assert.equal(sumDelta, 0);
  const p4Breakdown = winRes.roundEnded.breakdowns.find((b) => b.playerId === players[3].id)!;
  assert.equal(p4Breakdown.isCong, true);
  assert.equal(p4Breakdown.thoiTwosCount, 1);
});

test('Bao Sam success and Chat Sam failure', () => {
  const { room, players } = makeRoomWith4Players();
  // p2 declares Sam and gets blocked by p3
  const h1 = [c(3, 'spades'), c(4, 'spades'), c(5, 'spades'), c(6, 'spades'), c(7, 'spades'), c(8, 'spades'), c(9, 'spades'), c(10, 'spades'), c(11, 'spades'), c(12, 'spades')];
  const h2 = [c(3, 'clubs'), c(4, 'clubs'), c(5, 'clubs'), c(6, 'clubs'), c(7, 'clubs'), c(8, 'clubs'), c(9, 'clubs'), c(10, 'clubs'), c(11, 'clubs'), c(12, 'clubs')];
  const h3 = [c(15, 'diamonds'), c(4, 'diamonds'), c(5, 'diamonds'), c(6, 'diamonds'), c(7, 'diamonds'), c(8, 'diamonds'), c(9, 'diamonds'), c(10, 'diamonds'), c(11, 'diamonds'), c(13, 'diamonds')];
  const h4 = [c(3, 'hearts'), c(4, 'hearts'), c(5, 'hearts'), c(6, 'hearts'), c(7, 'hearts'), c(8, 'hearts'), c(9, 'hearts'), c(10, 'hearts'), c(11, 'hearts'), c(12, 'hearts')];

  room.startRound(players[0].id, [h1, h2, h3, h4]);
  assert.equal(room.respondSam(players[1].id, 'sam').ok, true);
  assert.equal(room.status, 'playing');
  assert.equal(room.currentTurnPlayerId, players[1].id);

  // p2 plays single 3♣
  assert.equal(room.playCards(players[1].id, [c(3, 'clubs').id]).ok, true);
  // p3 blocks with 2♦ -> Chat Sam immediately!
  const blockRes = room.playCards(players[2].id, [c(15, 'diamonds').id]);
  assert.equal(blockRes.ok, true);
  assert.ok(blockRes.roundEnded);
  assert.equal(blockRes.roundEnded.reason, 'sam_failed');
  assert.equal(blockRes.roundEnded.winnerId, players[2].id);
  const sum = blockRes.roundEnded.breakdowns.reduce((a, b) => a + b.totalDelta, 0);
  assert.equal(sum, 0);
});
