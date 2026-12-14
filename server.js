// Servidor autoritativo del dominó cubano multijugador.
// Los clientes solo envían intenciones; el servidor valida y manda el estado.
const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');
const path = require('path');
const G = require('./game');

const app = express();
app.use(express.static(path.join(__dirname, 'public')));
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const PORT = process.env.PORT || 3000;
const BOT_NAMES = ['Jorge', 'Marta', 'Osmany', 'Dayán', 'Yusbel', 'Yamila', 'Reinier', 'Lianet'];
const PROFANITY = ['puta','puto','mierda','coño','cono','pinga','carajo','joder','cabron','cabrón','maricon','maricón','negro de mierda','mono','sudaca','gilipollas','hijo de puta','hdp','verga','culo','pajero','singao','singa','comemierda','imbecil','imbécil','idiota','estupido','estúpido','maldito','perra','zorra','bastardo','chinga','pendejo','culero','nazi','kkk'];

function censor(text) {
  let out = String(text || '').slice(0, 300);
  for (const w of PROFANITY) {
    const re = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    out = out.replace(re, (m) => '*'.repeat(Math.max(3, m.length)));
  }
  return out;
}

const rooms = new Map();
let nextPlayerId = 1;

function makeCode() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code;
  do { code = Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join(''); } while (rooms.has(code));
  return code;
}

function seatCountFor(mode) { return mode === '1v1' ? 2 : 4; }

function newRoom(host) {
  const room = {
    code: makeCode(), hostId: host.id, createdAt: Date.now(), lastActivity: Date.now(),
    settings: { mode: 'parejas', target: 150, pace: 'clasica', campeones: false, fillBots: false, sinMaquinas: true },
    players: new Map(), phase: 'lobby', match: null, wins: {},
  };
  rooms.set(room.code, room);
  return room;
}

function seatedPlayers(room) {
  return [...room.players.values()].filter((p) => p.seat !== null && p.seat !== undefined)
    .sort((a, b) => a.seat - b.seat);
}
function playerAtSeat(room, seat) { return [...room.players.values()].find((p) => p.seat === seat); }

function addBots(room) {
  const n = seatCountFor(room.settings.mode);
  const usedNames = new Set([...room.players.values()].map((p) => p.name));
  for (let seat = 0; seat < n; seat++) {
    if (!playerAtSeat(room, seat)) {
      const name = BOT_NAMES.find((x) => !usedNames.has(x)) || ('Máquina ' + (seat + 1));
      usedNames.add(name);
      const bot = { id: 'bot' + nextPlayerId++, name, bot: true, seat, connected: true, token: null, ws: null };
      room.players.set(bot.id, bot);
    }
  }
}
function removeBots(room) {
  for (const p of [...room.players.values()]) if (p.bot) room.players.delete(p.id);
}

function send(p, obj) { if (p && p.ws && p.ws.readyState === 1) p.ws.send(JSON.stringify(obj)); }
function broadcast(room, obj) { for (const p of room.players.values()) send(p, obj); }

function publicState(room, forPlayer) {
  const m = room.match;
  const players = [...room.players.values()].map((p) => ({
    id: p.id, name: p.name, bot: !!p.bot, seat: p.seat, connected: !!p.connected,
    spectator: p.seat === null || p.seat === undefined,
    tileCount: m && p.seat !== null && p.seat !== undefined ? m.hands[p.seat].length : null,
    isHost: p.id === room.hostId,
  }));
  const state = {
    type: 'state', code: room.code, phase: room.phase, settings: room.settings,
    players, wins: room.wins, you: forPlayer ? forPlayer.id : null,
  };
  if (m) {
    state.match = {
      chain: m.chain, ends: m.ends, turn: m.turn, leader: m.leader,
      scores: m.scores, sideScores: sideScores(room), target: room.settings.target,
      handNumber: m.handNumber, dataDoble: m.dataDoble,
      lastEvent: m.lastEvent, handHistory: m.handHistory,
      saleTu: m.saleTu, swapOffer: m.swapOffer, timerEnds: m.timerEnds || null,
      result: m.result || null, forcedTile: m.forcedTile || null,
      yourHand: forPlayer && forPlayer.seat !== null && forPlayer.seat !== undefined ? m.hands[forPlayer.seat] : null,
      revealedHands: room.phase === 'handEnd' || room.phase === 'matchEnd' ? m.hands : null,
    };
  }
  return state;
}
function pushState(room) { room.lastActivity = Date.now(); for (const p of room.players.values()) send(p, publicState(room, p)); }

