// Cliente del dominó cubano multijugador (sin frameworks).
const $ = (id) => document.getElementById(id);

// Tapete de la bandera cubana: azul por defecto, se recuerda la elección.
function applyTapete(name) {
  const t = ['azul', 'rojo', 'blanco'].includes(name) ? name : 'azul';
  document.body.dataset.tapete = t;
  localStorage.setItem('dominoTapete', t);
  document.querySelectorAll('.tapeteBtn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tapete === t)));
}
applyTapete(localStorage.getItem('dominoTapete') || 'azul');
document.querySelectorAll('.tapeteBtn').forEach((b) => { b.onclick = () => applyTapete(b.dataset.tapete); });
const token = localStorage.getItem('dominoToken') || ('t' + Math.random().toString(36).slice(2) + Date.now());
localStorage.setItem('dominoToken', token);
let ws, state = null, myId = null, handOrder = [], flipped = {}, selectedTile = null, rotateMode = false, audioCtx = null;

function connect() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(proto + '://' + location.host);
  ws.onopen = () => { $('conn').textContent = 'conectado'; const sala = new URLSearchParams(location.search).get('sala'); if (sala) $('code').value = sala.toUpperCase(); };
  ws.onclose = () => { $('conn').textContent = 'reconectando…'; setTimeout(connect, 1500); };
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.type === 'joined') { myId = msg.id; localStorage.setItem('dominoRoom', msg.code); }
    if (msg.type === 'state') { state = msg; render(); }
    if (msg.type === 'error') { $('homeErr').textContent = msg.message; alert(msg.message); }
    if (msg.type === 'waiting') render();
    if (msg.type === 'chat') addChat(msg.name + ': ' + msg.text);
    if (msg.type === 'sound') playSound(msg.sound);
    if (msg.type === 'celebrate') celebrate(msg.kind, msg.marks);
  };
}
function send(obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }
connect();

// Nombre obligatorio: se precarga el último usado y no se entra como «Jugador».
$('name').value = localStorage.getItem('dominoName') || '';
function myName() {
  const n = $('name').value.trim();
  if (!n) { $('homeErr').textContent = 'Escribe tu nombre para jugar.'; $('name').focus(); return null; }
  localStorage.setItem('dominoName', n);
  $('homeErr').textContent = '';
  return n;
}
$('createBtn').onclick = () => { const n = myName(); if (n) send({ type: 'create', name: n, token }); };
$('joinBtn').onclick = () => { const n = myName(); if (n) send({ type: 'join', code: $('code').value.trim().toUpperCase(), name: n, token }); };
function copyLink(btn) { $('shareLink').select(); navigator.clipboard && navigator.clipboard.writeText($('shareLink').value); btn.textContent = '¡Copiado!'; setTimeout(() => { btn.textContent = btn.id === 'copyBtn2' ? '📋 Copiar enlace de la sala' : 'Copiar enlace'; }, 2000); }
$('copyBtn').onclick = () => copyLink($('copyBtn'));
$('copyBtn2').onclick = () => copyLink($('copyBtn2'));
$('startBtn').onclick = () => send({ type: 'start' });
function sendSettings() {
  send({ type: 'settings', mode: $('modeSel').value, target: Number($('targetSel').value), pace: $('paceSel').value, campeones: $('campeonesChk').checked, fillBots: $('botsChk').checked, sinMaquinas: $('sinMaquinasChk').checked });
}
for (const id of ['targetSel', 'paceSel', 'campeonesChk']) $(id).onchange = sendSettings;
$('modeSel').onchange = () => {
  // En 1 contra 1, por defecto se espera al rival humano, sin máquinas.
  if ($('modeSel').value === '1v1') { $('sinMaquinasChk').checked = true; $('botsChk').checked = false; }
  sendSettings();
};
$('sinMaquinasChk').onchange = () => { if ($('sinMaquinasChk').checked) $('botsChk').checked = false; sendSettings(); };
$('botsChk').onchange = () => { if ($('botsChk').checked) $('sinMaquinasChk').checked = false; sendSettings(); };
$('chatSend').onclick = sendChat;
$('chatInput').onkeydown = (e) => { if (e.key === 'Enter') sendChat(); };
function sendChat() { const t = $('chatInput').value.trim(); if (t) { send({ type: 'chat', text: t }); $('chatInput').value = ''; } }
function addChat(line) { const d = document.createElement('div'); d.textContent = line; $('chatLog').appendChild(d); $('chatLog').scrollTop = 1e6; }

