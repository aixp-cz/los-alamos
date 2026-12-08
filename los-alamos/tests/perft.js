// Perft + invariant tests for the Los Alamos rules.
// Usage: node tests/perft.js
const LA = require('../rules.js');

const EXPECTED = { 1: 10, 2: 100, 3: 1212, 4: 14332 };

let ok = true;
for (const d of [1, 2, 3, 4]) {
  const n = LA.perft(LA.initialState(), d);
  const pass = n === EXPECTED[d];
  ok = ok && pass;
  console.log(`perft ${d}: ${n} (očekáváno ${EXPECTED[d]}) ${pass ? 'OK' : 'CHYBA'}`);
}

// náhodné partie: legalita, terminace, proměny
let games = 0;
const results = {};
for (let g = 0; g < 200; g++) {
  const st = LA.initialState();
  let plies = 0;
  while (true) {
    const stt = LA.status(st);
    if (stt.over) { results[stt.reason] = (results[stt.reason] || 0) + 1; break; }
    const moves = stt.moves;
    const m = moves[Math.floor(Math.random() * moves.length)];
    const mover = st.turn;
    LA.make(st, m);
    if (LA.inCheck(st, mover)) throw new Error('nelegální tah: hráč na tahu zůstal v šachu');
    for (let s = 0; s < 36; s++) {
      const p = st.board[s];
      if (p && LA.typeOf(p) === LA.P && (LA.rankOf(s) === 0 || LA.rankOf(s) === 5)) {
        throw new Error('neproměněný pěšec na poslední řadě');
      }
    }
    if (++plies > 500) throw new Error('partie neskončila');
  }
  games++;
}
console.log(`náhodné partie: ${games} OK, výsledky:`, results);
process.exit(ok ? 0 : 1);
