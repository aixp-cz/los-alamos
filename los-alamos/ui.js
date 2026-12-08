// UI: hratelné Los Alamos šachy + vizualizace uvažování enginu.
(function () {
  'use strict';

  const LA = window.LA, E = window.LA_ENGINE;
  const boardEl = document.getElementById('board');
  const arrowsEl = document.getElementById('arrows');
  const statusEl = document.getElementById('status');
  const summaryEl = document.getElementById('think-summary');
  const depthEl = document.getElementById('depth-table');
  const barsEl = document.getElementById('root-bars');
  const sparkEl = document.getElementById('spark');
  const levelEl = document.getElementById('level');
  const promoEl = document.getElementById('promo');
  const promoBtns = document.getElementById('promo-buttons');

  const NS = 'http://www.w3.org/2000/svg';
  const GLYPH = {
    0: { 1: '♙', 2: '♘', 3: '♖', 4: '♕', 5: '♔' },
    1: { 1: '♟', 2: '♞', 3: '♜', 4: '♛', 5: '♚' }
  };
  const PIECE_NAMES = { 4: '♕ dáma', 3: '♖ věž', 2: '♘ kůň' };

  let game, lastPv = null, levelKey = 'medium';

  // ---------- stav hry ----------

  function newGame() {
    game = { st: LA.initialState(), history: [], selected: -1, targets: [], busy: false, over: false };
    lastPv = null;
    render();
    clearThink();
  }

  function checkOver() {
    const stt = LA.status(game.st);
    if (stt.over) { game.over = true; renderStatus(stt); return true; }
    return false;
  }

  // ---------- kreslení desky ----------

  function render() {
    boardEl.innerHTML = '';
    for (let r = 5; r >= 0; r--) {
      for (let f = 0; f < 6; f++) {
        const sq = LA.sqAt(r, f);
        const cell = document.createElement('div');
        cell.className = 'sq ' + ((r + f) % 2 === 0 ? 'dark' : 'light');
        cell.dataset.sq = sq;
        if (game.selected === sq) cell.classList.add('sel');
        if (game.targets.includes(sq)) cell.classList.add('target');
        if (r === 0) cell.dataset.file = 'abcdef'[f];
        const p = game.st.board[sq];
        if (p) {
          const span = document.createElement('span');
          span.className = 'piece ' + (LA.colorOf(p) === 0 ? 'w' : 'b');
          span.textContent = GLYPH[LA.colorOf(p)][LA.typeOf(p)];
          cell.appendChild(span);
        }
        cell.addEventListener('click', () => onCell(sq));
        boardEl.appendChild(cell);
      }
    }
    renderStatus();
    if (lastPv) drawArrows(lastPv);
  }

  function cellCenter(sq) {
    const cell = boardEl.querySelector('[data-sq="' + sq + '"]');
    if (!cell) return null;
    const b = boardEl.getBoundingClientRect();
    const c = cell.getBoundingClientRect();
    return { x: c.left - b.left + c.width / 2, y: c.top - b.top + c.height / 2 };
  }

  function drawArrows(pv) {
    arrowsEl.innerHTML = '';
    if (!pv || !pv.length) return;
    const b = boardEl.getBoundingClientRect();
    arrowsEl.setAttribute('viewBox', '0 0 ' + b.width + ' ' + b.height);
    const colors = ['#6ee7a8', '#79c0ff', '#f2cc60'];
    const defs = document.createElementNS(NS, 'defs');
    const shown = pv.slice(0, 3);
    shown.forEach((m, i) => {
      const marker = document.createElementNS(NS, 'marker');
      marker.setAttribute('id', 'arrow-' + i);
      marker.setAttribute('markerWidth', '6');
      marker.setAttribute('markerHeight', '6');
      marker.setAttribute('refX', '4.5');
      marker.setAttribute('refY', '3');
      marker.setAttribute('orient', 'auto');
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', 'M0,0 L6,3 L0,6 z');
      path.setAttribute('fill', colors[i % colors.length]);
      marker.appendChild(path);
      defs.appendChild(marker);
    });
    arrowsEl.appendChild(defs);
    shown.forEach((m, i) => {
      const a = cellCenter(m.from), z = cellCenter(m.to);
      if (!a || !z) return;
      const dx = z.x - a.x, dy = z.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const pad1 = 14, pad2 = 18;
      const line = document.createElementNS(NS, 'line');
      line.setAttribute('x1', a.x + dx / len * pad1);
      line.setAttribute('y1', a.y + dy / len * pad1);
      line.setAttribute('x2', z.x - dx / len * pad2);
      line.setAttribute('y2', z.y - dy / len * pad2);
      line.setAttribute('stroke', colors[i % colors.length]);
      line.setAttribute('stroke-width', 4);
      line.setAttribute('stroke-linecap', 'round');
      line.setAttribute('opacity', 0.85);
      line.setAttribute('marker-end', 'url(#arrow-' + i + ')');
      arrowsEl.appendChild(line);
    });
  }

  // ---------- tahy ----------

  function onCell(sq) {
    if (game.busy || game.over || game.st.turn !== 0) return;
    if (game.selected >= 0 && game.targets.includes(sq)) {
      const moves = LA.legalMoves(game.st).filter((m) => m.from === game.selected && m.to === sq);
      if (moves.length > 1) { askPromotion(moves); return; }
      if (moves.length === 1) doMove(moves[0]);
      return;
    }
    const p = game.st.board[sq];
    if (p && LA.colorOf(p) === 0) {
      game.selected = sq;
      game.targets = [...new Set(LA.legalMoves(game.st).filter((m) => m.from === sq).map((m) => m.to))];
    } else {
      game.selected = -1;
      game.targets = [];
    }
    render();
  }

  function doMove(m) {
    const u = LA.make(game.st, m);
    game.history.push({ move: m, undo: u });
    game.selected = -1;
    game.targets = [];
    lastPv = null;
    render();
    if (checkOver()) return;
    engineTurn();
  }

  function engineTurn() {
    game.busy = true;
    renderStatus();
    setTimeout(() => {
      const level = E.LEVELS[levelKey];
      const rootTurn = game.st.turn;
      const res = E.search(game.st, level);
      const chosen = E.chooseMove(res, level);
      game.busy = false;
      if (!chosen) { renderStatus(); return; }
      const u = LA.make(game.st, chosen.move);
      game.history.push({ move: chosen.move, undo: u });
      lastPv = chosen.pv;
      render();
      renderThink(res, chosen, rootTurn);
      checkOver();
    }, 30);
  }

  function undo() {
    if (game.busy || !game.history.length) return;
    while (game.history.length) {
      const h = game.history.pop();
      LA.unmake(game.st, h.move, h.undo);
      if (game.st.turn === 0) break;
    }
    game.over = false;
    game.selected = -1;
    game.targets = [];
    lastPv = null;
    render();
    clearThink();
  }

  function askPromotion(moves) {
    promoBtns.innerHTML = '';
    [4, 3, 2].forEach((pr) => {
      const m = moves.find((mm) => mm.promo === pr);
      if (!m) return;
      const b = document.createElement('button');
      b.textContent = PIECE_NAMES[pr];
      b.addEventListener('click', () => { promoEl.classList.add('hidden'); doMove(m); });
      promoBtns.appendChild(b);
    });
    promoEl.classList.remove('hidden');
  }

  // ---------- stavový řádek ----------

  function renderStatus(stt) {
    stt = stt || LA.status(game.st);
    let txt;
    if (stt.over) {
      txt = stt.result === 'draw'
        ? 'Remíza – ' + stt.reason
        : 'Mat – vyhrál ' + (stt.result === 'white' ? 'bílý' : 'černý');
    } else if (game.busy) {
      txt = 'Engine přemýšlí…';
    } else {
      txt = game.st.turn === 0 ? 'Na tahu: bílý (vy)' : 'Na tahu: černý';
      if (stt.inCheck) txt += ' – šach!';
    }
    statusEl.textContent = txt;
  }

  // ---------- vizualizace myšlení ----------

  function scoreText(v) {
    if (Math.abs(v) > E.MATE - 1000) {
      const plies = E.MATE - Math.abs(v);
      const moves = Math.max(1, Math.ceil(plies / 2));
      return v > 0 ? 'mat za ' + moves : 'mat proti za ' + moves;
    }
    const pawns = v / 100;
    return (pawns > 0 ? '+' : '') + pawns.toFixed(2);
  }

  function renderThink(res, chosen, rootTurn) {
    if (!res.stats.length) { clearThink(); return; }
    const conv = (s) => (rootTurn === 0 ? s : -s); // převod na pohled bílého
    const last = res.stats[res.stats.length - 1];

    summaryEl.innerHTML = '<b>Hloubka ' + last.depth + '</b> · ' +
      res.nodes.toLocaleString('cs-CZ') + ' pozic · ' + res.ms + ' ms · <b>' +
      LA.moveName(chosen.move) + '</b> ' + scoreText(conv(chosen.score));

    let html = '<table><thead><tr><th>hl.</th><th>pozic</th><th>odříznuto</th><th>tah</th><th>hodnocení</th></tr></thead><tbody>';
    for (const s of res.stats) {
      html += '<tr><td>' + s.depth + '</td><td>' + s.nodes.toLocaleString('cs-CZ') +
        '</td><td>' + s.cutoffs + '</td><td>' + LA.moveName(s.best) +
        '</td><td>' + scoreText(conv(s.score)) + '</td></tr>';
    }
    depthEl.innerHTML = html + '</tbody></table>';

    // sparkline: vývoj nejlepšího hodnocení s hloubkou
    const vals = res.stats.map((s) => Math.max(-1500, Math.min(1500, conv(s.score))));
    const w = 320, h = 58, pad = 8;
    const min = Math.min(...vals, -100), max = Math.max(...vals, 100);
    const x = (i) => pad + (i * (w - 2 * pad)) / Math.max(1, vals.length - 1);
    const y = (v) => h - pad - ((v - min) / (max - min)) * (h - 2 * pad);
    const zero = y(0);
    sparkEl.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    sparkEl.innerHTML =
      '<line class="zero" x1="' + pad + '" x2="' + (w - pad) + '" y1="' + zero + '" y2="' + zero + '"/>' +
      '<polyline class="line" points="' + vals.map((v, i) => x(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' ') + '"/>' +
      vals.map((v, i) => '<circle class="dot" cx="' + x(i).toFixed(1) + '" cy="' + y(v).toFixed(1) + '" r="3"/>').join('');

    // sloupce pro kořenové tahy
    const top = res.results.slice(0, 8);
    const maxAbs = Math.max(100, ...top.map((r) => Math.abs(conv(r.score))));
    barsEl.innerHTML = top.map((r) => {
      const v = conv(r.score);
      const width = Math.max(4, (Math.abs(v) / maxAbs) * 100);
      const cls = r.move === chosen.move ? ' chosen' : '';
      return '<div class="bar-row' + cls + '">' +
        '<span class="bar-label">' + LA.moveName(r.move) + '</span>' +
        '<span class="bar-track"><span class="bar-fill ' + (v >= 0 ? 'pos' : 'neg') + '" style="width:' + width.toFixed(1) + '%"></span></span>' +
        '<span class="bar-val">' + scoreText(v) + (r.upperBound ? '≤' : '') + '</span>' +
        '</div>';
    }).join('');
  }

  function clearThink() {
    summaryEl.textContent = 'Zahrajte tah – uvidíte, co engine prohlédl.';
    depthEl.innerHTML = '';
    barsEl.innerHTML = '';
    sparkEl.innerHTML = '';
    drawArrows(null);
  }

  // ---------- ovládání ----------

  document.getElementById('new-game').addEventListener('click', newGame);
  document.getElementById('undo').addEventListener('click', undo);
  levelEl.addEventListener('change', (e) => { levelKey = e.target.value; });
  window.addEventListener('resize', () => { if (lastPv) drawArrows(lastPv); });

  newGame();
})();