$('passBtn').onclick = () => send({ type: 'pass' });
$('swapBtn').onclick = () => send({ type: 'swap' });
$('rotateBtn').onclick = () => { rotateMode = !rotateMode; $('rotateBtn').textContent = rotateMode ? '✅ Listo' : '🔄 Girar fichas'; renderHand(); };
$('endL').onclick = () => playSelected('L');
$('endR').onclick = () => playSelected('R');

// Puntitos tradicionales del dominó (pips) para valores 0-9, con los
// diseños de las fichas reales de Renier (fotos del doble 8, 6, 7, 6-5 y
// 8-9): 5 = esquinas + centro, 6 = dos columnas de 3, 7 = 6 + centro,
// 8 = marco sin centro, 9 = 3x3 completo. La geometría (puntitos grandes,
// columnas pegadas a los bordes) vive en style.css: centros al 16/50/84%
// de la cara y puntito del 28.5% de la cara.
// Índices 0..8 por filas: 0 sup-izq, 1 sup-centro, 2 sup-der,
// 3 med-izq, 4 centro, 5 med-der, 6 inf-izq, 7 inf-centro, 8 inf-der.
const PIP_LAYOUTS = {
  0: [],
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 3, 6, 2, 5, 8],
  7: [0, 3, 6, 2, 5, 8, 4],
  8: [0, 3, 6, 2, 5, 8, 1, 7],
  9: [0, 1, 2, 3, 4, 5, 6, 7, 8],
};
function pipFace(value) {
  const cells = Array.from({ length: 9 }, (_, i) =>
    PIP_LAYOUTS[value] && PIP_LAYOUTS[value].includes(i) ? '<span class="pip"></span>' : '<span class="pip empty"></span>').join('');
  return '<span class="face" aria-hidden="true">' + cells + '</span>';
}
function tileFacesHTML(a, b) {
  // Línea divisoria central con clavito, como en las fichas reales de Renier.
  return pipFace(a) + '<span class="sep"><span class="rivet"></span></span>' + pipFace(b);
}

// --- Cadena con posiciones calculadas (unida, giros paralelos) ---
let lastChain = [];
function layoutChain() {
  const chain = $('chain'); if (!chain) return;
  chain.innerHTML = '';
  if (!lastChain.length) { chain.style.height = ''; return; }
  const cs = getComputedStyle(document.documentElement);
  const L = parseFloat(cs.getPropertyValue('--tileL')) || 64; // largo de ficha acostada
  const T = parseFloat(cs.getPropertyValue('--tileT')) || 34; // grosor
  const W = Math.max(chain.clientWidth || 320, L * 3);
  const rowH = L + 10; // alto de fila: cabe el doble atravesado
  let row = 0, dir = 1, x = 0; // dir 1: izquierda→derecha; -1: regreso paralelo
  const pos = [];
  lastChain.forEach((c) => {
    const dbl = c.tile[0] === c.tile[1];
    const w = dbl ? T : L;
    if (x + w > W && x > 0) { row++; dir = -dir; x = 0; }
    const px = dir === 1 ? x : W - x - w;
    const py = row * rowH + (dbl ? (rowH - L) / 2 : (rowH - T) / 2);
    pos.push({ c, dbl, px, py, dir });
    x += w; // unida extremo con extremo: sin hueco
  });
  chain.style.height = ((row + 1) * rowH) + 'px';
  pos.forEach(({ c, dbl, px, py, dir }) => {
    const t = document.createElement('div');
    t.className = dbl ? 'tile double' : 'tile horiz' + (dir === -1 ? ' rev' : '');
    t.style.left = px + 'px'; t.style.top = py + 'px';
    t.setAttribute('aria-label', 'Ficha ' + c.placed[0] + '-' + c.placed[1]);
    // En filas de regreso la ficha se lee al revés: la cara que toca a la
    // anterior queda pegada a ella.
    t.innerHTML = (!dbl && dir === -1) ? tileFacesHTML(c.placed[1], c.placed[0]) : tileFacesHTML(c.placed[0], c.placed[1]);
    chain.appendChild(t);
  });
}
window.addEventListener('resize', layoutChain);