function sideScores(room) {
  const m = room.match; if (!m) return {};
  const sides = G.sidesOf(room.settings.mode, seatCountFor(room.settings.mode));
  const out = {};
  for (const [sd, seats] of Object.entries(sides)) out[sd] = seats.reduce((s, seat) => s + (m.scores[seat] || 0), 0);
  return out;
}

// ---------- Flujo de la partida ----------
function startMatch(room) {
  removeBots(room);
  // Las máquinas solo rellenan si el anfitrión activó «Rellenar con máquinas»
  // y no está en modo «Sin máquinas: esperar jugadores».
  const fill = room.settings.fillBots && !room.settings.sinMaquinas;
  if (fill) addBots(room);
  const n = seatCountFor(room.settings.mode);
  if (seatedPlayers(room).length < n) return { waiting: true, missing: n - seatedPlayers(room).length };
  room.match = {
    scores: Array(n).fill(0), handHistory: [], handNumber: 0, dataDoble: false,
    hands: [], sleeping: [], chain: [], ends: null, turn: 0, leader: 0,
    lastEvent: null, saleTu: null, swapOffer: [], result: null, forcedTile: null,
    lastPlayInfo: null, timer: null, timerEnds: null, botTimer: null, saleTimer: null,
  };
  room.phase = 'playing';
  dealHand(room, null);
  return {};
}

function dealHand(room, leaderSeat) {
  const m = room.match;
  const n = seatCountFor(room.settings.mode);
  const deck = G.shuffle(G.buildSet());
  m.hands = [];
  for (let s = 0; s < n; s++) m.hands.push(deck.slice(s * 10, s * 10 + 10));
  m.sleeping = deck.slice(n * 10);
  m.chain = []; m.ends = null; m.handNumber++;
  m.swapOffer = m.hands.map((h, s) => (h.filter(G.isDouble).length >= 5 ? s : -1)).filter((s) => s >= 0);
  m.forcedTile = null;
  if (m.handNumber === 1) {
    const lead = G.firstLeader(m.hands);
    m.leader = lead.seat; m.forcedTile = G.tileId(lead.tile);
    m.lastEvent = { type: 'firstLead', seat: lead.seat, tile: lead.tile };
  } else {
    m.leader = leaderSeat;
    m.lastEvent = { type: 'newHand', seat: leaderSeat, handNumber: m.handNumber, dataDoble: m.dataDoble };
  }
  m.turn = m.leader;
  room.phase = 'playing';
  // Bots con 5+ dobles cambian de una vez.
  for (const s of [...m.swapOffer]) {
    const p = playerAtSeat(room, s);
    if (p && p.bot) doSwap(room, s);
  }
  pushState(room);
  scheduleTurn(room);
}

function doSwap(room, seat) {
  const m = room.match;
  const hand = m.hands[seat];
  const doubles = hand.filter(G.isDouble);
  if (doubles.length < 5 || !m.swapOffer.includes(seat)) return false;
  const rest = hand.filter((t) => !G.isDouble(t));
  const draw = m.sleeping.splice(0, doubles.length);
  m.hands[seat] = rest.concat(draw);
  m.sleeping = G.shuffle(m.sleeping.concat(doubles));
  m.swapOffer = m.swapOffer.filter((s) => s !== seat);
  m.lastEvent = { type: 'swap', seat, count: doubles.length };
  return true;
}

function scheduleTurn(room) {
  const m = room.match;
  if (!m || room.phase !== 'playing') return;
  clearTimeout(m.timer); clearTimeout(m.botTimer);
  const p = playerAtSeat(room, m.turn);
  if (!p) return;
  if (room.settings.pace === 'expres') {
    m.timerEnds = Date.now() + 30000;
    m.timer = setTimeout(() => { autoMove(room); }, 30000);
  } else m.timerEnds = null;
  if (p.bot) m.botTimer = setTimeout(() => botTurn(room), 900 + Math.random() * 700);
  pushState(room);
}

function autoMove(room) {
  const m = room.match;
  const move = G.botChooseMove(m.hands[m.turn], m.ends);
  if (move) playTile(room, m.turn, move.idx, move.end, true);
  else passTurn(room, m.turn, true);
}

