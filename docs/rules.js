// Los Alamos chess rules - 6x6, no bishops, no double pawn step, no castling, no en passant.
// Works both in browser (window.LA) and Node (module.exports).
(function (global) {
  'use strict';

  const W = 6, H = 6;
  const P = 1, N = 2, R = 3, Q = 4, K = 5;
  const BLACK = 8;

  const rankOf = (sq) => (sq / 6) | 0;
  const fileOf = (sq) => sq % 6;
  const sqAt = (r, f) => r * 6 + f;
  const colorOf = (p) => (p >= BLACK ? 1 : 0); // 0 = white, 1 = black
  const typeOf = (p) => p & 7;

  const KNIGHT_D = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const KING_D = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const ROOK_D = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const DIAG_D = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

  function initialState() {
    const board = new Int8Array(36);
    const back = [R, N, Q, K, N, R];
    for (let f = 0; f < 6; f++) {
      board[sqAt(0, f)] = back[f];
      board[sqAt(1, f)] = P;
      board[sqAt(4, f)] = P + BLACK;
      board[sqAt(5, f)] = back[f] + BLACK;
    }
    return { board, turn: 0, halfmove: 0 };
  }

  function cloneState(st) {
    return { board: st.board.slice(), turn: st.turn, halfmove: st.halfmove };
  }

  function kingSquare(st, color) {
    const target = K + (color === 0 ? 0 : BLACK);
    for (let s = 0; s < 36; s++) if (st.board[s] === target) return s;
    return -1;
  }

  function isAttacked(b, sq, by) {
    const r = rankOf(sq), f = fileOf(sq);
    // pawns attack diagonally forward
    const pr = by === 0 ? r - 1 : r + 1;
    const pp = P + (by === 0 ? 0 : BLACK);
    if (pr >= 0 && pr < 6) {
      for (const df of [-1, 1]) {
        const ff = f + df;
        if (ff >= 0 && ff < 6 && b[sqAt(pr, ff)] === pp) return true;
      }
    }
    // knights
    const np = N + (by === 0 ? 0 : BLACK);
    for (const [dr, df] of KNIGHT_D) {
      const rr = r + dr, ff = f + df;
      if (rr >= 0 && rr < 6 && ff >= 0 && ff < 6 && b[sqAt(rr, ff)] === np) return true;
    }
    // king
    const kp = K + (by === 0 ? 0 : BLACK);
    for (const [dr, df] of KING_D) {
      const rr = r + dr, ff = f + df;
      if (rr >= 0 && rr < 6 && ff >= 0 && ff < 6 && b[sqAt(rr, ff)] === kp) return true;
    }
    // rook / queen rays
    for (const [dr, df] of ROOK_D) {
      let rr = r + dr, ff = f + df;
      while (rr >= 0 && rr < 6 && ff >= 0 && ff < 6) {
        const p = b[sqAt(rr, ff)];
        if (p) {
          if (colorOf(p) === by) { const t = typeOf(p); if (t === R || t === Q) return true; }
          break;
        }
        rr += dr; ff += df;
      }
    }
    // queen diagonals
    for (const [dr, df] of DIAG_D) {
      let rr = r + dr, ff = f + df;
      while (rr >= 0 && rr < 6 && ff >= 0 && ff < 6) {
        const p = b[sqAt(rr, ff)];
        if (p) {
          if (colorOf(p) === by && typeOf(p) === Q) return true;
          break;
        }
        rr += dr; ff += df;
      }
    }
    return false;
  }

  function inCheck(st, color) {
    const ksq = kingSquare(st, color);
    if (ksq < 0) return false;
    return isAttacked(st.board, ksq, color === 0 ? 1 : 0);
  }

  function pushMove(out, from, to, promo, board) {
    out.push({ from, to, promo: promo || 0, captured: board[to], piece: board[from] });
  }

  function genPseudo(st, side, out) {
    const b = st.board;
    for (let s = 0; s < 36; s++) {
      const p = b[s];
      if (!p || colorOf(p) !== side) continue;
      const t = typeOf(p), r = rankOf(s), f = fileOf(s);
      if (t === P) {
        const dr = side === 0 ? 1 : -1;
        const nr = r + dr;
        if (nr < 0 || nr > 5) continue;
        const last = side === 0 ? 5 : 0;
        const fwd = sqAt(nr, f);
        if (!b[fwd]) {
          if (nr === last) { for (const pr of [Q, R, N]) pushMove(out, s, fwd, pr, b); }
          else pushMove(out, s, fwd, 0, b);
        }
        for (const df of [-1, 1]) {
          const nf = f + df;
          if (nf < 0 || nf > 5) continue;
          const tsq = sqAt(nr, nf);
          if (b[tsq] && colorOf(b[tsq]) !== side) {
            if (nr === last) { for (const pr of [Q, R, N]) pushMove(out, s, tsq, pr, b); }
            else pushMove(out, s, tsq, 0, b);
          }
        }
      } else if (t === N) {
        for (const [dr, df] of KNIGHT_D) {
          const rr = r + dr, ff = f + df;
          if (rr < 0 || rr > 5 || ff < 0 || ff > 5) continue;
          const tsq = sqAt(rr, ff);
          if (!b[tsq] || colorOf(b[tsq]) !== side) pushMove(out, s, tsq, 0, b);
        }
      } else if (t === K) {
        for (const [dr, df] of KING_D) {
          const rr = r + dr, ff = f + df;
          if (rr < 0 || rr > 5 || ff < 0 || ff > 5) continue;
          const tsq = sqAt(rr, ff);
          if (!b[tsq] || colorOf(b[tsq]) !== side) pushMove(out, s, tsq, 0, b);
        }
      } else if (t === R || t === Q) {
        const dirs = t === R ? ROOK_D : ROOK_D.concat(DIAG_D);
        for (const [dr, df] of dirs) {
          let rr = r + dr, ff = f + df;
          while (rr >= 0 && rr < 6 && ff >= 0 && ff < 6) {
            const tsq = sqAt(rr, ff);
            if (!b[tsq]) pushMove(out, s, tsq, 0, b);
            else { if (colorOf(b[tsq]) !== side) pushMove(out, s, tsq, 0, b); break; }
            rr += dr; ff += df;
          }
        }
      }
    }
  }

  function make(st, m) {
    const undo = { captured: st.board[m.to], halfmove: st.halfmove, turn: st.turn };
    const mover = st.turn;
    st.board[m.to] = m.promo ? m.promo + (mover === 0 ? 0 : BLACK) : st.board[m.from];
    st.board[m.from] = 0;
    const t = typeOf(m.piece);
    st.halfmove = (t === P || m.captured) ? 0 : st.halfmove + 1;
    st.turn = mover ^ 1;
    return undo;
  }

  function unmake(st, m, undo) {
    st.board[m.from] = m.piece;
    st.board[m.to] = undo.captured;
    st.halfmove = undo.halfmove;
    st.turn = undo.turn;
  }

  function legalMoves(st) {
    const pseudo = [];
    genPseudo(st, st.turn, pseudo);
    const legal = [];
    const me = st.turn;
    for (const m of pseudo) {
      const undo = make(st, m);
      if (!inCheck(st, me)) legal.push(m);
      unmake(st, m, undo);
    }
    return legal;
  }

  function insufficientMaterial(st) {
    const b = st.board;
    let knights = 0;
    for (let s = 0; s < 36; s++) {
      const p = b[s]; if (!p) continue;
      const t = typeOf(p);
      if (t === P || t === R || t === Q) return false;
      if (t === N) knights++;
    }
    return knights <= 2;
  }

  function status(st) {
    const moves = legalMoves(st);
    if (!moves.length) {
      if (inCheck(st, st.turn)) return { over: true, result: st.turn === 0 ? 'black' : 'white', reason: 'mat' };
      return { over: true, result: 'draw', reason: 'pat' };
    }
    if (st.halfmove >= 100) return { over: true, result: 'draw', reason: '50 tahů' };
    if (insufficientMaterial(st)) return { over: true, result: 'draw', reason: 'nedostatek materiálu' };
    return { over: false, inCheck: inCheck(st, st.turn), moves };
  }

  function perft(st, depth) {
    if (depth === 0) return 1;
    const moves = legalMoves(st);
    if (depth === 1) return moves.length;
    let n = 0;
    for (const m of moves) {
      const u = make(st, m);
      n += perft(st, depth - 1);
      unmake(st, m, u);
    }
    return n;
  }

  function squareName(sq) { return 'abcdef'[fileOf(sq)] + (rankOf(sq) + 1); }

  function moveName(m) {
    const letters = { 1: '', 2: 'N', 3: 'R', 4: 'Q', 5: 'K' };
    const t = typeOf(m.piece);
    let s = (letters[t] ? letters[t] + ' ' : '') + squareName(m.from) + (m.captured ? '×' : '–') + squareName(m.to);
    if (m.promo) s += '=' + ({ 2: 'N', 3: 'R', 4: 'Q' })[m.promo];
    return s;
  }

  const LA = {
    W, H, P, N, R, Q, K, BLACK,
    initialState, cloneState, legalMoves, make, unmake,
    inCheck, isAttacked, status, perft, squareName, moveName,
    insufficientMaterial, kingSquare, colorOf, typeOf, rankOf, fileOf, sqAt
  };

  global.LA = LA;
  if (typeof module !== 'undefined' && module.exports) module.exports = LA;
})(typeof window !== 'undefined' ? window : globalThis);