// Horizontal obligatorio en móvil: aviso en vertical y mesa girada por CSS si el contenedor no gira.
function checkOrientation() {
  const portrait = window.matchMedia('(orientation: portrait)').matches && window.innerWidth <= 900;
  const inTable = !$('table').classList.contains('hidden');
  $('rotateNotice').classList.toggle('hidden', !(portrait && inTable && !document.body.classList.contains('girado')));
  if (!portrait) document.body.classList.remove('girado');
}
$('giradoBtn').onclick = () => { document.body.classList.add('girado'); $('rotateNotice').classList.add('hidden'); setTimeout(layoutChain, 60); };
window.addEventListener('resize', checkOrientation);
window.addEventListener('orientationchange', () => setTimeout(checkOrientation, 80));
// Chat colapsable para que no robe pantalla en horizontal.
$('chatToggle').onclick = () => {
  const c = $('chatBox').classList.toggle('collapsed');
  $('chatToggle').textContent = c ? 'Mostrar' : 'Ocultar';
};
if (window.matchMedia('(orientation: landscape) and (max-height: 520px)').matches) {
  $('chatBox').classList.add('collapsed'); $('chatToggle').textContent = 'Mostrar';
}

function me() { return state && state.players.find((p) => p.id === state.you); }
function seatName(seat) { const p = state.players.find((x) => x.seat === seat); return p ? p.name : 'Asiento ' + seat; }

function render() {
  if (!state) return;
  $('home').classList.add('hidden');
  $('chatBox').classList.remove('hidden');
  const inLobby = state.phase === 'lobby';
  $('lobby').classList.toggle('hidden', !inLobby);
  $('table').classList.toggle('hidden', inLobby);
  if (inLobby) renderLobby(); else renderTable();
  checkOrientation();
}

function renderLobby() {
  $('roomCode').textContent = state.code;
  $('shareLink').value = location.origin + location.pathname + '?sala=' + state.code;
  const mine = me();
  $('hostSettings').classList.toggle('hidden', !(mine && mine.isHost));
  const n = state.settings.mode === '1v1' ? 2 : 4;
  const seats = $('seats'); seats.innerHTML = '';
  for (let s = 0; s < n; s++) {
    const p = state.players.find((x) => x.seat === s);
    const d = document.createElement('div');
    d.className = 'seat' + (p && p.id === state.you ? ' me' : '') + (!p ? ' empty' : '');
    const sideLabel = state.settings.mode === 'parejas' ? (s % 2 === 0 ? 'Pareja A' : 'Pareja B') : '';
    d.innerHTML = '<b>Asiento ' + (s + 1) + '</b> <span class="tag">' + sideLabel + '</span><br>' +
      (p ? escapeHtml(p.name) + (p.bot ? ' 🤖' : '') + (p.isHost ? ' 👑' : '') + (p.connected ? '' : ' (desconectado)') : 'Libre — toca para sentarte');
    if (!p || (p.bot)) d.onclick = () => send({ type: 'chooseSeat', seat: s });
    seats.appendChild(d);
  }
  // Espera de jugadores: sin máquinas, la partida no arranca hasta completar humanos.
  $('sinMaquinasChk').checked = !!state.settings.sinMaquinas;
  $('botsChk').checked = !!state.settings.fillBots;
  const seatedHumans = state.players.filter((p) => !p.bot && p.seat !== null && p.seat !== undefined).length;
  const waiting = !!state.settings.sinMaquinas && seatedHumans < n;
  $('waitBox').classList.toggle('hidden', !waiting);
  if (waiting) {
    $('waitText').textContent = state.settings.mode === '1v1'
      ? 'Esperando a tu rival… comparte el enlace de la sala'
      : 'Esperando jugadores… comparte el enlace de la sala (faltan ' + (n - seatedHumans) + ')';
  }
  $('startBtn').disabled = waiting;
  $('startBtn').textContent = waiting ? 'Esperando jugadores…' : '¡A jugar!';
  const specs = state.players.filter((p) => p.spectator && !p.bot);
  $('lobbyHint').textContent = (state.settings.campeones ? 'Mesa de los Campeones a 100. ' : '') +
    (specs.length ? 'En la grada: ' + specs.map((p) => p.name).join(', ') : 'Comparte el código y a jugar.') +
    (mine && mine.isHost ? ' Toca un asiento libre para elegir tu pareja.' : ' El anfitrión empieza la partida.');
}

function sideLabel(seat) {
  if (!state) return '';
  if (state.settings.mode === 'parejas') return seat % 2 === 0 ? 'Pareja A' : 'Pareja B';
  return seatName(seat);
}