function botTurn(room) {
  const m = room.match;
  if (!m || room.phase !== 'playing') return;
  const p = playerAtSeat(room, m.turn);
  if (!p || !p.bot) return;
  autoMove(room);
}

function playTile(room, seat, idx, end, auto = false) {
  const m = room.match;
  if (!m || room.phase !== 'playing' || m.turn !== seat) return false;
  const hand = m.hands[seat];
  const tile = hand[idx];
  if (!tile) return false;
  if (m.forcedTile && G.tileId(tile) !== m.forcedTile) return false;
  const movesBefore = G.legalMoves(hand, m.ends);
  const res = G.applyMove(m.chain, m.ends, tile, end || 'L');
  if (!res) return false;
  hand.splice(idx, 1);
  m.chain = res.chain; m.ends = res.ends; m.forcedTile = null;
  m.swapOffer = [];
  m.lastPlayInfo = { seat, tile, movesBefore: movesBefore.length };
  m.lastEvent = { type: 'play', seat, tile, end: end || 'L', auto };
  broadcast(room, { type: 'sound', sound: 'toc' });
  if (hand.length === 0) return endHand(room, { dominoSeat: seat, capicua: res.capicua });
  if (G.isBlocked(m.hands, m.ends)) return endHand(room, { blocked: true });
  m.turn = (seat + 1) % seatCountFor(room.settings.mode);
  pushState(room);
  scheduleTurn(room);
  return true;
}

function passTurn(room, seat, auto = false) {
  const m = room.match;
  if (!m || room.phase !== 'playing' || m.turn !== seat) return false;
  if (G.legalMoves(m.hands[seat], m.ends).length > 0 && !m.forcedTile) return false;
  if (m.forcedTile) return false;
  m.lastEvent = { type: 'pass', seat, auto };
  broadcast(room, { type: 'sound', sound: 'toctoc' });
  if (G.isBlocked(m.hands, m.ends)) return endHand(room, { blocked: true });
  m.turn = (seat + 1) % seatCountFor(room.settings.mode);
  pushState(room);
  scheduleTurn(room);
  return true;
}

function endHand(room, outcome) {
  const m = room.match;
  clearTimeout(m.timer); clearTimeout(m.botTimer);
  const mode = room.settings.mode;
  let scored;
  if (outcome.dominoSeat !== undefined) {
    scored = G.scoreDomino(m.hands, outcome.dominoSeat, mode, outcome.capicua, m.dataDoble);
    scored.winnerSeat = outcome.dominoSeat;
    if (outcome.capicua) broadcast(room, { type: 'sound', sound: 'capicua' });
  } else {
    scored = G.scoreBlocked(m.hands, mode, m.dataDoble);
    scored.winnerSeat = scored.tie ? null : scored.individual.indexOf(Math.min(...scored.individual));
    scored.tranque = !scored.tie && m.lastPlayInfo && m.lastPlayInfo.movesBefore > 1;
    broadcast(room, { type: 'sound', sound: scored.tranque ? 'tranque' : 'cierre' });
  }
  const wasDataDoble = m.dataDoble;
  if (scored.tie) {
    m.dataDoble = true;
    m.handHistory.push({ hand: m.handNumber, winSide: null, points: 0, kind: 'tie', dataDoble: wasDataDoble });
    m.lastEvent = { type: 'tie', message: 'Empate en la tranca: la siguiente data cuenta doble.' };
    room.phase = 'handEnd';
    pushState(room);
    setTimeout(() => { if (rooms.has(room.code)) dealHand(room, m.leader); }, 3500);
    return true;
  }
  m.dataDoble = false;
  // Sumar al primer asiento del bando ganador (el marcador por bando se deriva).
  const sides = G.sidesOf(mode, seatCountFor(mode));
  m.scores[sides[scored.winSide][0]] += scored.points;
  m.handHistory.push({ hand: m.handNumber, winSide: Number(scored.winSide), points: scored.points, kind: scored.kind, capicua: !!scored.capicua, tranque: !!scored.tranque, dataDoble: wasDataDoble, winnerSeat: scored.winnerSeat });
  m.lastEvent = { type: 'handEnd', ...scored };
  const ss = sideScores(room);
  if (Object.values(ss).some((v) => v >= room.settings.target)) return endMatch(room);
  room.phase = 'handEnd';
  pushState(room);
  // «Sale tú»: en parejas el bando ganador elige quién sale.
  if (mode === 'parejas') {
    const chooserSeat = scored.winnerSeat;
    const chooser = playerAtSeat(room, chooserSeat);
    const partnerSeat = sides[scored.winSide].find((s) => s !== chooserSeat);
    m.saleTu = { chooserSeat, options: [chooserSeat, partnerSeat] };
    room.phase = 'saleTu';
    pushState(room);
    if (chooser && chooser.bot) {
      setTimeout(() => resolveSaleTu(room, Math.random() < 0.5 ? chooserSeat : partnerSeat), 1200);
    } else {
      m.saleTimer = setTimeout(() => resolveSaleTu(room, chooserSeat), 15000);
    }
  } else {
    setTimeout(() => { if (rooms.has(room.code)) dealHand(room, scored.winnerSeat); }, 3500);
  }
  return true;
}

