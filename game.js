// Lógica pura del dominó cubano doble 9 (reglas de la mesa de Renier).
// Sin red ni timers: el servidor usa estas funciones y los tests también.

function buildSet() {
  const tiles = [];
  for (let a = 0; a <= 9; a++) for (let b = a; b <= 9; b++) tiles.push([a, b]);
  return tiles; // 55 fichas
}

function shuffle(arr, rnd = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const tileId = (t) => t[0] + '-' + t[1];
const tileSum = (t) => t[0] + t[1];
const isDouble = (t) => t[0] === t[1];
const handPoints = (hand) => hand.reduce((s, t) => s + tileSum(t), 0);

// Bandos según modalidad. players: array de ids en orden de asiento (0..3).
// parejas: asientos 0 y 2 contra 1 y 3. 1v1: cada uno su bando. sólo: cada uno su bando.
function sideOf(seat, mode) {
  if (mode === 'parejas') return seat % 2;
  return seat;
}
function sidesOf(mode, seatCount) {
  const sides = {};
  for (let s = 0; s < seatCount; s++) {
    const side = sideOf(s, mode);
    (sides[side] = sides[side] || []).push(s);
  }
  return sides;
}

// Jugadas legales de una mano sobre los extremos abiertos [izq, der] (null si mesa vacía).
function legalMoves(hand, ends) {
  const moves = [];
  hand.forEach((t, idx) => {
    if (!ends) { moves.push({ idx, end: 'L' }); return; }
    if (t[0] === ends[0] || t[1] === ends[0]) moves.push({ idx, end: 'L' });
    if (t[0] === ends[1] || t[1] === ends[1]) moves.push({ idx, end: 'R' });
  });
  return moves;
}

// Aplica una jugada sobre la cadena. chain: [{tile:[a,b], end:'L'|'R'}] orientada ya.
// Devuelve {chain, ends, capicua} o null si ilegal.
function applyMove(chain, ends, tile, end) {
  if (!ends) {
    return { chain: [{ tile: tile.slice(), end: 'L', placed: tile.slice() }], ends: [tile[0], tile[1]], capicua: false };
  }
  const target = end === 'L' ? ends[0] : ends[1];
  if (tile[0] !== target && tile[1] !== target) return null;
  const other = tile[0] === target ? tile[1] : tile[0];
  const capicua = (tile[0] === ends[0] && tile[1] === ends[1]) || (tile[1] === ends[0] && tile[0] === ends[1]);
  const placed = end === 'L' ? [other, target] : [target, other];
  const newChain = end === 'L'
    ? [{ tile: tile.slice(), end, placed }, ...chain]
    : [...chain, { tile: tile.slice(), end, placed }];
  const newEnds = end === 'L' ? [other, ends[1]] : [ends[0], other];
  return { chain: newChain, ends: newEnds, capicua: capicua && !isDouble(tile) };
}

// ¿Terminó la mano en data tras la última jugada? y ¿fue tranque (había alternativa)?
function isBlocked(hands, ends) {
  if (!ends) return false;
  return hands.every((h) => legalMoves(h, ends).length === 0);
}

// Cuenta de una mano terminada por dominó (un jugador vació su mano).
function scoreDomino(hands, winnerSeat, mode, capicua, dataDoble) {
  const winSide = sideOf(winnerSeat, mode);
  let pts = 0;
  hands.forEach((h, seat) => { if (sideOf(seat, mode) !== winSide) pts += handPoints(h); });
  if (capicua) pts *= 2;
  if (dataDoble) pts *= 2;
  return { winSide, points: pts, capicua: !!capicua, kind: 'domino' };
}

// Cuenta de la data (cierre/tranque): gana el bando del jugador con menos
// puntos individuales; cobra los tantos que quedan a los perdedores (nunca la
// diferencia). Empate entre bandos -> data doble en la siguiente mano.
function scoreBlocked(hands, mode, dataDoble) {
  const pts = hands.map(handPoints);
  const min = Math.min(...pts);
  const minSeats = pts.map((p, s) => (p === min ? s : -1)).filter((s) => s >= 0);
  const minSides = [...new Set(minSeats.map((s) => sideOf(s, mode)))];
  if (minSides.length > 1) {
    return { tie: true, points: 0, winSide: null, kind: 'blocked', individual: pts };
  }
  const winSide = minSides[0];
  let losers = 0;
  pts.forEach((p, seat) => { if (sideOf(seat, mode) !== winSide) losers += p; });
  return { tie: false, winSide, points: dataDoble ? losers * 2 : losers, kind: 'blocked', individual: pts };
}

// Salida de la primera mano: doble más alto en mano; si nadie tiene dobles,
// la ficha de mayor suma (y a igualdad, la de mayor cara).
function firstLeader(hands) {
  let best = null;
  hands.forEach((h, seat) => {
    h.forEach((t) => {
      if (!isDouble(t)) return;
      if (!best || t[0] > best.value) best = { seat, value: t[0], tile: t };
    });
  });
  if (best) return best;
  hands.forEach((h, seat) => {
    h.forEach((t) => {
      const v = tileSum(t) * 10 + Math.max(t[0], t[1]);
      if (!best || v > best.value) best = { seat, value: v, tile: t };
    });
  });
  return best;
}

// Marcas de fin de partido: pollona, zapato, culillo.
function matchMarks(scores, target, handHistory, mode, seatCount) {
  const sides = sidesOf(mode, seatCount);
  const sideScores = {};
  Object.keys(sides).forEach((sd) => { sideScores[sd] = sides[sd].reduce((s, seat) => s + (scores[seat] || 0), 0); });
  const winnerSide = Object.keys(sideScores).reduce((a, b) => (sideScores[a] >= sideScores[b] ? a : b));
  const pollonaSides = Object.keys(sideScores).filter((sd) => sd !== String(winnerSide) && sideScores[sd] === 0);
  // Zapato: bando que sumó puntos en una sola mano.
  const scoredHands = {};
  handHistory.forEach((h) => { if (h.winSide !== null && h.points > 0) scoredHands[h.winSide] = (scoredHands[h.winSide] || 0) + 1; });
  const zapatoSides = Object.keys(sideScores).filter((sd) => sd !== String(winnerSide) && (scoredHands[sd] || 0) === 1);
  // Culillo: un bando estuvo a <=10 de la meta por delante y el que venía detrás remontó y ganó.
  let culillo = null;
  const running = {};
  Object.keys(sides).forEach((sd) => { running[sd] = 0; });
  for (const h of handHistory) {
    if (h.winSide !== null) running[h.winSide] += h.points;
    for (const sd of Object.keys(running)) {
      if (sd === String(winnerSide)) continue;
      const ahead = Object.keys(running).every((o) => o === sd || running[sd] > running[o]);
      if (ahead && target - running[sd] <= 10 && running[sd] < target) {
        culillo = { victimSide: sd, needed: target - running[sd], winnerSide: String(winnerSide) };
      }
    }
  }
  return { winnerSide: String(winnerSide), sideScores, pollonaSides, zapatoSides, culillo };
}

// Pantalla final por jugador: la victoria solo le sale al ganador y a
// cada perdedor su «Perdiste» con la marca que le corresponda (pollona:
// la gallina para quien quedó a cero; zapato: la bota para quien lo
// recibe; culillo: «te dieron» a la víctima y «diste» a quien remontó).
// seat null/undefined = espectador (pantalla neutra).
function endScreenFor(marks, mode, seatCount, seat) {
  if (seat === null || seat === undefined) return { kind: 'fin', youWon: null, side: null };
  const side = String(sideOf(seat, mode));
  const youWon = side === String(marks.winnerSide);
  let kind;
  if (youWon) {
    kind = marks.culillo ? 'culillo' : (marks.pollonaSides.length ? 'pollona' : 'victoria');
  } else if (marks.pollonaSides.includes(side)) {
    kind = 'pollona';
  } else if (marks.culillo && marks.culillo.victimSide === side) {
    kind = 'culillo';
  } else if (marks.zapatoSides.includes(side)) {
    kind = 'zapato';
  } else {
    kind = 'derrota';
  }
  return { kind, youWon, side };
}

// ---------- Elección de fichas: tapete lavado ----------
// Como las fichas reales lavadas de la foto de Renier: las 55 quedan
// repartidas por todo el tapete en cualquier orientación (giros completos
// 0–360°), rozándose y solapándose ligeramente por las esquinas, pero el
// centro de cada ficha queda libre y tocable: ninguna ficha tapa el centro
// de otra. Se parte de una rejilla barajada con jitter y luego se relaja con
// empujones aleatorios que solo se aceptan si todos los centros siguen
// libres tras el recorte del cliente, en varios tamaños de tapete.
// Devuelve [{x, y, rot, z}] en % del tapete.
const PICK_COLS = 11;
const PICK_ROWS = 5;
// Tamaños de tapete representativos para garantizar centros libres.
const PICK_TEST_SIZES = [[360, 220], [700, 300], [800, 210], [1024, 340]];
function placedPick(sc, W, H, size) {
  const rad = sc.rot * Math.PI / 180;
  const ex = (size.w * Math.abs(Math.cos(rad)) + size.h * Math.abs(Math.sin(rad))) / 2;
  const ey = (size.w * Math.abs(Math.sin(rad)) + size.h * Math.abs(Math.cos(rad))) / 2;
  return {
    cx: Math.max(ex, Math.min(W - ex, sc.x / 100 * W)),
    cy: Math.max(ey, Math.min(H - ey, sc.y / 100 * H)),
    rot: sc.rot,
  };
}
function centerCovered(px, py, tile, size) {
  const rad = -tile.rot * Math.PI / 180;
  const dx = px - tile.cx, dy = py - tile.cy;
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
  const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
  // Margen de 1.5 px: el centro debe quedar libre con holgura (el redondeo
  // a 0,1 % al entregar el lavado mueve los centros unas décimas de px).
  return Math.abs(lx) <= size.w / 2 + 1.5 && Math.abs(ly) <= size.h / 2 + 1.5;
}
function pickCentersFree(pts) {
  for (const [W, H] of PICK_TEST_SIZES) {
    const size = pickTileSize(W, H);
    const placed = pts.map((sc) => placedPick(sc, W, H, size));
    for (let i = 0; i < placed.length; i++) {
      for (let j = 0; j < placed.length; j++) {
        if (i !== j && centerCovered(placed[i].cx, placed[i].cy, placed[j], size)) return false;
      }
    }
  }
  return true;
}
function makeScatter(count = 55, rnd = Math.random) {
  const cells = [];
  for (let r = 0; r < PICK_ROWS; r++) for (let c = 0; c < PICK_COLS; c++) cells.push({ c, r });
  const shuffledCells = shuffle(cells, rnd);
  const zs = shuffle(Array.from({ length: count }, (_, i) => i + 1), rnd);
  // Colocación una a una: cada ficha busca sitio en su zona con giro completo
  // sin tapar el centro de ninguna ya puesta (ni que le tapen el suyo).
  const pts = [];
  for (let i = 0; i < count; i++) {
    const cell = shuffledCells[i % shuffledCells.length];
    let placed = null;
    for (let attempt = 0; attempt < 80 && !placed; attempt++) {
      const cand = {
        x: (cell.c + 0.5 + (rnd() * 2 - 1) * 0.22) / PICK_COLS * 100,
        y: (cell.r + 0.5 + (rnd() * 2 - 1) * 0.22) / PICK_ROWS * 100,
        rot: Math.floor(rnd() * 360), // giro completo, como al lavarlas
        z: zs[i],
      };
      if (pickCentersFree([...pts, cand])) placed = cand;
    }
    // Respaldo seguro: centro de su zona, de pie (nunca tapa un centro).
    if (!placed) placed = { x: (cell.c + 0.5) / PICK_COLS * 100, y: (cell.r + 0.5) / PICK_ROWS * 100, rot: 0, z: zs[i] };
    pts.push(placed);
  }
  // Relajación: empujones aleatorios para que se vea lavado de verdad
  // (fichas rozándose), aceptados solo si ningún centro queda tapado.
  for (let pass = 0; pass < 220; pass++) {
    const i = Math.floor(rnd() * count);
    const cand = {
      x: Math.round(Math.max(2, Math.min(98, pts[i].x + (rnd() * 2 - 1) * 4.5)) * 10) / 10,
      y: Math.round(Math.max(3, Math.min(97, pts[i].y + (rnd() * 2 - 1) * 7)) * 10) / 10,
      rot: pts[i].rot,
      z: pts[i].z,
    };
    const trial = pts.slice(); trial[i] = cand;
    if (pickCentersFree(trial)) pts[i] = cand;
  }
  return pts.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, rot: p.rot, z: p.z }));
}
// Tamaño de la ficha de elección según el tapete: pequeña, para que las 55
// quepan con aire. El cliente usa esta misma fórmula (duplicada en client.js).
function pickTileSize(W, H) {
  const cellW = W / PICK_COLS;
  const cellH = H / PICK_ROWS;
  let h = Math.min(cellH * 0.9, cellW * 1.55);
  h = Math.max(28, Math.min(72, h));
  return { w: h * 36 / 68, h, cellW, cellH };
}