function renderTable() {
  const m = state.match; if (!m) return;
  const mine = me();
  // Contador simple con los puntos de todos.
  const ss = m.sideScores || {};
  $('scorebar').textContent = Object.keys(ss).map((sd) => {
    const names = state.settings.mode === 'parejas' ? (sd === '0' ? 'Pareja A' : 'Pareja B') : seatName(Number(sd));
    return names + ' ' + ss[sd];
  }).join(' · ') + ' · meta ' + m.target + (m.dataDoble ? ' · ¡DATA DOBLE!' : '');
  // Contrarios: dorsos con bandera y cantidad.
  const opp = $('opponents'); opp.innerHTML = '';
  state.players.filter((p) => p.seat !== null && p.seat !== undefined && (!mine || p.id !== mine.id)).forEach((p) => {
    const d = document.createElement('div');
    d.className = 'opp' + (m.turn === p.seat ? ' turn' : '');
    const backs = Array.from({ length: p.tileCount || 0 }, () => '<span class="back"></span>').join('');
    d.innerHTML = '<b>' + escapeHtml(p.name) + '</b>' + (p.bot ? ' 🤖' : '') + '<br>' + (p.tileCount ?? '') + ' fichas<div class="backs">' + backs + '</div>';
    opp.appendChild(d);
  });
  // Cadena recta y unida extremo con extremo, con giros paralelos al llegar
  // al extremo. Posiciones calculadas: sin huecos ni solapes; los dobles van
  // atravesados y centrados sobre la línea, tocando a sus vecinas por el centro.
  lastChain = m.chain;
  layoutChain();
  if (!m.chain.length) $('chain').textContent = 'La mesa espera la salida…';
  const myTurn = mine && mine.seat !== null && mine.seat !== undefined && m.turn === mine.seat && state.phase === 'playing';
  $('turnInfo').textContent = state.phase === 'saleTu' ? '«Sale tú»: el bando ganador elige quién sale…' :
    state.phase === 'handEnd' ? handEndText(m) :
    state.phase === 'matchEnd' ? 'Fin del partido' :
    myTurn ? '¡Tu turno!' + (m.forcedTile ? ' Sales con el doble más alto.' : '') : 'Turno de ' + seatName(m.turn);
  $('passBtn').disabled = !myTurn;
  const canSwap = mine && m.swapOffer && m.swapOffer.includes(mine.seat);
  $('swapBtn').classList.toggle('hidden', !canSwap);
  renderHand();
  // «Sale tú»
  const st = $('saleTu');
  if (state.phase === 'saleTu' && m.saleTu) {
    st.classList.remove('hidden');
    const btns = $('saleTuBtns'); btns.innerHTML = '';
    if (mine && m.saleTu.chooserSeat === mine.seat) {
      m.saleTu.options.forEach((seat) => {
        const b = document.createElement('button');
        b.textContent = seat === mine.seat ? 'Salgo yo' : 'Sale ' + seatName(seat);
        b.onclick = () => send({ type: 'saleTu', seat });
        btns.appendChild(b);
      });
    } else btns.textContent = seatName(m.saleTu.chooserSeat) + ' está eligiendo…';
  } else st.classList.add('hidden');
  // Resultado y análisis
  const rb = $('resultBox');
  if (state.phase === 'matchEnd' && m.result) {
    rb.classList.remove('hidden');
    rb.innerHTML = resultHtml(m);
    const rem = document.createElement('button');
    rem.className = 'big'; rem.textContent = state.settings.campeones ? 'Seguir en la Mesa de los Campeones' : '🔁 Revancha';
    rem.onclick = () => send({ type: 'rematch' });
    rb.appendChild(rem);
  } else rb.classList.add('hidden');
}

function handEndText(m) {
  const e = m.lastEvent || {};
  if (e.type === 'tie') return 'Empate en la tranca: la siguiente data cuenta doble.';
  if (e.kind === 'domino') return '¡Dominó' + (e.capicua ? ' y CAPICÚA (cuenta doble)' : '') + '! ' + sideLabel(e.winnerSeat) + ' suma ' + e.points + '.';
  return (e.tranque ? '¡TRANQUE!' : '¡Cierre!') + ' ' + sideLabel(e.winnerSeat) + ' suma ' + e.points + ' (los tantos de los perdedores).';
}

