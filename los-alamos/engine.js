// Los Alamos engine: negamax + alpha-beta, quiescence, iterative deepening.
// Exposes window.LA_ENGINE (browser) and module.exports (Node).
(function (global) {
  'use strict';

  const LA = global.LA || (typeof require !== 'undefined' ? require('./rules.js') : null);

  const VAL = { 1: 100, 2: 320, 3: 500, 4: 900, 5: 0 };
  const MATE = 100000;
  const INF = 1e9;

  // Piece-square tables, rank 0 = white home rank. For black the rank is mirrored.
  const PST = {
    1: [ // pawn
      0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0,
      5, 5, 5, 5, 5, 5,
      10, 10, 10, 10, 10, 10,
      20, 20, 20, 20, 20, 20,
      40, 40, 40, 40, 40, 40
    ],
    2: [ // knight
      -10, -5, -5, -5, -5, -10,
      -5, 0, 10, 10, 0, -5,
      -5, 10, 15, 15, 10, -5,
      -5, 10, 15, 15, 10, -5,
      -5, 0, 10, 10, 0, -5,
      -10, -5, -5, -5, -5, -10
    ],
    3: [ // rook
      5, 5, 5, 5, 5, 5,
      5, 10, 10, 10, 10, 5,
      5, 5, 5, 5, 5, 5,
      5, 5, 5, 5, 5, 5,
      5, 10, 10, 10, 10, 5,
      5, 5, 5, 5, 5, 5
    ],
    4: [ // queen
      0, 0, 0, 0, 0, 0,
      0, 0, 5, 5, 0, 0,
      0, 5, 10, 10, 5, 0,
      0, 5, 10, 10, 5, 0,
      0, 0, 5, 5, 0, 0,
      0, 0, 0, 0, 0, 0
    ],
    5: [ // king
      0, 15, 25, 25, 15, 0,
      5, 10, 15, 15, 10, 5,
      0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0
    ]
  };

  const mirror = (sq) => (5 - LA.rankOf(sq)) * 6 + LA.fileOf(sq);

  // Score from the perspective of the side to move.
  function evaluate(st) {
    let score = 0;
    for (let s = 0; s < 36; s++) {
      const p = st.board[s];
      if (!p) continue;
      const t = LA.typeOf(p), c = LA.colorOf(p);
      const v = VAL[t] + PST[t][c === 0 ? s : mirror(s)];
      score += c === 0 ? v : -v;
    }
    return st.turn === 0 ? score : -score;
  }

  const TIMEOUT = { timeout: true };
  const now = () => Date.now();

  function orderMoves(moves) {
    for (const m of moves) {
      m._ord = m.captured ? 1000 + VAL[LA.typeOf(m.captured)] * 10 - VAL[LA.typeOf(m.piece)] : 0;
      if (m.promo) m._ord += 800 + VAL[m.promo];
    }
    moves.sort((a, b) => b._ord - a._ord);
    return moves;
  }

  function checkTime(ctx) {
    if ((ctx.nodes & 2047) === 0 && now() - ctx.t0 > ctx.limit) throw TIMEOUT;
  }

  function qsearch(st, alpha, beta, ply, ctx) {
    ctx.nodes++;
    checkTime(ctx);
    const inCheck = LA.inCheck(st, st.turn);
    let moves;
    if (inCheck) {
      moves = LA.legalMoves(st);
      if (!moves.length) return -MATE + ply;
    } else {
      const stand = evaluate(st);
      if (stand >= beta) return beta;
      if (stand > alpha) alpha = stand;
      moves = LA.legalMoves(st).filter((m) => m.captured || m.promo);
    }
    orderMoves(moves);
    for (const m of moves) {
      const u = LA.make(st, m);
      const sc = -qsearch(st, -beta, -alpha, ply + 1, ctx);
      LA.unmake(st, m, u);
      if (sc >= beta) return beta;
      if (sc > alpha) alpha = sc;
    }
    return alpha;
  }

  function negamax(st, depth, alpha, beta, ply, ctx) {
    ctx.nodes++;
    checkTime(ctx);
    if (depth <= 0) return { score: qsearch(st, alpha, beta, ply, ctx), pv: [] };
    const moves = LA.legalMoves(st);
    if (!moves.length) {
      return { score: LA.inCheck(st, st.turn) ? -MATE + ply : 0, pv: [] };
    }
    orderMoves(moves);
    let best = -INF, bestPv = [];
    for (const m of moves) {
      const u = LA.make(st, m);
      const r = negamax(st, depth - 1, -beta, -alpha, ply + 1, ctx);
      LA.unmake(st, m, u);
      const sc = -r.score;
      if (sc > best) {
        best = sc;
        bestPv = [m].concat(r.pv);
      }
      if (sc > alpha) alpha = sc;
      if (alpha >= beta) { ctx.cutoffs++; break; }
    }
    return { score: best, pv: bestPv };
  }

  function rootSearch(st, depth, ctx, prev) {
    const moves = LA.legalMoves(st);
    if (prev) {
      const prevScore = new Map();
      for (const r of prev) prevScore.set(r.move.from + '-' + r.move.to + '-' + r.move.promo, r.score);
      moves.sort((a, b) => (prevScore.get(b.from + '-' + b.to + '-' + b.promo) ?? -INF) -
                          (prevScore.get(a.from + '-' + a.to + '-' + a.promo) ?? -INF));
    }
    let alpha = -INF;
    const out = [];
    for (const m of moves) {
      const alphaBefore = alpha;
      const u = LA.make(st, m);
      const r = negamax(st, depth - 1, -INF, -alpha, 1, ctx);
      LA.unmake(st, m, u);
      const score = -r.score;
      out.push({ move: m, score, pv: [m].concat(r.pv), upperBound: score <= alphaBefore });
      if (score > alpha) alpha = score;
    }
    out.sort((a, b) => b.score - a.score);
    return out;
  }

  function search(st0, level) {
    const st = LA.cloneState(st0);
    const ctx = { nodes: 0, cutoffs: 0, t0: now(), limit: level.time || 500 };
    const stats = [];
    let results = null;
    for (let d = 1; d <= (level.depth || 6); d++) {
      const n0 = ctx.nodes, c0 = ctx.cutoffs;
      try {
        results = rootSearch(st, d, ctx, results);
      } catch (e) {
        if (e === TIMEOUT) break;
        throw e;
      }
      stats.push({
        depth: d,
        nodes: ctx.nodes - n0,
        cutoffs: ctx.cutoffs - c0,
        ms: now() - ctx.t0,
        best: results[0].move,
        score: results[0].score,
        pv: results[0].pv
      });
      if (Math.abs(results[0].score) > MATE - 1000) break;
      if (now() - ctx.t0 > ctx.limit) break;
    }
    return { results: results || [], stats, nodes: ctx.nodes, cutoffs: ctx.cutoffs, ms: now() - ctx.t0 };
  }

  function chooseMove(res, level) {
    if (!res.results.length) return null;
    const best = res.results[0];
    if (level.blunder && Math.random() < level.blunder) {
      return res.results[Math.floor(Math.random() * res.results.length)];
    }
    if (level.noise) {
      const cand = res.results.filter((r) => r.score >= best.score - level.noise);
      if (cand.length) return cand[Math.floor(Math.random() * cand.length)];
    }
    return best;
  }

  const LEVELS = {
    easy: { key: 'easy', name: 'Učeň', depth: 2, time: 200, noise: 180, blunder: 0.25 },
    medium: { key: 'medium', name: 'Klubový hráč', depth: 4, time: 400, noise: 30, blunder: 0 },
    hard: { key: 'hard', name: 'Mistr', depth: 6, time: 800, noise: 0, blunder: 0 },
    maniac: { key: 'maniac', name: 'MANIAC', depth: 12, time: 2000, noise: 0, blunder: 0 }
  };

  const LA_ENGINE = { search, chooseMove, evaluate, LEVELS, MATE };
  global.LA_ENGINE = LA_ENGINE;
  if (typeof module !== 'undefined' && module.exports) module.exports = LA_ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