// Heurística del bot: puntúa cada jugada legal.
function botChooseMove(hand, ends) {
  const moves = legalMoves(hand, ends);
  if (!moves.length) return null;
  let best = null;
  for (const m of moves) {
    const t = hand[m.idx];
    let score = tileSum(t) * 2; // soltar puntos
    if (isDouble(t)) score += 3;
    if (ends) {
      const other = t[0] === (m.end === 'L' ? ends[0] : ends[1]) ? t[1] : t[0];
      const rest = hand.filter((_, i) => i !== m.idx);
      // dejar extremos que yo mismo pueda seguir jugando
      if (rest.some((x) => x[0] === other || x[1] === other)) score += 4;
      // capicúa si vacía la mano casando por las dos puntas
      if (rest.length === 0 && ((t[0] === ends[0] && t[1] === ends[1]) || (t[1] === ends[0] && t[0] === ends[1]))) score += 20;
    }
    score += Math.random() * 2; // un pelín de variedad
    if (!best || score > best.score) best = { ...m, score };
  }
  return best;
}

module.exports = {
  buildSet, shuffle, tileId, tileSum, isDouble, handPoints,
  sideOf, sidesOf, legalMoves, applyMove, isBlocked,
  scoreDomino, scoreBlocked, firstLeader, matchMarks, botChooseMove,
  makeScatter, pickTileSize, PICK_COLS, PICK_ROWS, endScreenFor,
};