function resolveSaleTu(room, leaderSeat) {
  const m = room.match;
  if (!m || room.phase !== 'saleTu') return;
  clearTimeout(m.saleTimer);
  m.saleTu = null;
  m.lastEvent = { type: 'saleTu', seat: leaderSeat };
  dealHand(room, leaderSeat);
}

function endMatch(room) {
  const m = room.match;
  const mode = room.settings.mode;
  const marks = G.matchMarks(m.scores, room.settings.target, m.handHistory, mode, seatCountFor(mode));
  m.result = marks;
  room.phase = 'matchEnd';
  // Pollona cuenta como dos partidas ganadas.
  const sides = G.sidesOf(mode, seatCountFor(mode));
  const winSeats = sides[marks.winnerSide];
  const gain = marks.pollonaSides.length ? 2 : 1;
  winSeats.forEach((seat) => {
    const p = playerAtSeat(room, seat);
    if (p && !p.bot) room.wins[p.name] = (room.wins[p.name] || 0) + gain;
  });
  if (marks.pollonaSides.length) broadcast(room, { type: 'celebrate', kind: 'pollona', marks });
  if (marks.zapatoSides.length) broadcast(room, { type: 'celebrate', kind: 'zapato', marks });
  if (marks.culillo) broadcast(room, { type: 'celebrate', kind: 'culillo', marks });
  broadcast(room, { type: 'celebrate', kind: 'victoria', marks });
  m.lastEvent = { type: 'matchEnd', marks };
  pushState(room);
}