function resultHtml(m) {
  const r = m.result;
  let h = '<h3>🏆 Ganó ' + (state.settings.mode === 'parejas' ? (r.winnerSide === '0' ? 'la Pareja A' : 'la Pareja B') : seatName(Number(r.winnerSide))) + '</h3>';
  if (r.pollonaSides.length) h += '<p>🐔 <b>¡POLLONA!</b> Cuenta como dos partidas ganadas.</p>';
  if (r.zapatoSides.length) h += '<p>🥾 <b>¡ZAPATO!</b> Solo sumaron en una mano.</p>';
  if (r.culillo) h += '<p>📈 <b>¡CULILLO!</b> Estaban a ' + r.culillo.needed + ' tantos de ganar y les remontaron.</p>';
  h += '<table><tr><th>Mano</th><th>Ganó</th><th>Puntos</th><th>Nota</th></tr>';
  m.handHistory.forEach((x) => {
    h += '<tr><td>' + x.hand + '</td><td>' + (x.winSide === null ? 'Empate' : sideLabel(x.winnerSeat ?? x.winSide)) + '</td><td>' + x.points + '</td><td>' +
      (x.capicua ? 'Capicúa ×2' : x.tranque ? 'Tranque' : x.kind === 'blocked' ? 'Cierre' : x.dataDoble ? 'Data doble' : '') + '</td></tr>';
  });
  h += '</table>';
  return h;
}

function renderHand() {
  const m = state.match; const mine = me();
  const wrap = $('myHand'); wrap.innerHTML = '';
  $('endL').classList.add('hidden'); $('endR').classList.add('hidden');
  if (!m || !m.yourHand) return;
  // Orden propio (arrastrar para organizar); se respeta entre renders.
  const ids = m.yourHand.map((t) => t[0] + '-' + t[1]);
  handOrder = handOrder.filter((id) => ids.includes(id));
  ids.forEach((id) => { if (!handOrder.includes(id)) handOrder.push(id); });
  handOrder.forEach((id) => {
    const t = m.yourHand.find((x) => x[0] + '-' + x[1] === id);
    const d = document.createElement('div');
    d.className = 'tile' + (selectedTile === id ? ' selected' : '');
    d.draggable = true; d.dataset.id = id;
    const a = flipped[id] ? t[1] : t[0], b = flipped[id] ? t[0] : t[1];
    d.setAttribute('aria-label', 'Ficha ' + a + '-' + b);
    d.innerHTML = tileFacesHTML(a, b) + (rotateMode ? '<span class="flipBadge">↻</span>' : '');
    d.onclick = () => onTileClick(id, t);
    d.ondragstart = (e) => e.dataTransfer.setData('text/plain', id);
    d.ondragover = (e) => e.preventDefault();
    d.ondrop = (e) => {
      e.preventDefault();
      const from = e.dataTransfer.getData('text/plain');
      const i1 = handOrder.indexOf(from), i2 = handOrder.indexOf(id);
      handOrder.splice(i2, 0, handOrder.splice(i1, 1)[0]);
      renderHand();
    };
    wrap.appendChild(d);
  });
}

function onTileClick(id, t) {
  if (rotateMode) { flipped[id] = !flipped[id]; renderHand(); return; }
  const m = state.match; const mine = me();
  if (!mine || m.turn !== mine.seat || state.phase !== 'playing') return;
  selectedTile = id;
  renderHand();
  if (!m.ends) { playSelected('L'); return; }
  const fitsL = t[0] === m.ends[0] || t[1] === m.ends[0];
  const fitsR = t[0] === m.ends[1] || t[1] === m.ends[1];
  if (fitsL && fitsR) {
    // La elección de lado se indica en las fichas de la mesa.
    $('endL').classList.remove('hidden'); $('endR').classList.remove('hidden');
    $('turnInfo').textContent = 'Esa ficha casa por las dos cabezas: elige en la mesa por dónde va.';
  } else if (fitsL) playSelected('L');
  else if (fitsR) playSelected('R');
  else { $('turnInfo').textContent = 'Esa ficha no casa. Piensa… o pasa si no tienes.'; selectedTile = null; renderHand(); }
}
function playSelected(end) {
  if (!selectedTile) return;
  send({ type: 'play', tileId: selectedTile, end });
  selectedTile = null;
  $('endL').classList.add('hidden'); $('endR').classList.add('hidden');
}

