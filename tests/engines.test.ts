import assert from 'node:assert/strict';
import {
  calculateMultiplayerEloDeltas,
  getRankTitle,
} from '../src/shared/elo.js';
import {
  advanceRpsNextRound,
  createInitialRpsState,
  resolveRpsRound,
  submitRpsChoice,
} from '../src/shared/games/rps.js';
import {
  applyCaroMove,
  chooseCaroBotMove,
  createInitialCaroState,
} from '../src/shared/games/caro.js';
import {
  applyOaqMove,
  chooseOaqBotMove,
  createInitialOaqState,
} from '../src/shared/games/oanquan.js';
import {
  applyChessMove,
  chooseChessBotMove,
  createInitialChessState,
} from '../src/shared/games/chessEngine.js';
import {
  buildMaskedWord,
  evaluateGuess,
  normalizeVietnamese,
} from '../src/shared/games/draw.js';
import { SmartMatchmaker } from '../server/matchmaker.js';

function runTests() {
  // 1. RPS Tests (1v1 & 3-player circular scoring)
  {
    let rps = createInitialRpsState(['p1', 'p2'], 3, 1000);
    const s1 = submitRpsChoice(rps, 'p1', 'rock');
    assert.equal(s1.allLocked, false);
    const s2 = submitRpsChoice(s1.state, 'p2', 'scissors');
    assert.equal(s2.allLocked, true);
    const res1 = resolveRpsRound(s2.state, ['p1', 'p2']);
    assert.equal(res1.state.scores.p1, 1);
    assert.equal(res1.state.scores.p2, 0);
    assert.equal(res1.matchWinners, null);

    // Round 2 -> p1 wins BO3 (2-0)
    rps = advanceRpsNextRound(res1.state, ['p1', 'p2'], 2000);
    rps = submitRpsChoice(rps, 'p1', 'paper').state;
    rps = submitRpsChoice(rps, 'p2', 'rock').state;
    const res2 = resolveRpsRound(rps, ['p1', 'p2']);
    assert.deepEqual(res2.matchWinners, ['p1']);

    // 3-player circular draw when all 3 distinct choices appear
    let rps3 = createInitialRpsState(['a', 'b', 'c'], 3, 1000);
    rps3 = submitRpsChoice(rps3, 'a', 'rock').state;
    rps3 = submitRpsChoice(rps3, 'b', 'paper').state;
    rps3 = submitRpsChoice(rps3, 'c', 'scissors').state;
    const draw3 = resolveRpsRound(rps3, ['a', 'b', 'c']);
    assert.equal(draw3.state.history[0].isDraw, true);
    assert.equal(draw3.state.scores.a, 0);

    // 3-player 2-choice win (2 rocks beat 1 scissors)
    rps3 = advanceRpsNextRound(draw3.state, ['a', 'b', 'c'], 2000);
    rps3 = submitRpsChoice(rps3, 'a', 'rock').state;
    rps3 = submitRpsChoice(rps3, 'b', 'rock').state;
    rps3 = submitRpsChoice(rps3, 'c', 'scissors').state;
    const win3 = resolveRpsRound(rps3, ['a', 'b', 'c']);
    assert.equal(win3.state.scores.a, 1);
    assert.equal(win3.state.scores.b, 1);
    assert.equal(win3.state.scores.c, 0);
  }

  // 2. Caro Tests (15x15, 19x19 3P, Block-Both-Ends, and Bot AI)
  {
    let caro = createInitialCaroState(['p1', 'p2'], true, 1000);
    assert.equal(caro.size, 15);
    // Reject out-of-turn move
    const badTurn = applyCaroMove(caro, ['p1', 'p2'], 'p2', 7, 7);
    assert.ok(badTurn.error);

    // Test block-both-ends rule: O at (7,1) and (7,7), X fills (7,2..7,6)
    caro = applyCaroMove(caro, ['p1', 'p2'], 'p1', 7, 2).state;
    caro = applyCaroMove(caro, ['p1', 'p2'], 'p2', 7, 1).state;
    caro = applyCaroMove(caro, ['p1', 'p2'], 'p1', 7, 3).state;
    caro = applyCaroMove(caro, ['p1', 'p2'], 'p2', 7, 7).state;
    caro = applyCaroMove(caro, ['p1', 'p2'], 'p1', 7, 4).state;
    caro = applyCaroMove(caro, ['p1', 'p2'], 'p2', 0, 0).state;
    caro = applyCaroMove(caro, ['p1', 'p2'], 'p1', 7, 5).state;
    caro = applyCaroMove(caro, ['p1', 'p2'], 'p2', 0, 1).state;
    // Completing blocked-5 at (7,6) should NOT win when blockBothEnds=true
    caro = applyCaroMove(caro, ['p1', 'p2'], 'p1', 7, 6).state;
    assert.equal(caro.winnerId, null);

    // 3-player 19x19 board check
    const caro3 = createInitialCaroState(['a', 'b', 'c'], false, 1000);
    assert.equal(caro3.size, 19);
    assert.equal(caro3.symbols.c, 'T');

    // Bot AI blocks immediate threat
    let botCaro = createInitialCaroState(['human', 'bot'], false, 1000);
    for (let c = 4; c <= 7; c++) {
      botCaro = applyCaroMove(botCaro, ['human', 'bot'], 'human', 7, c).state;
      if (c < 7) {
        botCaro = applyCaroMove(botCaro, ['human', 'bot'], 'bot', 0, c).state;
      }
    }
    const blockMove = chooseCaroBotMove(botCaro, 'bot', 'hard');
    assert.ok(
      (blockMove.r === 7 && blockMove.c === 3) || (blockMove.r === 7 && blockMove.c === 8),
      `Expected Bot to block open-4, got (${blockMove.r}, ${blockMove.c})`
    );
  }

  // 3. O An Quan Tests (2P 12-pit & 3P 18-pit + sowing/capture/bot)
  {
    const oaq2 = createInitialOaqState(2, 10, 1000);
    assert.equal(oaq2.pitCount, 12);
    assert.equal(oaq2.pits[0].quanCount, 1);
    assert.equal(oaq2.pits[1].stones, 5);

    const m1 = applyOaqMove(oaq2, 0, 1, 'cw', 2000);
    assert.equal(m1.error, undefined);
    assert.ok(m1.state.lastSteps.length > 5);
    assert.equal(m1.state.currentTurnIndex, 1);

    const oaq3 = createInitialOaqState(3, 10, 1000);
    assert.equal(oaq3.pitCount, 18);
    assert.equal(oaq3.pits.filter((p) => p.isQuan).length, 3);
    const botPick = chooseOaqBotMove(oaq3, 0, 'hard');
    assert.ok(botPick.pitIndex >= 1 && botPick.pitIndex <= 5);
  }

  // 4. Chess Tests (FIDE Scholar's Mate, Illegal Moves, Bot AI, Trio Rotation)
  {
    let ch = createInitialChessState(['w', 'b'], 180000, 1000);
    // Scholar's mate sequence
    ch = applyChessMove(ch, 'w', 'e2', 'e4', undefined, 2000).state;
    ch = applyChessMove(ch, 'b', 'e7', 'e5', undefined, 3000).state;
    ch = applyChessMove(ch, 'w', 'f1', 'c4', undefined, 4000).state;
    ch = applyChessMove(ch, 'b', 'b8', 'c6', undefined, 5000).state;
    ch = applyChessMove(ch, 'w', 'd1', 'h5', undefined, 6000).state;
    ch = applyChessMove(ch, 'b', 'g8', 'f6', undefined, 7000).state;
    const mateRes = applyChessMove(ch, 'w', 'h5', 'f7', undefined, 8000);
    assert.equal(mateRes.boutEnded, true);
    assert.equal(mateRes.state.isCheckmate, true);
    assert.equal(mateRes.state.winnerId, 'w');

    // Trio rotation keeps winner as King and rotates challenger into Black
    let trioCh = createInitialChessState(['p1', 'p2', 'p3'], 180000, 1000);
    assert.equal(trioCh.isTrioRotation, true);
    trioCh = applyChessMove(trioCh, 'p1', 'e2', 'e4', undefined, 2000).state;
    trioCh = applyChessMove(trioCh, 'p2', 'e7', 'e5', undefined, 3000).state;
    trioCh = applyChessMove(trioCh, 'p1', 'f1', 'c4', undefined, 4000).state;
    trioCh = applyChessMove(trioCh, 'p2', 'b8', 'c6', undefined, 5000).state;
    trioCh = applyChessMove(trioCh, 'p1', 'd1', 'h5', undefined, 6000).state;
    trioCh = applyChessMove(trioCh, 'p2', 'g8', 'f6', undefined, 7000).state;
    const trioBout1 = applyChessMove(trioCh, 'p1', 'h5', 'f7', undefined, 8000);
    assert.equal(trioBout1.boutEnded, true);
    assert.equal(trioBout1.state.kingWins.p1, 1);
    assert.equal(trioBout1.state.whiteId, 'p1');
    assert.equal(trioBout1.state.blackId, 'p3');
    assert.equal(trioBout1.state.challengerId, 'p2');

    // Bot finds legal move
    const botChessMove = chooseChessBotMove(createInitialChessState(['w', 'b']).fen, 'medium');
    assert.ok(botChessMove !== null);
  }

  // 5. Draw & Guess Vietnamese Matching Tests
  {
    assert.equal(normalizeVietnamese('Chiếc Thuyền'), 'chiec thuyen');
    assert.equal(evaluateGuess('chiec thuyen', 'Chiếc thuyền'), 'exact');
    assert.equal(evaluateGuess('chiec thuyem', 'Chiếc thuyền'), 'close');
    assert.equal(evaluateGuess('xe dap', 'Chiếc thuyền'), 'miss');
    assert.equal(buildMaskedWord('Con cá', [0]), 'C _ _    _ _');
  }

  // 6. ELO & Smart Matchmaker Tests
  {
    const deltas = calculateMultiplayerEloDeltas(
      [
        { id: 'p1', elo: 1200, gamesPlayed: 5, rank: 1 },
        { id: 'p2', elo: 1200, gamesPlayed: 5, rank: 2 },
      ],
      'ranked'
    );
    assert.equal(deltas.p1, 20);
    assert.equal(deltas.p2, -20);
    assert.equal(getRankTitle(1750), 'Đại kiện tướng');

    const mm = new SmartMatchmaker();
    mm.enqueue({
      guestId: 'g1',
      elo: 1200,
      pingMs: 30,
      config: { gameType: 'caro', playerCount: 2, mode: 'ranked', botDifficulty: 'medium' },
      joinedAt: 1000,
    });
    mm.enqueue({
      guestId: 'g2',
      elo: 1450, // 250 gap -> shouldn't match at t=1000, SHOULD match after 10s (spread=280)
      pingMs: 40,
      config: { gameType: 'caro', playerCount: 2, mode: 'ranked', botDifficulty: 'medium' },
      joinedAt: 1000,
    });
    assert.equal(mm.findMatches(2000).length, 0);
    assert.equal(mm.findMatches(12000).length, 1);
  }

  console.log('ALL GAME ENGINE & MATCHMAKER TESTS PASSED!');
}

runTests();
