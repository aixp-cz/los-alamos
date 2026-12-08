// Výpočetní jádro ukázky: nechá engine přemýšlet nad výchozí pozicí.
// Funguje v prohlížeči (window.DEMO) i v Node (module.exports).
(function (global) {
  'use strict';
  const LA = global.LA || (typeof require !== 'undefined' ? require('./rules.js') : null);
  const E = global.LA_ENGINE || (typeof require !== 'undefined' ? require('./engine.js') : null);

  function run(depth) {
    const st = LA.initialState();
    const res = E.search(st, { depth: depth, time: 5000 });
    const last = res.stats[res.stats.length - 1] || null;
    const best = res.results[0] || null;
    return {
      depth: last ? last.depth : 0,
      nodes: res.nodes,
      ms: res.ms,
      cutoffs: res.cutoffs,
      best: best ? { from: best.move.from, to: best.move.to, name: LA.moveName(best.move), score: best.score } : null,
      roots: res.results.slice(0, 6).map((r) => ({ name: LA.moveName(r.move), score: r.score }))
    };
  }

  const DEMO = { run };
  global.DEMO = DEMO;
  if (typeof module !== 'undefined' && module.exports) module.exports = DEMO;
})(typeof window !== 'undefined' ? window : globalThis);