// ---------- Sonidos (WebAudio) ----------
function ac() { if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); return audioCtx; }
// Desbloquea el audio con el primer toque: así se oyen también los pases del rival.
window.addEventListener('pointerdown', () => { try { ac(); } catch (e) {} }, { once: false });
function tone(freq, t0, dur, type = 'sine', vol = 0.15) {
  const ctx = ac(); const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g).connect(ctx.destination); o.start(t0); o.stop(t0 + dur);
}
function noiseHit(t0, dur, freq, vol) {
  const ctx = ac(); const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate); const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(ctx.destination); src.start(t0);
}
function playSound(kind) {
  try {
    const ctx = ac(); const t = ctx.currentTime + 0.02;
    if (kind === 'toc') { noiseHit(t, 0.07, 900, 0.6); tone(190, t, 0.08, 'sine', 0.25); }
    if (kind === 'toctoc') {
      // «Toc toc»: dos golpes secos de nudillos en la mesa.
      [0, 0.19].forEach((dt) => { noiseHit(t + dt, 0.07, 750, 0.85); tone(165, t + dt, 0.09, 'sine', 0.4); });
    }
    if (kind === 'capicua') { [523, 659, 784, 1046].forEach((f, i) => tone(f, t + i * 0.1, 0.25, 'triangle', 0.2)); }
    if (kind === 'cierre' || kind === 'tranque') { tone(392, t, 0.2, 'triangle', 0.2); tone(330, t + 0.15, 0.3, 'triangle', 0.2); }
    if (kind === 'taconeo') { [0, .14, .28, .42, .6, .78].forEach((dt, i) => noiseHit(t + dt, 0.06, i % 2 ? 1800 : 1200, 0.6)); }
    if (kind === 'victoria') {
      // Trompetas cubanas (fraseo son) + claves 3-2 + timbales + maracas.
      const notes = [523, 659, 784, 659, 880, 784, 1046, 880, 784, 659, 523];
      notes.forEach((f, i) => tone(f, t + i * 0.16, 0.22, 'sawtooth', 0.08));
      const clave = [0, .33, .66, 1.16, 1.49, 2.16, 2.49, 2.82, 3.32, 3.65];
      clave.forEach((dt) => noiseHit(t + dt, 0.05, 2600, 0.35));
      for (let i = 0; i < 16; i++) noiseHit(t + i * 0.22, 0.04, 6000, 0.12); // maracas
      [0, .44, .88, 1.32, 1.76, 2.2, 2.64, 3.08].forEach((dt, i) => noiseHit(t + dt, 0.09, i % 2 ? 500 : 380, 0.3)); // timbales
      for (let i = 0; i < 6; i++) noiseHit(t + 3.3 + i * 0.05, 0.05, 700, 0.25); // redoble
    }
  } catch (e) { /* sin audio */ }
}

// ---------- Celebraciones ----------
function celebrate(kind, marks) {
  const c = $('celebration');
  const mine = me();
  let html = '';
  if (kind === 'pollona') {
    html = '<div class="hen">🐔</div><div class="bigText">¡POLLONA!</div><p>¡Kikirikí! Cuenta como dos partidas ganadas.</p>';
    const a = $('kikiriki'); a.currentTime = 0; a.volume = 0.85; a.play().catch(() => {});
  } else if (kind === 'zapato') {
    html = '<div class="boot">🥾</div><div class="bigText">¡ZAPATO!</div><p>Solo sumaron en una mano… ¡y la bota se marca su taconeo!</p>';
    setTimeout(() => playSound('taconeo'), 500);
  } else if (kind === 'culillo') {
    const iWon = marks && mine && marks.winnerSide === String(state.settings.mode === 'parejas' ? mine.seat % 2 : mine.seat);
    html = '<div class="bigText" style="background:#c0392b;border:4px solid gold;border-radius:14px;padding:18px">' + (iWon ? '¡Diste Culillo!' : '¡Te dieron Culillo!') + '</div><p>Estaban a ' + (marks && marks.culillo ? marks.culillo.needed : '?') + ' tantos de ganar y les remontaron.</p>';
    [392, 523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, ac().currentTime, 0.3, 'sawtooth', 0.1), i * 140));
  } else if (kind === 'victoria') {
    html = '<div class="confetti">🎺🥁🪇🔵⚪🔴</div><div class="bigText">¡VICTORIA!</div><p>¡Orquesta cubana para los ganadores!</p>';
    playSound('victoria');
  }
  c.innerHTML = html + '<button onclick="document.getElementById(\'celebration\').classList.add(\'hidden\')">Seguir</button>';
  c.classList.remove('hidden');
  setTimeout(() => c.classList.add('hidden'), 7000);
}

function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