// ---------- WebSocket ----------
wss.on('connection', (ws) => {
  let me = null; let room = null;
  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (msg.type === 'create') {
      me = { id: 'p' + nextPlayerId++, name: censor(msg.name || 'Jugador').slice(0, 20) || 'Jugador', token: msg.token || ('t' + Math.random().toString(36).slice(2)), seat: 0, connected: true, ws, bot: false };
      room = newRoom(me);
      room.players.set(me.id, me);
      send(me, { type: 'joined', code: room.code, token: me.token, id: me.id });
      pushState(room);
      return;
    }
    if (msg.type === 'join') {
      room = rooms.get(String(msg.code || '').toUpperCase());
      if (!room) { ws.send(JSON.stringify({ type: 'error', message: 'Esa sala no existe. Revisa el código.' })); return; }
      const existing = [...room.players.values()].find((p) => p.token && msg.token && p.token === msg.token);
      if (existing) {
        me = existing; me.ws = ws; me.connected = true;
        send(me, { type: 'joined', code: room.code, token: me.token, id: me.id, rejoined: true });
        pushState(room);
        return;
      }
      me = { id: 'p' + nextPlayerId++, name: censor(msg.name || 'Jugador').slice(0, 20) || 'Jugador', token: msg.token || ('t' + Math.random().toString(36).slice(2)), seat: null, connected: true, ws, bot: false };
      // Asiento libre si la partida no empezó.
      if (room.phase === 'lobby') {
        const n = seatCountFor(room.settings.mode);
        for (let s = 0; s < n; s++) if (!playerAtSeat(room, s)) { me.seat = s; break; }
      }
      room.players.set(me.id, me);
      send(me, { type: 'joined', code: room.code, token: me.token, id: me.id });
      pushState(room);
      return;
    }
    if (!me || !room) return;
    room.lastActivity = Date.now();
    const isHost = me.id === room.hostId;
    switch (msg.type) {
      case 'settings':
        if (!isHost || room.phase !== 'lobby') break;
        room.settings.mode = ['parejas', '1v1', 'solo'].includes(msg.mode) ? msg.mode : room.settings.mode;
        room.settings.target = room.settings.campeones ? 100 : ([100, 150, 200].includes(msg.target) ? msg.target : room.settings.target);
        room.settings.pace = msg.pace === 'expres' ? 'expres' : 'clasica';
        // «Sin máquinas» manda: con él activo los bots nunca rellenan.
        room.settings.sinMaquinas = msg.sinMaquinas !== undefined ? !!msg.sinMaquinas : !msg.fillBots;
        room.settings.fillBots = !!msg.fillBots && !room.settings.sinMaquinas;
        if (msg.campeones !== undefined) { room.settings.campeones = !!msg.campeones; if (room.settings.campeones) room.settings.target = 100; }
        // Reasignar asientos si cambió el tamaño de la mesa.
        { const n = seatCountFor(room.settings.mode);
          for (const p of room.players.values()) if (!p.bot && p.seat !== null && p.seat >= n) p.seat = null; }
        pushState(room);
        break;
      case 'chooseSeat': {
        if (room.phase !== 'lobby') break;
        const seat = Number(msg.seat);
        const occupant = playerAtSeat(room, seat);
        if (occupant && occupant.id !== me.id && !occupant.bot) break;
        if (occupant && occupant.bot) room.players.delete(occupant.id);
        me.seat = seat;
        pushState(room);
        break;
      }
      case 'start': {
        if (!isHost) break;
        const r = startMatch(room);
        if (r.waiting) send(me, { type: 'waiting', missing: r.missing });
        else if (r.error) send(me, { type: 'error', message: r.error });
        break;
      }
      case 'play': {
        if (me.seat === null || me.seat === undefined) break;
        const m = room.match;
        const idx = m ? m.hands[me.seat].findIndex((t) => G.tileId(t) === msg.tileId) : -1;
        if (idx >= 0) playTile(room, me.seat, idx, msg.end);
        break;
      }
      case 'pass': if (me.seat !== null && me.seat !== undefined) passTurn(room, me.seat); break;
      case 'swap': if (me.seat !== null && me.seat !== undefined && doSwap(room, me.seat)) pushState(room); break;
      case 'saleTu': {
        const m = room.match;
        if (m && m.saleTu && m.saleTu.chooserSeat === me.seat && m.saleTu.options.includes(Number(msg.seat))) resolveSaleTu(room, Number(msg.seat));
        break;
      }
      case 'rematch': {
        if (room.phase !== 'matchEnd') break;
        if (room.settings.campeones) {
          // Mesa de los Campeones: el que gana se queda; los perdedores salen a la grada.
          const marks = room.match.result;
          const sides = G.sidesOf(room.settings.mode, seatCountFor(room.settings.mode));
          const winSeats = sides[marks.winnerSide];
          for (const p of room.players.values()) {
            if (!p.bot && p.seat !== null && p.seat !== undefined && !winSeats.includes(p.seat)) p.seat = null;
          }
          room.phase = 'lobby'; room.match = null;
          pushState(room);
        } else {
          const r = startMatch(room);
          if (r.waiting) { room.phase = 'lobby'; room.match = null; pushState(room); }
        }
        break;
      }
      case 'chat': {
        const text = censor(msg.text);
        if (text.trim()) broadcast(room, { type: 'chat', name: me.name, text, seat: me.seat, at: Date.now() });
        break;
      }
      case 'leave': {
        room.players.delete(me.id);
        if (room.hostId === me.id) {
          const next = [...room.players.values()].find((p) => !p.bot);
          if (next) room.hostId = next.id;
        }
        pushState(room);
        break;
      }
    }
  });
  ws.on('close', () => {
    if (me) { me.connected = false; me.ws = null; if (room) pushState(room); }
  });
});

// Limpieza de salas inactivas (30 min) y asientos de desconectados en lobby.
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (now - room.lastActivity > 30 * 60 * 1000) { rooms.delete(code); continue; }
    if (room.phase === 'lobby') {
      for (const p of [...room.players.values()]) {
        if (!p.bot && !p.connected && now - room.lastActivity > 5 * 60 * 1000) room.players.delete(p.id);
      }
    }
  }
}, 60000);

server.listen(PORT, () => console.log('Dominó cubano multijugador en http://localhost:' + PORT));
