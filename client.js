// Cliente del dominó cubano multijugador (sin frameworks).
const $ = (id) => document.getElementById(id);

// Tapete de la bandera cubana: azul por defecto, se recuerda la elección.
const TAPETES_PREMIUM = { 'cuba-tropical': 100, 'la-habana': 150, leyenda: 200, 'rincon-cubano': 250, 'verde-capitolio': 300, 'bandera-azul': 350, 'atardecer-morro': 400, 'verde-palmeras': 450, 'bandera-gala': 500, 'madera-habana': 550 };
const TAPETE_NOMBRES = i18nMap({ 'cuba-tropical': 'k0001', 'la-habana': 'k0002', leyenda: 'k0003', 'rincon-cubano': 'k0004', 'verde-capitolio': 'k0005', 'bandera-azul': 'k0006', 'atardecer-morro': 'k0007', 'verde-palmeras': 'k1477', 'bandera-gala': 'k1478', 'madera-habana': 'k1479' });
function tapeteOwned(id) {
  return !(id in TAPETES_PREMIUM) || ((typeof pulla !== 'undefined' && pulla && pulla.tapetes && pulla.tapetes.owned) || []).includes(id);
}
// Renier (2026-12-28): «Guardalos sólo en la tienda, ahí no
// tienen sentido». Los tapetes premium viven solo en la Tienda
// (comprar y «Usar este tapete»); en el inicio quedan Azul,
// Rojo y Blanco. Si el tapete puesto ya no es tuyo, vuelta a azul.
function refreshTapeteLocks() {
  if (myTapete in TAPETES_PREMIUM && !tapeteOwned(myTapete)) applyTapete('azul'); else paintTapete();
}
let myTapete = 'azul'; let roomTapete = null;
// Renier (2026-12-30, foto en partida contra Bea): «aquí no deja
// cambiar a rojo o blanco». Era el tapete premium del anfitrión:
// paintTapete lo pintaba siempre encima de tu elección, así que
// tocar Azul/Rojo/Blanco en partida no cambiaba nada en tu
// pantalla. Ahora tu toque explícito manda en TU pantalla en esa
// sala; el premium del anfitrión sigue viéndose pa' los demás
// («para que se antojen») y al entrar en otra sala vuelve a
// mandar hasta que toques otra vez.
let tapeteSalaCodigo = null; let tapetePersonalSala = null;
function tapetePersonalActivo() { return !!(tapetePersonalSala && tapeteSalaCodigo && tapetePersonalSala === tapeteSalaCodigo); }
// Sello «Edición Tester» (Renier, 2026-12-27): solo en el tapete
// de regalo ya elegido por un Socio Fundador, visible en la mesa
// pa' toda la sala y en su tarjeta de la Tienda. El comprado
// normal no lo lleva.
let roomTapeteEdicionTester = false; let myTapeteEdicionTester = null;
function paintTapete() {
  const personal = tapetePersonalActivo();
  const t = personal ? myTapete : (roomTapete || myTapete);
  document.body.dataset.tapete = t;
  document.querySelectorAll('.tapeteBtn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tapete === myTapete)));
  const sello = document.getElementById('edicionTesterSello');
  if (sello) {
    const conSello = (!personal && roomTapete) ? roomTapeteEdicionTester : (myTapeteEdicionTester && myTapeteEdicionTester === t);
    sello.classList.toggle('hidden', !conSello);
  }
  const aviso = document.getElementById('tapeteAviso');
  if (aviso) {
    if (!personal && roomTapete && roomTapete !== myTapete) { aviso.textContent = tx('k0008',{p0:((TAPETE_NOMBRES[roomTapete] || roomTapete))}); aviso.classList.remove('hidden'); }
    else aviso.classList.add('hidden');
  }
}
function applyTapete(name, explicito) {
  const t = ['azul', 'rojo', 'blanco', 'cuba-tropical', 'la-habana', 'leyenda', 'rincon-cubano', 'verde-capitolio', 'bandera-azul', 'atardecer-morro', 'verde-palmeras', 'bandera-gala', 'madera-habana'].includes(name) ? name : 'azul';
  myTapete = t;
  localStorage.setItem('dominoTapete', t);
  if (explicito) {
    // Toque tuyo (Azul/Rojo/Blanco arriba o «Usar este tapete» en
    // la Tienda): en esta sala manda tu elección en tu pantalla,
    // también en mitad de la partida. Se recuerda en la pestaña
    // pa' que una recarga en la misma sala no te lo quite.
    tapetePersonalSala = tapeteSalaCodigo;
    try { if (tapetePersonalSala) sessionStorage.setItem('dominoTapetePersonalSala', tapetePersonalSala); else sessionStorage.removeItem('dominoTapetePersonalSala'); } catch (e) { /* sin sessionStorage: vale igual en memoria */ }
  }
  paintTapete();
  try { send({ type: 'setTapete', tapete: t }); } catch (e) { /* aún sin conexión: se manda al entrar */ }
}
applyTapete(localStorage.getItem('dominoTapete') || 'azul');
document.querySelectorAll('.tapeteBtn').forEach((b) => { b.onclick = () => applyTapete(b.dataset.tapete, true); });
const token = localStorage.getItem('dominoToken') || ('t' + Math.random().toString(36).slice(2) + Date.now());
localStorage.setItem('dominoToken', token);
// La Pulla (Renier, 2026-12-21): moneda de la casa sin valor
// monetario. Tu identificador estable guarda tu cartera en el
// servidor; la copia de respaldo vive en este navegador por si el
// servidor pierde su disco (Render Free).
let pid = localStorage.getItem('dominoPid') || ('p' + Math.random().toString(36).slice(2) + Date.now().toString(36));
localStorage.setItem('dominoPid', pid);
function pullaBackup() { try { return JSON.parse(localStorage.getItem('dominoPulla') || 'null'); } catch (e) { return null; } }
// Sala general: pedir mi cartera y el ranking de la mesa sin entrar
// en ninguna sala, para ver la tabla en la pantalla inicial.
function identityPayload() {
  const input = document.getElementById('name');
  return { name: (input && input.value.trim()) || localStorage.getItem('dominoName') || '', token, pid, pullaBackup: pullaBackup(), avatar: myAvatar };
}
function sendHello() { send({ type: 'hello', ...identityPayload() }); }
// Foto de perfil de cada jugador (Renier, 2026-12-23): cada cual pone
// la suya desde su aparato; queda guardada en su localStorage
// (recortada a 128x128) y viaja al crear/entrar a la sala, para que
// todos en la mesa vean la foto de cada cual junto a su nombre. Sin
// cuentas: la foto solo se comparte con la mesa donde juegas.
let myAvatar = null;
try {
  const guardada = localStorage.getItem('dominoFotoPerfil');
  if (guardada && /^data:image\/(jpeg|png|webp);base64,/.test(guardada) && guardada.length <= 60000) myAvatar = guardada;
} catch (e) { /* sin foto */ }
// Círculo de perfil: su foto si la tiene; si no, su inicial sobre los
// colores de la bandera. Las máquinas van siempre con su inicial.
// Marcos de avatar por Pullas (Renier, 2026-12-27): se equipan en
// la Tienda y se ven en la sala de espera y Mi Dominó, nunca en la
// mesa ni en el ranking.
const MARCO_BADGES = { dorado: '✨', laurel: '🌿', bandera: '🇨🇺', fuego: '🔥', corona: '👑' };
function myMarco() { return (typeof pulla !== 'undefined' && pulla && pulla.marcos && pulla.marcos.selected) || null; }
function avatarHTML(p) {
  const nombre = (p && p.name) || tx('k0009');
  const foto = p && !p.bot && typeof p.avatar === 'string' &&
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(p.avatar) && p.avatar.length <= 60000
    ? p.avatar : null;
  const marco = p && !p.bot && MARCO_BADGES[p.frame] ? p.frame : null;
  const cls = marco ? ' marco marco-' + marco : '';
  const badge = marco ? '<span class="marcoBadge" aria-hidden="true">' + MARCO_BADGES[marco] + '</span>' : '';
  if (foto) return '<span class="avatar' + cls + '"><img src="' + foto + '" alt="">' + badge + '</span>';
  const inicial = (nombre.trim().charAt(0) || 'J').toUpperCase();
  return '<span class="avatar avatarInicial' + cls + '" aria-hidden="true">' + escapeHtml(inicial) + badge + '</span>';
}
let pulla = null; // cartera que manda el servidor
let pullaAutoShown = false;
const RACK_NAMES = i18nMap({ madera: 'k0010', zinc: 'k0011', plata: 'k0012', oro: 'k0013', marmol: 'k0014' });
let ws, state = null, myId = null, handOrder = [], flipped = {}, selectedTile = null, rotateMode = false, audioCtx = null;
let pendingSettings = null; // ajuste tocado sin socket vivo: se reenvía al reincorporarse, no se pierde en silencio
// Elección de lado pendiente (ficha que casa por las dos cabezas):
// se guarda para que ningún render la borre. Antes renderHand()
// escondía los botones «aquí» en cada estado nuevo (una broma, un
// letrero) y Renier se quedaba con la ficha marcada, sin botones
// que tocar y el reloj corriendo hasta 0 (2026-12-22).
let pendingSide = null; // { tileId, ends: ['L','R'] }

// --- DOMINO-ANDROID-APP: servidor fijo y puentes nativos (app Android) ---
const SERVIDOR = 'domino-cubano-lhuq.onrender.com';
const ES_APP = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const HOST_LOCAL = ES_APP || !location.host || location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.protocol === 'file:' || location.protocol === 'capacitor:';
function capPlugin(n) { return ES_APP && window.Capacitor.Plugins ? window.Capacitor.Plugins[n] : null; }
function vibrar(ms) { try { const H = capPlugin('Haptics'); if (H) H.vibrate({ duration: ms }); else if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* sin vibración */ } }
let eraMiTurno = false;
let tasajoRobos = 0;
let shownJokes = {}; // bromas ya anunciadas en este partido (tipo -> secuencia), para que cada una salga una sola vez
const announcedJokes = new Set(); // claves únicas ya anunciadas: partido|mano|broma|secuencia
let announcedRoom = null;
// Frases del tranque/cierre (Renier, 2026-12-22, 2026-12-23 y
// siete nuevas el 2026-12-25): al cerrarse la data (también en
// empate) sale una de la baraja sin reposición del servidor
// (Renier, 2026-12-26: todas las frases en baraja, que no se
// repitan); el servidor manda el índice en ej.level y letrero y
// nota del conteo usan esta misma función con el mismo ej, así
// muestran la misma frase en esa data. El seq queda de respaldo
// para datos viejos sin level.
const FRASES_CIERRE = i18nList(['k1400','k0016','k0017','k0018','k0019','k0020','k0021','k0022','k0023','k0024','k0025','k0026','k0027','k0028','k0029','k0030']);
const FRASES_TRANQUE = FRASES_CIERRE;
function fraseTranque(ej) {
  if (ej && Number.isInteger(ej.level)) {
    return FRASES_TRANQUE[((ej.level % FRASES_TRANQUE.length) + FRASES_TRANQUE.length) % FRASES_TRANQUE.length];
  }
  const n = Number(ej && ej.seq) || 1;
  return FRASES_TRANQUE[((n - 1) % FRASES_TRANQUE.length + FRASES_TRANQUE.length) % FRASES_TRANQUE.length];
}
const CLIENT_BUILD = '2027-01-01-88';
// Sonidos de interfaz (Renier, 2026-12-26): estado de conexión para
// que el tono grave suene una sola vez por caída y las dos notas
// positivas solo al recuperarse tras una caída real, no al entrar.
let uiHadConnected = false;
let uiConnectionDown = false;
let uiLastJoinedCode = null;
if (ES_APP) {
  try { const sb = capPlugin('StatusBar'); if (sb) sb.hide(); } catch (e) { /* sigue */ }
  try { const so = capPlugin('ScreenOrientation'); if (so) so.lock({ orientation: 'landscape' }); } catch (e) { /* el aviso CSS de giro queda de respaldo */ }
  window.addEventListener('load', () => { try { const sp = capPlugin('SplashScreen'); if (sp) setTimeout(() => sp.hide(), 400); } catch (e) { /* sigue */ } });
}
window.addEventListener('offline', () => { $('conn').textContent = tx('k0031'); noteConnectionDown(); });
window.addEventListener('online', () => { if (!ws || ws.readyState !== 1) connect(); });
// --- fin DOMINO-ANDROID-APP ---

// --- DOMINO-ANDROID-APP-2: privacidad fuera de la mesa (solo app) ---
// En la app, el enlace de privacidad/normas se abre en el navegador del
// móvil para no tapar ni reiniciar la partida en curso.
if (ES_APP) {
  document.addEventListener('click', (ev) => {
    const a = ev.target.closest && ev.target.closest('a[href$="privacidad.html"]');
    if (!a) return;
    ev.preventDefault();
    const url = 'https://' + SERVIDOR + '/privacidad.html';
    const B = capPlugin('Browser');
    if (B) B.open({ url }); else window.open(url, '_blank');
  });
}
// --- fin DOMINO-ANDROID-APP-2 ---

// ¿Quiero volver a mi sala al conectar? Sí mientras no salga a
// propósito con «Salir» ni la sala haya dejado de existir.
let wantRejoin = !!localStorage.getItem('dominoRoom');
// Último intento de entrar a una sala: si fue automático al abrir y la
// sala ya no existe, se limpia en silencio (Renier, 2026-12-23: al abrir
// la app saltaba el aviso del navegador por una sala vieja). El aviso
// solo sale, dentro de la app, si el código se escribió a mano.
let intentoJoin = null;
let lastMsgAt = Date.now();
let reconnectTimer = null;
function scheduleReconnect(ms) {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => { reconnectTimer = null; connect(); }, ms);
}
function connect() {
  // En la app (Capacitor/file/localhost) no hay host web: se conecta al
  // servidor público de Render. En la web se usa el host actual, como siempre.
  if (ws && (ws.readyState === 0 || ws.readyState === 1)) return; // ya hay socket vivo
  const url = HOST_LOCAL ? 'wss://' + SERVIDOR : (location.protocol === 'https:' ? 'wss' : 'ws') + '://' + location.host;
  if (navigator.onLine === false) { $('conn').textContent = tx('k0031'); scheduleReconnect(3000); return; }
  $('conn').textContent = 'conectando…';
  const sock = new WebSocket(url);
  ws = sock;
  lastMsgAt = Date.now();
  const despertar = setTimeout(() => { if (ws === sock && sock.readyState !== 1) $('conn').textContent = tx('k0032'); }, 4000);
  sock.onopen = () => {
    if (ws !== sock) return;
    lastMsgAt = Date.now();
    clearTimeout(despertar); $('conn').textContent = tx('k1446');
    if (uiHadConnected && uiConnectionDown) uiSound('reconnected');
    uiHadConnected = true; uiConnectionDown = false;
    const sala = new URLSearchParams(location.search).get('sala');
    if (sala) $('code').value = sala.toUpperCase();
    // Reincorporación automática (Renier, 2026-12-21): si saliste sin
    // querer con el móvil, al volver la app te sienta otra vez en tu
    // partida con tu mismo asiento y tu mano, sin teclear el código.
    const guardada = (sala ? sala.toUpperCase() : localStorage.getItem('dominoRoom')) || '';
    const nombre = localStorage.getItem('dominoName') || '';
    if (guardada && nombre && localStorage.getItem('dominoNormas') === '1' && wantRejoin) {
      $('code').value = guardada;
      intentoJoin = { origen: 'auto', codigo: guardada };
      send({ type: 'join', code: guardada, name: nombre, token, pid, pullaBackup: pullaBackup(), avatar: myAvatar });
    } else sendHello();
  };
  sock.onclose = () => {
    if (ws !== sock) return; // cierre de un socket ya sustituido: no reconectar otra vez
    ws = null;
    intentoJoin = null; clearTimeout(despertar);
    $('conn').textContent = navigator.onLine === false ? tx('k0031') : tx('k0033');
    noteConnectionDown();
    scheduleReconnect(1500);
  };
  sock.onmessage = (ev) => {
    if (ws !== sock) return;
    lastMsgAt = Date.now();
    let msg;
    try { msg = JSON.parse(ev.data); } catch (e) { return; }
    if (msg.text && msg.text.__i18n) msg.textKey = msg.text.__i18n;
    msg = i18nResolve(msg); // textos del servidor: clave+parámetros, se leen en mi idioma
    // Versión vieja en esta pestaña/app: recarga sola una vez, también
    // en la sala general (antes solo al recibir el estado en una sala,
    // y un client.js viejo de caché se quedaba en la pantalla inicial).
    if (msg.build && msg.build !== CLIENT_BUILD && !sessionStorage.getItem('build-' + msg.build)) {
      sessionStorage.setItem('build-' + msg.build, '1');
      location.reload();
      return;
    }
    // Latido del servidor: responder y dar la conexión por viva.
    if (msg.type === 'ping') { send({ type: 'pong' }); return; }
    if (msg.type === 'joined') { myId = msg.id; wantRejoin = true; intentoJoin = null; $('homeErr').textContent = ''; localStorage.setItem('dominoRoom', msg.code); if (uiLastJoinedCode !== msg.code) { uiLastJoinedCode = msg.code; uiSound('openRoom'); } send({ type: 'setTapete', tapete: myTapete }); if (pendingSettings) { const ps = pendingSettings; pendingSettings = null; send(ps); } }
    if (msg.type === 'state') {
      state = msg;
      tapeteSalaCodigo = msg.code || null;
      // Tu toque personal vale solo en la sala donde tocaste: en
      // otra sala vuelve a mandar el premium del anfitrión.
      try { if (!tapetePersonalSala && sessionStorage.getItem('dominoTapetePersonalSala') === tapeteSalaCodigo) tapetePersonalSala = tapeteSalaCodigo; } catch (e) { /* idem */ }
      if (tapetePersonalSala && tapetePersonalSala !== tapeteSalaCodigo) { tapetePersonalSala = null; try { sessionStorage.removeItem('dominoTapetePersonalSala'); } catch (e) { /* idem */ } }
      roomTapete = msg.hostTapete && msg.hostTapete.id !== myTapete ? msg.hostTapete.id : (msg.hostTapete ? msg.hostTapete.id : null);
      roomTapeteEdicionTester = !!(msg.hostTapete && msg.hostTapete.edicionTester);
      paintTapete();
      render(); updateMusic(); flushPullaTiempo(); maybeShowSocioAviso();
    }
    if (msg.type === 'error') {
      const intento = intentoJoin; intentoJoin = null;
      const salaMuerta = msg.code === 'sala-no-existe' || /no existe/i.test(msg.message || '');
      if (salaMuerta) {
        // La sala guardada ya no existe: no insistir en volver a ella.
        wantRejoin = false; localStorage.removeItem('dominoRoom');
        if (intento && intento.origen === 'auto') {
          // Al abrir/reconectar: silencio, casilla limpia y a la sala
          // general. Nada de alert() del navegador.
          if ($('code').value.trim().toUpperCase() === intento.codigo) $('code').value = '';
          $('homeErr').textContent = '';
          // Sala guardada muerta tras una subida: pedir igual mi
          // cartera, que si no ni correo ni distintivo llegan
          // (Renier, 2026-12-30: a su hija no le llegó el correo).
          sendHello();
          return;
        }
      }
      // Código escrito a mano (u otro error): aviso bonito dentro de la
      // app, nunca alert() del navegador.
      $('homeErr').textContent = msg.message;
      if (state) pullaToast(msg.message);
      else if (salaMuerta) sendHello();
    }
    if (msg.type === 'waiting') render();
    if (msg.type === 'chat') addChatMsg(msg);
    if (msg.type === 'campeonesReplay' && msg.replay) openReplay(msg.replay, null);
    if (msg.type === 'chatNotice') { addChat('🛡️ ' + msg.text); if (!$('home').classList.contains('hidden')) pullaToast(msg.text); }
    if (msg.type === 'rematchProposalNotice') { pullaToast(msg.text); vibrar(200); try { uiSound('msgIn'); } catch (e) {} }
    if (msg.type === 'matchCancelled') pullaToast(tx('k0034'));
    if (msg.type === 'roomClosed') { exitToHome(); $('homeErr').textContent = (msg.byName || tx('k0035')) + tx('k0036'); }
    if (msg.type === 'sound') playSound(msg.sound);
    if (msg.type === 'celebrate') celebrate(msg.kind, msg.marks, msg.youWon, msg);
    if (msg.type === 'pulla') {
      // Cuenta unificada: si el servidor me pasa a la cuenta unida,
      // este aparato adopta su identidad y su nombre (Master K).
      if (msg.pid && msg.pid !== pid) {
        pid = msg.pid;
        try { localStorage.setItem('dominoPid', pid); if (msg.name) localStorage.setItem('dominoName', msg.name); } catch (e) {}
        if (msg.name) { $('name').value = msg.name; recordarNick(msg.name); }
      }
      pulla = msg; try { localStorage.setItem('dominoPulla', JSON.stringify(msg.backup || {})); } catch (e) {} renderPulla(); socioEleccionConfirmada(); maybeShowSocioAviso(); maybeAutoPulla();
    }
    if (msg.type === 'mergePreviewResult') confirmMerge(msg);
    if (msg.type === 'mergeResult') applyMergeResult(msg);
    if (msg.type === 'mergeNotice') { pullaToast(msg.text); vibrar(200); }
    if (msg.type === 'recoverResult') applyRecovered(msg);
    if (msg.type === 'pullaReward') showPullaReward(msg);
    if (msg.type === 'presence') renderPresence(msg);
    if (msg.type === 'challengeInvite') showChallengeInvite(msg);
    if (msg.type === 'challengeSent') pullaToast(tx('k0037',{p0:(msg.toName)}));
    if (msg.type === 'challengeNotice') pullaToast(msg.text);
    if (msg.type === 'challengeDone') hideChallengeInvite(msg.id);
    if (msg.type === 'randomChallengeStatus') {
      nuevaPartidaBusqueda = msg.active ? { state: msg.state, toName: msg.toName || '' } : null;
      renderNuevaPartidaBusqueda();
      if (msg.active && msg.state === 'sent' && msg.toName) pullaToast(tx('k1574', { p0: msg.toName }));
    }
    if (msg.type === 'partnerInvite') showPartnerInvite(msg);
    if (msg.type === 'partnerSent') pullaToast(tx('k0038',{p0:(msg.toName)}));
    if (msg.type === 'partnerNotice') pullaToast(msg.text);
    if (msg.type === 'partnerDone') hidePartnerInvite(msg.id);
    if (msg.type === 'friendNotice') pullaToast(msg.text);
    if (msg.type === 'mailNotice') { pullaToast(msg.text); vibrar(200); try { uiSound('msgIn'); } catch (e) {} }
    if (msg.type === 'mailResult') { const el = $('mailComposeMsg'); if (el) el.textContent = msg.text || ''; if (msg.ok) { $('mailSubject').value = ''; $('mailBody').value = ''; } pullaToast(msg.text); }
    if (msg.type === 'generalChat') addGeneralChatMsg(msg.message);
    if (msg.type === 'privateChat') { pullaToast(msg.text); vibrar(200); try { uiSound('msgIn'); } catch (e) {} }
    if (msg.type === 'generalChatNotice') { const el = $('generalChatMsg'); if (el) el.textContent = msg.text || ''; }
    if (msg.type === 'friendRequestIn') {
      pullaToast('👥 ' + msg.fromName + tx('k0039')); vibrar(200);
      try { uiSound('msgIn'); } catch (e) {}
      // Que se vea (Renier, 2026-12-29): si estás en la sala
      // general, la pantalla sube al aviso de arriba en cuanto
      // la solicitud llega pintada; en sala/mesa no se mueve nada.
      setTimeout(() => {
        const b = $('friendReqBanner');
        if (b && !b.classList.contains('hidden') && !$('home').classList.contains('hidden')) {
          b.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 400);
    }
  };
}
// Latido (Renier, 2026-12-24: «Se volvió a bloquear» en plena
// jugada): si el servidor no manda nada en 25 s (su ping va cada
// 10 s), el socket murió en silencio: se cierra y se reconecta,
// volviendo al mismo asiento y a la misma mano.
setInterval(() => {
  if (!ws || ws.readyState !== 1) return;
  if (Date.now() - lastMsgAt > 25000) {
    $('conn').textContent = tx('k0033');
    try { ws.close(); } catch (e) { ws = null; scheduleReconnect(500); }
  }
}, 5000);
function send(obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }
connect();

// Nombre obligatorio: se precarga el último usado y no se entra como «Jugador».
// Memoria de nicks (Renier, 2026-12-29: «Al poner el nombre, sería
// conveniente que tuviera memoria con los nicks»): los nicks usados
// en este aparato quedan guardados (máx. 8, el último primero) y se
// ofrecen en pastillas bajo el nombre pa' elegir sin teclear. El
// actual nunca se pierde: sigue precargado y marcado en dorado.
// Solo vive en este aparato (localStorage), nada viaja al servidor.
const NICKS_KEY = 'dominoNicks';
const NICKS_MAX = 8;
function nicksGuardados() {
  let lista = [];
  try { lista = JSON.parse(localStorage.getItem(NICKS_KEY) || '[]'); } catch (e) { lista = []; }
  if (!Array.isArray(lista)) lista = [];
  const vistos = new Set(); const limpios = [];
  for (const n of lista) {
    const nick = String(n || '').trim().slice(0, 20);
    if (!nick || vistos.has(nick.toLowerCase())) continue;
    vistos.add(nick.toLowerCase()); limpios.push(nick);
    if (limpios.length >= NICKS_MAX) break;
  }
  return limpios;
}
function guardarNicks(lista) { try { localStorage.setItem(NICKS_KEY, JSON.stringify(lista.slice(0, NICKS_MAX))); } catch (e) {} }
function recordarNick(n) {
  const nick = String(n || '').trim().slice(0, 20);
  if (!nick) return;
  const lista = [nick].concat(nicksGuardados().filter((x) => x.toLowerCase() !== nick.toLowerCase()));
  guardarNicks(lista);
  renderNickChips();
}
function olvidarNick(n) {
  guardarNicks(nicksGuardados().filter((x) => x.toLowerCase() !== String(n || '').toLowerCase()));
  renderNickChips();
}
function renderNickChips() {
  const box = $('nickChips'); if (!box) return;
  const lista = nicksGuardados();
  const actual = ($('name').value || '').trim().toLowerCase();
  box.classList.toggle('hidden', !lista.length);
  if (!lista.length) { box.innerHTML = ''; return; }
  box.innerHTML = tx('k0040',{p0:(lista.map((nick) =>
    '<span class="nickChip' + (nick.toLowerCase() === actual ? ' actual' : '') + '">' +
    tx('k1083',{p0:(escapeHtml(nick)),p1:((nick.toLowerCase() === actual)),p2:(escapeHtml(nick)),p3:(escapeHtml(nick)),p4:(escapeHtml(nick))})
  ).join(''))});
  box.querySelectorAll('.nickPick').forEach((b) => { b.onclick = () => elegirNick(b.dataset.nick); });
  box.querySelectorAll('.nickForget').forEach((b) => { b.onclick = () => olvidarNick(b.dataset.nick); });
}
function elegirNick(nick) {
  if (!nick) return;
  $('name').value = nick;
  try { localStorage.setItem('dominoName', nick); } catch (e) {}
  $('homeErr').textContent = '';
  recordarNick(nick);
  $('name').dispatchEvent(new Event('input'));
}
$('name').value = localStorage.getItem('dominoName') || '';
if ($('name').value.trim()) recordarNick($('name').value); else renderNickChips();
$('name').addEventListener('input', renderNickChips);
function myName() {
  const n = $('name').value.trim();
  if (!n) { $('homeErr').textContent = tx('k0041'); $('name').focus(); return null; }
  localStorage.setItem('dominoName', n);
  recordarNick(n);
  $('homeErr').textContent = '';
  return n;
}
let pendingEntry = null;
function withNormas(action) {
  if (localStorage.getItem('dominoNormas') === '1') { action(); return; }
  pendingEntry = action;
  $('normasBox').classList.remove('hidden');
}
$('normasAccept').onclick = () => {
  localStorage.setItem('dominoNormas', '1');
  $('normasBox').classList.add('hidden');
  if (pendingEntry) { const a = pendingEntry; pendingEntry = null; a(); }
};
$('normasCancel').onclick = () => { pendingEntry = null; $('normasBox').classList.add('hidden'); };
$('createBtn').onclick = () => { const n = myName(); if (n) withNormas(() => send({ type: 'create', name: n, token, pid, pullaBackup: pullaBackup(), avatar: myAvatar, publicChallenge: !!($('publicChallengeChk') && $('publicChallengeChk').checked) })); };
$('joinBtn').onclick = () => { const n = myName(); if (n) withNormas(() => { const codigo = $('code').value.trim().toUpperCase(); intentoJoin = { origen: 'manual', codigo }; send({ type: 'join', code: codigo, name: n, token, pid, pullaBackup: pullaBackup(), avatar: myAvatar }); }); };

// Mi círculo de perfil en la sala general, junto a mi nombre: sin foto
// sale mi inicial; tocándolo elijo foto de la galería, y con foto
// puesta ofrece cambiarla o quitarla.
function renderAvatarBtn() {
  const btn = $('avatarBtn'); if (!btn) return;
  btn.innerHTML = avatarHTML({ name: $('name').value || localStorage.getItem('dominoName') || tx('k0009'), avatar: myAvatar, bot: false, frame: myMarco() });
  btn.classList.toggle('conFoto', !!myAvatar);
  if (typeof renderMiDomino === 'function') renderMiDomino();
}
function guardarMiFoto(dataUrl) {
  myAvatar = dataUrl || null;
  try {
    if (myAvatar) localStorage.setItem('dominoFotoPerfil', myAvatar);
    else localStorage.removeItem('dominoFotoPerfil');
  } catch (e) { /* si no cabe, queda para esta visita */ }
  $('avatarMenu').classList.add('hidden');
  renderAvatarBtn();
  // Si ya estoy en una sala, los asientos ven el cambio al momento;
  // en la sala general se refresca mi cartera (la foto no va en el
  // ranking, solo en el círculo y los asientos).
  if (state) send({ type: 'avatar', avatar: myAvatar }); else sendHello();
}
$('avatarBtn').onclick = () => {
  if (myAvatar) $('avatarMenu').classList.toggle('hidden');
  else $('avatarFile').click();
};
$('avatarChangeBtn').onclick = () => { $('avatarMenu').classList.add('hidden'); $('avatarFile').click(); };
$('avatarRemoveBtn').onclick = () => guardarMiFoto(null);
$('name').addEventListener('input', renderAvatarBtn);
let helloTimer = null;
$('name').addEventListener('input', () => {
  clearTimeout(helloTimer);
  helloTimer = setTimeout(() => { if (!state) sendHello(); }, 500);
});
$('avatarFile').addEventListener('change', () => {
  const file = $('avatarFile').files && $('avatarFile').files[0];
  $('avatarFile').value = '';
  if (!file) return;
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    // Recorte cuadrado al centro, pequeña: 128x128 JPEG. Si aun así
    // pesa de más, se baja a 96 y menos calidad.
    const lado = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - lado) / 2, sy = (img.naturalHeight - lado) / 2;
    let dataUrl = null;
    for (const [size, quality] of [[128, 0.8], [96, 0.7], [64, 0.6]]) {
      const canvas = document.createElement('canvas');
      canvas.width = size; canvas.height = size;
      canvas.getContext('2d').drawImage(img, sx, sy, lado, lado, 0, 0, size, size);
      dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= 55000) break;
    }
    if (dataUrl && dataUrl.length <= 60000) guardarMiFoto(dataUrl);
    else $('homeErr').textContent = tx('k0042');
  };
  img.onerror = () => { URL.revokeObjectURL(url); $('homeErr').textContent = tx('k0042'); };
  img.src = url;
});
renderAvatarBtn();

// ---------- La Pulla: saldo, calendario, tienda y tabla de la casa ----------
// El soporte de cada contrario se ve bajo sus dorsos, con su rango.
function rackBarHTML(p) {
  if (p.bot) return '';
  const rack = p.rack || 'madera';
  return '<div class="oppRack rack-' + rack + '" title="' + escapeHtml(RACK_NAMES[rack] || RACK_NAMES.madera) + '"></div>' +
    (p.rank ? '<div class="oppRank">' + escapeHtml(p.rank) + '</div>' : '');
}
function pullaToast(text) {
  const t = $('pullaToast');
  t.textContent = text;
  t.classList.remove('hidden');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.add('hidden'), 3000); // un pelín menos (Renier, 2026-12-25)
}
// Animación «¡Has ganado Pullas!» (Renier, 2026-12-26): la pantalla
// se oscurece un pelín, la moneda oficial gira en el centro con
// destellos dorados, «+N PULLAS» entra con rebote y el saldo cuenta
// hasta el nuevo total; 2-3 s y desaparece suave. Tres variantes:
// conexión diaria = lluvia suave de monedas; partida ganada = moneda
// girando tras la celebración de la mesa (pollona, zapato y Culillo
// mandan primero, sin duplicar su lluvia vieja); nuevo rango =
// explosión de luz dorada y presentación de la categoría. Las pullas
// de tiempo NO animan en mitad de la data: se acumulan en silencio y
// se anuncian con un aviso discreto al terminar la data, el partido
// o al volver a la sala. Tocable para saltar; con el ajuste apagado
// o movimiento reducido queda el aviso de siempre.
let pullaFxEnabled = true;
try { pullaFxEnabled = localStorage.getItem('dominoPullaFx') !== 'off'; } catch (e) {}
let pullaFxQueue = [];
let pullaFxShowing = false;
let pullaFxTimer = null;
let pullaTiempoPendiente = 0;
function pullaFxReduced() {
  try { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
}
function showPullaReward(msg) {
  const amount = Number(msg.amount) || 0;
  if (!amount) return;
  if (msg.kind === 'tiempo') { pullaTiempoPendiente += amount; return; }
  if (!pullaFxEnabled || pullaFxReduced()) {
    pullaToast('+' + amount + tx('k0043',{p0:(msg.reason),p1:((msg.newRank ? tx('k1084',{p0:(msg.newRank)}) : ''))}));
    return;
  }
  pullaFxQueue.push({
    amount, reason: msg.reason || '',
    kind: msg.newRank ? 'nivel' : (msg.kind === 'diaria' ? 'diaria' : 'partida'),
    newRank: msg.newRank || null,
    balance: Number.isFinite(msg.balance) ? msg.balance : (pulla ? pulla.balance : amount),
  });
  pullaFxNext();
}
function flushPullaTiempo() {
  if (!pullaTiempoPendiente || !state) return;
  if (!['handEnd', 'saleTu', 'matchEnd', 'lobby'].includes(state.phase)) return;
  const n = pullaTiempoPendiente;
  pullaTiempoPendiente = 0;
  pullaToast('⏱️ +' + n + tx('k1401'));
}
function pullaFxNext() {
  if (pullaFxShowing || !pullaFxQueue.length) return;
  const item = pullaFxQueue.shift();
  pullaFxShowing = true;
  // La celebración de la mesa va primero: en partida la moneda espera
  // a que la gallina, la bota o el Culillo ya estén en pantalla.
  const delay = item.kind === 'diaria' ? 350 : 2400;
  pullaFxTimer = setTimeout(() => pullaFxShow(item), delay);
}
function pullaFxShow(item) {
  const box = $('pullaFx');
  if (!box) { pullaFxShowing = false; pullaFxNext(); return; }
  box.className = 'pullaFx-' + item.kind;
  $('pullaFxTitle').textContent = item.kind === 'nivel' ? tx('k0044') : tx('k0045');
  $('pullaFxAmount').textContent = '+' + item.amount + tx('k0046');
  $('pullaFxReason').textContent = item.kind === 'nivel'
    ? tx('k0047',{p0:(item.newRank)})
    : (item.reason ? item.reason + ' · ' : '') + tx('k0048');
  const rain = box.querySelector('.pullaFxRain');
  rain.innerHTML = '';
  if (item.kind === 'diaria') {
    let coins = '';
    for (let i = 0; i < 16; i++) {
      coins += tx('k0049',{p0:((2 + i * 6.2)),p1:((i * 0.14).toFixed(2))});
    }
    rain.innerHTML = coins;
  }
  box.classList.remove('hidden');
  uiSound(item.kind === 'nivel' ? 'pullaLevel' : 'pullaCoins');
  // Contador de saldo: del total anterior al nuevo.
  const saldoEl = $('pullaFxSaldo');
  const from = Math.max(0, item.balance - item.amount);
  const t0 = Date.now();
  const tick = () => {
    if (box.classList.contains('hidden')) return;
    const k = Math.min(1, (Date.now() - t0) / 900);
    saldoEl.textContent = Math.round(from + (item.balance - from) * k);
    if (k < 1) setTimeout(tick, 40);
  };
  tick();
  clearTimeout(pullaFxTimer);
  pullaFxTimer = setTimeout(pullaFxHide, item.kind === 'nivel' ? 3200 : 2600);
}
function pullaFxHide() {
  clearTimeout(pullaFxTimer);
  const box = $('pullaFx');
  if (box) box.classList.add('hidden');
  pullaFxShowing = false;
  pullaFxNext();
}
$('pullaFx').addEventListener('click', pullaFxHide);
$('pullaFxChk').checked = pullaFxEnabled;
$('pullaFxChk').onchange = () => {
  pullaFxEnabled = !!$('pullaFxChk').checked;
  try { localStorage.setItem('dominoPullaFx', pullaFxEnabled ? 'on' : 'off'); } catch (e) {}
  if (!pullaFxEnabled) { pullaFxQueue = []; pullaFxHide(); }
};
window.__dominoPullaFx = { show: showPullaReward, state: () => ({ enabled: pullaFxEnabled, showing: pullaFxShowing, queued: pullaFxQueue.length, tiempoPendiente: pullaTiempoPendiente }) };
function maybeAutoPulla() {
  // Al entrar, si hoy toca reclamar, el calendario se abre solo una
  // vez (nunca en mitad de una partida en curso).
  if (pullaAutoShown || !pulla || !pulla.canClaim || !state) return;
  const active = state && ['picking', 'playing', 'salida', 'handEnd', 'saleTu'].includes(state.phase);
  if (active) return;
  pullaAutoShown = true;
  openPulla();
}
function openPulla() { $('pullaBox').classList.remove('hidden'); renderPulla(); send({ type: 'pullaRefresh', ...identityPayload() }); }
function closePulla() { $('pullaBox').classList.add('hidden'); }
$('pullaChip').onclick = openPulla;
$('pullaClose').onclick = closePulla;
$('pullaClaimBtn').onclick = () => send({ type: 'claimDaily', ...identityPayload() });
$('tiendaBtn').onclick = openTienda;
$('tiendaClose').onclick = closeTienda;
$('tiendaPullaBtn').onclick = () => { closeTienda(); openPulla(); };
// Socios Fundadores (Renier, 2026-12-27: «A mis tester, los puedo
// incluir como socios», «Gracias a ellos estamos en prueba»):
// insignia dorada junto al nombre en la sala de espera y en
// conectados de la sala general (nunca en la mesa ni en el
// ranking, como la foto), 500 Pullas una vez y UN tapete premium
// A ELEGIR por el socio («Que ellos elijan el tapete que
// deseen»): aviso al entrar con las 10 opciones y su miniatura,
// elección en dos toques (tocar + confirmar) porque es una sola
// vez y la valida el servidor. Si cierra sin elegir, la elección
// queda en Tienda/Tu Pulla con el botón «Elige tu tapete de
// regalo». Quien trae el Cuba Tropical provisional del BUILD -19
// sin elegir puede confirmarlo o cambiarlo una vez por otro.
function socioBadgeHTML() { return tx('k0050'); }
const INSIGNIA_LABELS = i18nMap({veterano:'k0051',maestro:'k0052',campeon:'k0053',leyenda:'k0054'});
function insigniaHTML(id){return id&&INSIGNIA_LABELS[id]?tx('k0055',{p0:(id),p1:(INSIGNIA_LABELS[id])}):'';}
function placaNameHTML(name,plate){const p=['neon','dorada','bandera','fuego'].includes(plate)?plate:null;return '<b class="placaName'+(p?' placa-'+p:'')+'">'+escapeHtml(name)+'</b>';}
const SOCIO_TAPETES = () => [
  { id: 'cuba-tropical', name: tx('k0001'), price: 100, desc: tx('k0056') },
  { id: 'la-habana', name: tx('k0002'), price: 150, desc: tx('k0057') },
  { id: 'leyenda', name: tx('k0058'), price: 200, desc: tx('k0059') },
  { id: 'rincon-cubano', name: tx('k0004'), price: 250, desc: tx('k0060') },
  { id: 'verde-capitolio', name: tx('k0005'), price: 300, desc: tx('k0061') },
  { id: 'bandera-azul', name: tx('k0006'), price: 350, desc: tx('k0062') },
  { id: 'atardecer-morro', name: tx('k0007'), price: 400, desc: tx('k0063') },
  { id: 'verde-palmeras', name: tx('k1477'), price: 450, desc: tx('k1480') },
  { id: 'bandera-gala', name: tx('k1478'), price: 500, desc: tx('k1481') },
  { id: 'madera-habana', name: tx('k1479'), price: 550, desc: tx('k1482') },
];
function socioOpciones() {
  const delServidor = pulla && pulla.socioRegalo && pulla.socioRegalo.opciones;
  return Array.isArray(delServidor) && delServidor.length === SOCIO_TAPETES().length ? delServidor : SOCIO_TAPETES();
}
function socioTapeteNombre(id) {
  const t = socioOpciones().find((x) => x.id === id) || SOCIO_TAPETES().find((x) => x.id === id);
  return t ? t.name : id;
}
let socioAvisoMostrado = false;
let socioSeleccion = null;
let socioEleccionEnviada = false;
function socioAvisoAck() {
  try { localStorage.setItem('dominoSocioAviso20-' + ((pulla && pulla.pid) || pid), '1'); } catch (e) {}
  send({ type: 'socioAvisoVisto', name: (pulla && pulla.name) || '', token, pid, pullaBackup: pullaBackup(), avatar: myAvatar });
}
function renderSocioOpciones(preseleccion) {
  const grid = $('socioTapeteOpciones');
  const confirmar = $('socioConfirmarBtn');
  if (!grid) return;
  grid.innerHTML = '';
  socioSeleccion = null;
  if (confirmar) confirmar.classList.add('hidden');
  const regalo = pulla && pulla.socioRegalo;
  if (!regalo || !regalo.pendienteEleccion) return;
  const owned = (pulla.tapetes && pulla.tapetes.owned) || [];
  socioOpciones().forEach((tp) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'socioTapeteOpt';
    b.dataset.tapete = tp.id;
    b.setAttribute('aria-pressed', 'false');
    let nota = tp.desc || '';
    if (regalo.tapete === tp.id) nota = tx('k0064');
    else if (owned.includes(tp.id)) nota = tx('k0065');
    b.innerHTML = tx('k0066',{p0:(tp.id),p1:(escapeHtml(tp.name)),p2:(tp.price),p3:(escapeHtml(nota))});
    b.onclick = () => {
      socioSeleccion = tp.id;
      grid.querySelectorAll('.socioTapeteOpt').forEach((x) => {
        x.classList.toggle('sel', x.dataset.tapete === tp.id);
        x.setAttribute('aria-pressed', String(x.dataset.tapete === tp.id));
      });
      if (confirmar) {
        confirmar.textContent = tx('k1402',{p0:(tp.name)});
        confirmar.classList.remove('hidden');
      }
    };
    grid.appendChild(b);
    if (preseleccion === tp.id) b.onclick();
  });
}
function openSocioAviso(preseleccion) {
  const box = $('socioAvisoBox'); if (!box || !pulla || !pulla.socioRegalo) return;
  const regalo = pulla.socioRegalo;
  const nombre = pulla.name || 'socio';
  let texto;
  if (regalo.pendienteEleccion && regalo.tapete) {
    texto = tx('k0067',{p0:(nombre),p1:(socioTapeteNombre(regalo.tapete)),p2:(socioTapeteNombre(regalo.tapete))});
  } else if (regalo.pendienteEleccion) {
    texto = tx('k0068',{p0:(nombre)});
  } else {
    texto = tx('k0069',{p0:(nombre),p1:(socioTapeteNombre(regalo.tapete))});
  }
  $('socioAvisoText').textContent = texto + ' ' + tx('k1497');
  renderSocioOpciones(preseleccion);
  $('socioAvisoBtn').textContent = regalo.pendienteEleccion ? tx('k0070') : tx('k0071');
  box.classList.remove('hidden');
  box.scrollTop = 0;
}
function maybeShowSocioAviso() {
  if (!pulla || !pulla.socioRegalo || !pulla.socioRegalo.avisoPendiente || socioAvisoMostrado) return;
  // Nunca en mitad de una partida: espera a la sala o al final.
  if (state && ['picking', 'playing', 'salida', 'handEnd', 'saleTu'].includes(state.phase)) return;
  const box = $('socioAvisoBox'); if (!box) return;
  try {
    if (localStorage.getItem('dominoSocioAviso20-' + (pulla.pid || pid)) === '1') { socioAvisoAck(); return; }
  } catch (e) {}
  socioAvisoMostrado = true;
  openSocioAviso();
  vibrar(200);
}
// Al confirmarse la elección en el servidor: se cierra el aviso y
// el tapete elegido se pone en su mesa al momento.
function socioEleccionConfirmada() {
  if (!socioEleccionEnviada || !pulla || !pulla.socioRegalo || !pulla.socioRegalo.elegido) return;
  socioEleccionEnviada = false;
  socioSeleccion = null;
  $('socioAvisoBox').classList.add('hidden');
  try { localStorage.setItem('dominoSocioAviso20-' + (pulla.pid || pid), '1'); } catch (e) {}
  if (pulla.socioRegalo.tapete) applyTapete(pulla.socioRegalo.tapete);
  vibrar(200);
}
$('socioConfirmarBtn').onclick = () => {
  if (!socioSeleccion || socioEleccionEnviada) return;
  socioEleccionEnviada = true;
  document.querySelectorAll('.socioTapeteOpt').forEach((x) => { x.disabled = true; });
  $('socioConfirmarBtn').disabled = true;
  send({ type: 'socioElegirTapete', tapete: socioSeleccion, ...identityPayload(), name: (pulla && pulla.name) || identityPayload().name });
  setTimeout(() => { $('socioConfirmarBtn').disabled = false; }, 3000);
};
$('socioAvisoBtn').onclick = () => { $('socioAvisoBox').classList.add('hidden'); socioAvisoAck(); };
// Conectados, retos libres y reto directo (Renier, 2026-12-25):
// en la sala general se ve cuántos hay conectados y sus nombres
// con estado libre / en sala / en partida, sin fotos; los retos
// libres esperando con botón «Entrar», y «Retar» junto a cada
// conectado libre. Todo en vivo, sin recargar.
let presenceData = { connected: [], challenges: [], liveMatches: [], friends: null };
// Nueva partida aleatoria (Renier, 2026-12-31, corrigiendo el
// panel del -80: «No es la idea. Terminas, tocas nueva partida y
// tu reto le sale aleatorio a otro jugador que esté libre; y si
// este jugador no acepta, tu reto seguirá saliendo a otros
// jugadores libres hasta que alguien acepte»). Nada de lista pa'
// elegir: el servidor manda tu reto a un libre al azar y sigue
// en cadena; aquí solo se ve el estado de la búsqueda y el botón
// pa' cancelarla. Si no hay nadie libre, espera y sale solo en
// cuanto entre alguien.
let nuevaPartidaBusqueda = null; // { state: 'buscando'|'waiting'|'sent', toName }
function renderNuevaPartidaBusqueda() {
  const box = $('nuevaPartidaBusqueda');
  const status = $('nuevaPartidaBusquedaStatus');
  if (!box || !status) return;
  box.classList.toggle('hidden', !nuevaPartidaBusqueda);
  if (!nuevaPartidaBusqueda) return;
  status.textContent = nuevaPartidaBusqueda.state === 'sent'
    ? tx('k1574', { p0: nuevaPartidaBusqueda.toName })
    : nuevaPartidaBusqueda.state === 'waiting' ? tx('k1573') : tx('k1576');
}
function cancelarNuevaPartidaBusqueda() {
  if (!nuevaPartidaBusqueda) return;
  nuevaPartidaBusqueda = null;
  renderNuevaPartidaBusqueda();
  send({ type: 'randomChallengeCancel', ...identityPayload() });
}
// Amistades (Renier, 2026-12-27): solicitar desde conectados,
// ranking y cara a cara; solicitudes recibidas y lista de amigos
// con estado en vivo en la sala general. Sin fotos aquí: la foto
// sigue solo en la sala. Las máquinas no llevan botón.
function friendControl(state, friendId, name) {
  if (!friendId || !state || state === 'yo' || state === 'bloqueado') return null;
  if (state === 'ninguna') {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'friendBtn'; btn.textContent = tx('k0072');
    btn.title = tx('k0073',{p0:(name)});
    btn.onclick = () => {
      const n = myName(); if (!n) return;
      withNormas(() => send({ type: 'friendRequest', targetId: friendId, ...identityPayload(), name: n }));
    };
    return btn;
  }
  const chip = document.createElement('span');
  chip.className = 'friendChip friendChip-' + state;
  chip.textContent = state === 'amigos' ? tx('k0074') : state === 'enviada' ? tx('k0075') : tx('k0076');
  return chip;
}
const FRIEND_STATUS = i18nMap({ libre: 'k0077', sala: 'k0078', mirando: 'k0079', partida: 'k0080', desconectado: 'k0081' });
// Fila de una solicitud recibida, con Aceptar/Rechazar a mano.
// La misma fila va en 👥 Mis amigos y en el aviso de arriba.
function friendReqRow(req) {
  const row = document.createElement('div');
  row.className = 'presenceRow friendReqRow';
  const left = document.createElement('span');
  left.className = 'presenceName';
  left.innerHTML = '📩 <b>' + escapeHtml(req.name) + tx('k0082');
  row.appendChild(left);
  const ok = document.createElement('button');
  ok.type = 'button'; ok.className = 'presenceBtn friendAcceptBtn'; ok.textContent = tx('k0083');
  ok.onclick = () => {
    const n = myName(); if (!n) return;
    withNormas(() => send({ type: 'friendReply', targetId: req.id, accept: true, ...identityPayload(), name: n }));
  };
  const no = document.createElement('button');
  no.type = 'button'; no.className = 'presenceBtn friendRejectBtn'; no.textContent = tx('k0084');
  no.onclick = () => send({ type: 'friendReply', targetId: req.id, accept: false, ...identityPayload() });
  row.appendChild(ok); row.appendChild(no);
  return row;
}
// Solicitudes bien visibles (Renier, 2026-12-29: «la solicitud
// queda abajo y ni se enteran»): aviso destacado arriba del
// todo en la sala general al entrar, con Aceptar/Rechazar ahí
// mismo, y distintivo con el número en el botón 👥 Amigos.
// Sin solicitudes no se ve nada y el inicio queda como estaba.
function renderFriendReqBanner(requests) {
  const banner = $('friendReqBanner');
  const badge = $('friendReqBadge');
  const n = (requests || []).length;
  if (badge) {
    badge.textContent = n ? String(n) : '';
    badge.title = n ? tx('k1476', { p0: n }) : '';
    badge.classList.toggle('hidden', !n);
  }
  if (!banner) return;
  banner.innerHTML = '';
  banner.classList.toggle('hidden', !n);
  if (!n) return;
  const title = document.createElement('h3');
  title.className = 'friendReqBannerTitle';
  title.textContent = n === 1 ? tx('k1474') : tx('k1475', { p0: n });
  banner.appendChild(title);
  const list = document.createElement('div');
  list.className = 'presenceList friendRequestsList friendReqBannerList';
  for (const req of requests) list.appendChild(friendReqRow(req));
  banner.appendChild(list);
}
function renderFriends(data) {
  if (!data) return;
  presenceData.friends = data;
  const list = $('friendsList'); if (!list) return;
  const friends = data.list || [];
  const requests = data.requests || [];
  const blocked = data.blocked || [];
  const count = $('friendsCount');
  if (count) {
    const online = friends.filter((f) => f.status !== 'desconectado').length;
    count.textContent = friends.length ? '(' + online + tx('k1403',{p0:((online === 1 ? '' : 's')),p1:(friends.length)}) : '';
  }
  const reqBox = $('friendRequestsList');
  if (reqBox) {
    reqBox.innerHTML = '';
    reqBox.classList.toggle('hidden', !requests.length);
    for (const req of requests) reqBox.appendChild(friendReqRow(req));
  }
  renderFriendReqBanner(requests);
  list.innerHTML = '';
  if (!friends.length) {
    list.innerHTML = tx('k0085');
  }
  for (const friend of friends) {
    const row = document.createElement('div');
    row.className = 'presenceRow';
    const left = document.createElement('span');
    left.className = 'presenceName';
    left.innerHTML = '<b>' + escapeHtml(friend.name) + '</b> <span class="presenceStatus">' +
      (FRIEND_STATUS[friend.status] || friend.status) + (friend.busy ? tx('k0086') : '') + '</span>';
    row.appendChild(left);
    if (friend.canChallenge && friend.presenceId) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'presenceBtn'; btn.textContent = tx('k1466');
      btn.onclick = () => openChallengeConfig(friend.presenceId, friend.name);
      row.appendChild(btn);
    }
    const quitar = document.createElement('button');
    quitar.type = 'button'; quitar.className = 'friendRemoveBtn'; quitar.textContent = tx('k0087');
    quitar.title = tx('k0088',{p0:(friend.name)});
    quitar.onclick = () => {
      if (!confirm(tx('k0089',{p0:(friend.name)}))) return;
      send({ type: 'friendRemove', targetId: friend.id, ...identityPayload() });
    };
    row.appendChild(quitar);
    list.appendChild(row);
  }
  const blockedWrap = $('blockedListWrap');
  const blockedList = $('blockedList');
  if (blockedWrap && blockedList) {
    blockedWrap.classList.toggle('hidden', !blocked.length);
    blockedList.innerHTML = '';
    for (const person of blocked) {
      const row = document.createElement('div');
      row.className = 'presenceRow';
      const left = document.createElement('span');
      left.className = 'presenceName';
      left.innerHTML = '🚫 <b>' + escapeHtml(person.name) + '</b>';
      row.appendChild(left);
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'presenceBtn friendRejectBtn'; btn.textContent = tx('k0090');
      btn.onclick = () => send({ type: 'friendUnblock', targetId: person.id, ...identityPayload() });
      row.appendChild(btn);
      blockedList.appendChild(row);
    }
  }
}
let challengeInvite = null;
let challengeTimer = null;
const MODE_LABELS = i18nMap({ parejas: 'k0091', '1v1': 'k0092', solo: 'k0093', tasajo: 'k0094', quincena: 'k0095', longana: 'k0096' });
const PACE_LABELS = i18nMap({ clasica: 'k0097', expres: 'k0098', minuto: 'k0099' });
function renderPresence(msg) {
  presenceData = { connected: msg.connected || [], challenges: msg.challenges || [], liveMatches: msg.liveMatches || [], friends: msg.friends || presenceData.friends };
  if (msg.friends) renderFriends(msg.friends);
  const count = $('connectedCount');
  if (count) count.textContent = String(presenceData.connected.length);
  const list = $('connectedList');
  if (list) {
    list.innerHTML = '';
    if (!presenceData.connected.length) {
      list.innerHTML = tx('k0100');
    }
    for (const person of presenceData.connected) {
      const row = document.createElement('div');
      row.className = 'presenceRow';
      const status = person.status === 'libre' ? tx('k0077') : person.status === 'sala' ? tx('k0078') : person.status === 'mirando' ? tx('k0079') : tx('k0080');
      const left = document.createElement('span');
      left.className = 'presenceName';
      left.innerHTML = placaNameHTML(person.name,person.plate) + (person.me ? tx('k0101') : '') +
        (person.badge ? ' ' + insigniaHTML(person.badge) : '') + (person.socioFundador ? ' ' + socioBadgeHTML() : '') +
        ' <span class="presenceStatus">' + status + (person.busy ? tx('k0086') : '') + '</span>';
      row.appendChild(left);
      if (person.canChallenge) {
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'presenceBtn'; btn.textContent = tx('k1466');
        btn.onclick = () => openChallengeConfig(person.id, person.name);
        row.appendChild(btn);
      }
      const fctl = friendControl(person.friendState, person.friendId, person.name);
      if (fctl) row.appendChild(fctl);
      list.appendChild(row);
    }
  }
  const open = $('openChallengesList');
  if (open) {
    open.innerHTML = '';
    if (!presenceData.challenges.length) {
      open.innerHTML = tx('k0102');
    }
    for (const reto of presenceData.challenges) {
      const row = document.createElement('div');
      row.className = 'presenceRow';
      const left = document.createElement('span');
      left.className = 'presenceName';
      const tantos = reto.target ? ' · a ' + reto.target + tx('k1404') : tx('k0103');
      const campeones = reto.campeones ? tx('k0104') : '';
      left.innerHTML = '<b>' + escapeHtml(reto.creator) + '</b> · ' + escapeHtml(MODE_LABELS[reto.mode] || reto.mode) +
        tantos + ' · ' + escapeHtml(PACE_LABELS[reto.pace] || reto.pace) + campeones +
        '<br><span class="presenceStatus">' + reto.seated + '/' + reto.capacity + tx('k1405',{p0:(reto.freeSeats),p1:((reto.freeSeats === 1 ? tx('k0105') : tx('k0106')))});
      row.appendChild(left);
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'presenceBtn'; btn.textContent = tx('k0107');
      btn.onclick = () => {
        const n = myName(); if (!n) return;
        withNormas(() => {
          intentoJoin = { origen: 'manual', codigo: '' };
          send({ type: 'joinPublic', challengeId: reto.id, ...identityPayload(), name: n });
        });
      };
      row.appendChild(btn);
      open.appendChild(row);
    }
  }
  // Partidas en curso (Renier, 2026-12-28): entrar a ver una que se
  // esté jugando, sin sentarse. Salas públicas (reto libre) y también
  // la Mesa de los Campeones aunque no sea reto libre; las demás de
  // código siguen privadas. El espectador ve la cadena y los dorsos
  // con las fichas restantes, nunca manos ajenas.
  const live = $('liveMatchesList');
  if (live) {
    live.innerHTML = '';
    if (!presenceData.liveMatches.length) {
      live.innerHTML = tx('k0108');
    }
    for (const partida of presenceData.liveMatches) {
      const row = document.createElement('div');
      row.className = 'presenceRow';
      const left = document.createElement('span');
      left.className = 'presenceName';
      const tantos = partida.target ? ' · a ' + partida.target + tx('k1404') : tx('k0103');
      const campeones = partida.campeones ? tx('k0104') : '';
      const mirando = partida.spectators ? ' · 👁️ ' + partida.spectators + (partida.spectators === 1 ? tx('k1406') : tx('k1406')) : '';
      const trono = partida.campeonesThrone ? ' · 👑 ' + partida.campeonesThrone.names.join(' + ') + tx('k0109',{p0:(partida.campeonesThrone.streak)}) : '';
      const cola = partida.campeonesQueue ? ' · ⚔️ ' + partida.campeonesQueue + tx('k0110') : '';
      left.innerHTML = '<b>' + escapeHtml((partida.players || []).join(' · ')) + '</b><br>' +
        '<span class="presenceStatus">' + escapeHtml(MODE_LABELS[partida.mode] || partida.mode) +
        tantos + ' · ' + escapeHtml(PACE_LABELS[partida.pace] || partida.pace) + campeones + mirando + escapeHtml(trono + cola) + '</span>';
      row.appendChild(left);
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'presenceBtn watchBtn'; btn.textContent = tx('k0111');
      btn.onclick = () => {
        const n = myName(); if (!n) return;
        withNormas(() => {
          intentoJoin = { origen: 'manual', codigo: '' };
          send({ type: 'watchPublic', challengeId: partida.id, ...identityPayload(), name: n });
        });
      };
      row.appendChild(btn);
      live.appendChild(row);
    }
  }
  renderPartnerPanel();
}

// Configurar la sala al retar a un amigo (Renier, 2026-12-29):
// antes de enviar el reto eliges modalidad, tantos, ritmo y serie
// (y jugadores en Quincena/Longana), con las mismas tarjetas de
// colores de la sala de espera. El invitado ve esa configuración
// en la invitación y la sala nace ya así si acepta. Reglas fijas
// de cada modalidad como en la sala: Tasajo Exprés sin tantos ni
// serie, Quincena 1 minuto a 150/200 sin serie, Longana a 100.
let challengeCfgTarget = null;
const SERIE_LABELS = i18nMap({ libre: 'k1249', uno: 'k1250', mejor3: 'k1251' });
function challengeCfgSummary(cfg) {
  if (!cfg || !cfg.mode) return '';
  const parts = [MODE_LABELS[cfg.mode] || cfg.mode];
  parts.push(cfg.mode === 'tasajo' ? tx('k0103').replace(/^ · /, '') : cfg.target + tx('k1404'));
  parts.push(PACE_LABELS[cfg.pace] || cfg.pace);
  if (cfg.mode === 'quincena' || cfg.mode === 'longana') parts.push(cfg.players + ' · ' + tx('k1247'));
  parts.push(SERIE_LABELS[cfg.serie] || SERIE_LABELS.libre);
  return parts.join(' · ');
}
function refreshChallengeCfg() {
  const mode = $('cfgModeSel').value;
  const esTasajo = mode === 'tasajo';
  const esQuincena = mode === 'quincena';
  const esLongana = mode === 'longana';
  $('cfgPaceSel').disabled = esTasajo || esQuincena;
  if (esTasajo) $('cfgPaceSel').value = 'expres';
  if (esQuincena) $('cfgPaceSel').value = 'minuto';
  if (!esTasajo && !esQuincena && $('cfgPaceSel').value === 'minuto') $('cfgPaceSel').value = 'clasica';
  $('cfgTargetSel').disabled = esTasajo || esLongana;
  if (esLongana) $('cfgTargetSel').value = '100';
  if (esQuincena && $('cfgTargetSel').value === '100') $('cfgTargetSel').value = '150';
  $('cfgSerieSel').disabled = esTasajo || esQuincena;
  if (esTasajo || esQuincena) $('cfgSerieSel').value = 'libre';
  $('cfgJugadoresBox').classList.toggle('hidden', !esQuincena && !esLongana);
}
function openChallengeConfig(targetId, name) {
  const n = myName(); if (!n) return;
  challengeCfgTarget = { id: targetId, name: name || '' };
  try {
    const saved = JSON.parse(localStorage.getItem('dominoChallengeCfg') || 'null');
    if (saved && saved.mode) {
      $('cfgModeSel').value = saved.mode;
      $('cfgTargetSel').value = String(saved.target || 150);
      $('cfgPaceSel').value = saved.pace || 'clasica';
      $('cfgSerieSel').value = saved.serie || 'libre';
      $('cfgJugadoresSel').value = String(saved.players || 2);
    }
  } catch (e) { /* sin memoria: defecto 1 contra 1 a 150 */ }
  $('challengeCfgTitle').textContent = tx('k1467', { p0: challengeCfgTarget.name });
  refreshChallengeCfg();
  $('challengeCfgBox').classList.remove('hidden');
}
function closeChallengeConfig() {
  challengeCfgTarget = null;
  $('challengeCfgBox').classList.add('hidden');
}
$('cfgModeSel').onchange = refreshChallengeCfg;
$('challengeCfgCancelBtn').onclick = closeChallengeConfig;
$('challengeCfgSendBtn').onclick = () => {
  if (!challengeCfgTarget) return;
  const n = myName(); if (!n) return;
  const settings = {
    mode: $('cfgModeSel').value,
    target: Number($('cfgTargetSel').value),
    pace: $('cfgPaceSel').value,
    serie: $('cfgSerieSel').value,
    players: Number($('cfgJugadoresSel').value),
  };
  try { localStorage.setItem('dominoChallengeCfg', JSON.stringify(settings)); } catch (e) { /* idem */ }
  const targetId = challengeCfgTarget.id;
  closeChallengeConfig();
  withNormas(() => send({ type: 'challenge', targetId, settings, ...identityPayload(), name: n }));
};
function showChallengeInvite(msg) {
  challengeInvite = msg;
  $('challengeText').textContent = msg.fromName + tx('k1471');
  $('challengeCfg').textContent = challengeCfgSummary(msg.settings);
  $('challengeBox').classList.remove('hidden');
  vibrar(200);
  const tick = () => {
    const secs = Math.max(0, Math.ceil(((msg.expiresAt || Date.now()) - Date.now()) / 1000));
    $('challengeSecs').textContent = String(secs);
    if (secs <= 0) hideChallengeInvite(msg.id);
  };
  clearInterval(challengeTimer);
  tick();
  challengeTimer = setInterval(tick, 500);
}
function hideChallengeInvite(id) {
  if (id && challengeInvite && challengeInvite.id !== id) return;
  challengeInvite = null;
  clearInterval(challengeTimer);
  const box = $('challengeBox');
  if (box) box.classList.add('hidden');
}
$('challengeAcceptBtn').onclick = () => {
  if (!challengeInvite) return;
  const id = challengeInvite.id;
  const n = myName(); if (!n) return;
  withNormas(() => {
    hideChallengeInvite(id);
    send({ type: 'challengeReply', id, accept: true, ...identityPayload(), name: n });
  });
};
$('challengeRejectBtn').onclick = () => {
  if (!challengeInvite) return;
  const id = challengeInvite.id;
  hideChallengeInvite(id);
  send({ type: 'challengeReply', id, accept: false, ...identityPayload() });
};

// Elegir compañero en Dos Pa' Dos (Renier, 2026-12-28: «Puedes
// elegir pareja, y si no tienes aleatorio»): sentado en la sala
// en espera, con el asiento de enfrente libre, invitas a un
// conectado libre (tus amigos primero) y si acepta se sienta
// enfrente de ti, en tu misma pareja. Sin elegir a nadie, tu
// compañero será quien entre a la sala, como hasta ahora.
let partnerInvite = null;
let partnerTimer = null;
let partnerRandomRoom = null;
function showPartnerInvite(msg) {
  partnerInvite = msg;
  $('partnerInviteText').textContent = msg.fromName + tx('k0113');
  $('partnerInviteBox').classList.remove('hidden');
  vibrar(200);
  const tick = () => {
    const secs = Math.max(0, Math.ceil(((msg.expiresAt || Date.now()) - Date.now()) / 1000));
    $('partnerInviteSecs').textContent = String(secs);
    if (secs <= 0) hidePartnerInvite(msg.id);
  };
  clearInterval(partnerTimer);
  tick();
  partnerTimer = setInterval(tick, 500);
}
function hidePartnerInvite(id) {
  if (id && partnerInvite && partnerInvite.id !== id) return;
  partnerInvite = null;
  clearInterval(partnerTimer);
  const box = $('partnerInviteBox');
  if (box) box.classList.add('hidden');
}
$('partnerAcceptBtn').onclick = () => {
  if (!partnerInvite) return;
  const id = partnerInvite.id;
  const n = myName(); if (!n) return;
  withNormas(() => {
    hidePartnerInvite(id);
    intentoJoin = { origen: 'manual', codigo: '' };
    send({ type: 'partnerReply', id, accept: true, ...identityPayload(), name: n });
  });
};
$('partnerRejectBtn').onclick = () => {
  if (!partnerInvite) return;
  const id = partnerInvite.id;
  hidePartnerInvite(id);
  send({ type: 'partnerReply', id, accept: false, ...identityPayload() });
};
function renderPartnerPanel() {
  const box = $('partnerPanel'); if (!box) return;
  const mine = state ? me() : null;
  if (!state || state.phase !== 'lobby' || state.settings.mode !== 'parejas'
    || !mine || mine.seat === null || mine.seat === undefined) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');
  const hint = $('partnerHint');
  const list = $('partnerList');
  list.innerHTML = '';
  const opposite = (mine.seat + 2) % 4;
  const partner = state.players.find((x) => x.seat === opposite);
  if (partner && !partner.bot) {
    hint.textContent = tx('k0114',{p0:(partner.name)});
    return;
  }
  const pending = (state.partnerInvites || []).find((inv) => inv.fromSeat === mine.seat);
  if (pending) {
    hint.textContent = tx('k0115',{p0:(pending.toName)});
    return;
  }
  if (partnerRandomRoom === state.code) {
    hint.textContent = tx('k0116');
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'presenceBtn partnerBtn'; btn.textContent = tx('k0117');
    btn.onclick = () => { partnerRandomRoom = null; renderPartnerPanel(); };
    list.appendChild(btn);
    return;
  }
  hint.textContent = tx('k0118');
  const candidates = (presenceData.connected || []).filter((c) => c.canPartner)
    .sort((a, b) => (a.friendState === 'amigos' ? 0 : 1) - (b.friendState === 'amigos' ? 0 : 1) || a.name.localeCompare(b.name));
  if (!candidates.length) {
    list.innerHTML = tx('k0119');
  }
  for (const person of candidates) {
    const row = document.createElement('div');
    row.className = 'presenceRow';
    const left = document.createElement('span');
    left.className = 'presenceName';
    left.innerHTML = placaNameHTML(person.name, person.plate) +
      (person.friendState === 'amigos' ? tx('k0120') : '') +
      tx('k0121');
    row.appendChild(left);
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'presenceBtn partnerBtn'; btn.textContent = tx('k0122');
    btn.onclick = () => {
      const n = myName(); if (!n) return;
      withNormas(() => send({ type: 'invitePartner', targetId: person.id, ...identityPayload(), name: n }));
    };
    row.appendChild(btn);
    list.appendChild(row);
  }
  const randomBtn = document.createElement('button');
  randomBtn.type = 'button'; randomBtn.className = 'presenceBtn partnerRandomBtn';
  randomBtn.textContent = tx('k0123');
  randomBtn.onclick = () => { partnerRandomRoom = state.code; renderPartnerPanel(); };
  list.appendChild(randomBtn);
}

// Ranking de la mesa en la sala general (Renier, 2026-12-23):
// ganadas, perdidas, pollonas, zapatos y culillos de cada jugador
// humano, solo nombre y números: la foto no va en el ranking
// («la foto no debe estar en el rankig»). Ordenado por ganadas
// y pollonas como desempate (lo ordena el servidor).
function renderRanking() {
  const tbl = $('rankingTable'); if (!tbl) return;
  tbl.innerHTML = '';
  const rows = (pulla && pulla.ranking) || [];
  rows.forEach((row, i) => {
    const tr = document.createElement('tr');
    if (pulla.rankingPos === i + 1) tr.className = 'meRow';
    const medalla = ['🥇', '🥈', '🥉'][i] || (i + 1);
    tr.innerHTML = '<td class="rankingPos">' + medalla + '</td><td class="rankingName"><span>' + escapeHtml(row.name) + '</span></td>' +
      '<td><b>' + row.won + '</b></td><td>' + row.lost + '</td><td>' + row.pollonas + '</td><td>' + row.zapatos + '</td><td>' + row.culillos + '</td>';
    const fctl = friendControl(row.friendState, row.friendId, row.name);
    if (fctl) tr.querySelector('.rankingName').appendChild(fctl);
    tbl.appendChild(tr);
  });
  $('rankingHint').textContent = rows.length
    ? (pulla.rankingPos ? tx('k0124',{p0:(pulla.rankingPos),p1:(pulla.rankingTotal)}) : tx('k0125'))
    : tx('k0126');
}
// Estadísticas generales de todos los jugadores (Renier,
// 2026-12-30): todos los humanos con partidos de tantos, sin el
// corte del ranking, solo nombre y números, sin fotos. Jugadas,
// ganadas, perdidas, % de victorias, pollonas, zapatos, culillos
// y racha (mejor, con la actual debajo si la hay).
function renderGeneralStats() {
  const tbl = $('generalStatsTable'); if (!tbl) return;
  tbl.innerHTML = '';
  const rows = (pulla && pulla.generalStats) || [];
  rows.forEach((row, i) => {
    const tr = document.createElement('tr');
    if (row.isMe) tr.className = 'meRow';
    const medalla = ['🥇', '🥈', '🥉'][i] || (i + 1);
    const played = row.played !== undefined ? row.played : (row.won || 0) + (row.lost || 0);
    const pct = row.winPct !== undefined ? row.winPct : (played ? Math.round(((row.won || 0) / played) * 1000) / 10 : 0);
    let pctTxt;
    try { pctTxt = new Intl.NumberFormat(i18nLocale(), { style: 'percent', maximumFractionDigits: 1 }).format(pct / 100); }
    catch (e) { pctTxt = String(pct).replace('.', ',') + ' %'; }
    const racha = (row.bestWinStreak || 0) + (row.winStreak > 0 ? '<span class="generalStreakNow">' + tx('k1505', { p0: row.winStreak }) + '</span>' : '');
    tr.innerHTML = '<td class="rankingPos">' + medalla + '</td><td class="rankingName"><span>' + escapeHtml(row.name) + '</span></td>' +
      '<td>' + played + '</td><td><b>' + row.won + '</b></td><td>' + row.lost + '</td><td>' + pctTxt + '</td>' +
      '<td>' + row.pollonas + '</td><td>' + row.zapatos + '</td><td>' + row.culillos + '</td><td>' + racha + '</td>';
    const fctl = friendControl(row.friendState, row.friendId, row.name);
    if (fctl) tr.querySelector('.rankingName').appendChild(fctl);
    tbl.appendChild(tr);
  });
  const hint = $('generalStatsHint');
  if (hint) hint.textContent = rows.length ? tx('k1504', { p0: (pulla && pulla.generalStatsTotal) || rows.length }) : tx('k1503');
}
// Tu cara a cara en la sala general (Renier, 2026-12-24): partidos
// a favor y en contra contra cada rival humano, con pollonas y
// zapatos dados (+) y recibidos (−) contra ese rival. Solo nombre
// y números, sin fotos (como el ranking).
function renderVersus() {
  const tbl = $('versusTable'); if (!tbl) return;
  tbl.innerHTML = '';
  const rows = (pulla && pulla.versus) || [];
  rows.forEach((row) => {
    const tr = document.createElement('tr');
    tr.innerHTML = '<td class="rankingName"><span>' + escapeHtml(row.name) + '</span></td>' +
      '<td><b>' + (row.played !== undefined ? row.played : row.won + row.lost) + '</b></td>' +
      '<td>' + row.won + '</td><td>' + row.lost + '</td>' +
      '<td>+' + (row.pollonasGiven || 0) + ' / −' + (row.pollonasReceived || 0) + '</td>' +
      '<td>+' + (row.zapatosGiven || 0) + ' / −' + (row.zapatosReceived || 0) + '</td>';
    const fctl = friendControl(row.friendState, row.friendId, row.name);
    if (fctl) tr.querySelector('.rankingName').appendChild(fctl);
    tbl.appendChild(tr);
  });
  $('versusHint').textContent = rows.length
    ? tx('k0127')
    : tx('k0128');
}
// Mi Dominó (Renier, 2026-12-26, propuesta de estadísticas): tarjeta
// del jugador en la sala general con sus números reales de partidos
// de tantos (jugadas, ganadas, perdidas, % de victorias, pollonas,
// zapatos, culillos, puesto en el ranking, mejor racha y última
// partida). Sin cifras ficticias: lo que aún no se ha registrado
// sale a cero. La foto va solo aquí y en la sala, nunca en el
// ranking ni en el historial.
function fmtUltimaPartida(iso) {
  const t = Date.parse(iso || '');
  if (!Number.isFinite(t)) return '';
  const dias = Math.floor((Date.now() - t) / 86400000);
  const fecha = new Intl.DateTimeFormat(i18nLocale(), { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(t));
  if (dias <= 0) return tx('k0130',{p0:(fecha)});
  if (dias === 1) return 'ayer, ' + fecha;
  return tx('k1407',{p0:(dias),p1:(tx('k0131',{p0:(fecha)}))});
}
function renderMiDomino() {
  const box = $('miDominoBox'); if (!box) return;
  const st = (pulla && pulla.stats) || {};
  const won = st.won || 0; const lost = st.lost || 0; const played = won + lost;
  const nombre = ($('name').value || localStorage.getItem('dominoName') || tx('k0009')).trim() || tx('k0009');
  $('miDominoAvatar').innerHTML = avatarHTML({ name: nombre, avatar: myAvatar, bot: false, frame: myMarco() });
  $('miDominoName').textContent = nombre;
  $('miPlayed').textContent = played;
  $('miWon').textContent = won;
  $('miLost').textContent = lost;
  const pct = played ? Math.round((won / played) * 1000) / 10 : 0;
  $('miWinPct').textContent = String(pct).replace('.', ',') + ' %';
  $('miPollonas').textContent = st.pollonas || 0;
  $('miZapatos').textContent = st.zapatos || 0;
  $('miCulillos').textContent = st.culillos || 0;
  const best = (pulla && pulla.bestWinStreak) || 0;
  const cur = (pulla && pulla.winStreak) || 0;
  $('miBestStreak').textContent = best + (best === 1 ? tx('k1408') : tx('k1409'));
  $('miWinStreak').textContent = cur > 0 ? tx('k0132',{p0:(cur)}) : '';
  $('miRank').textContent = (pulla && pulla.rank && pulla.rank.name) || tx('k0133');
  $('miTotalTantos').textContent = (pulla && pulla.totalTantos) || 0;
  $('miRankingPos').textContent = pulla && pulla.rankingPos
    ? tx('k1410',{p0:(pulla.rankingPos),p1:(pulla.rankingTotal)})
    : tx('k0134');
  $('playerCode').textContent = (pulla && pulla.playerCode) || 'DC-····-····-····-····';
  const ultima = fmtUltimaPartida(pulla && pulla.lastMatchAt);
  $('miLastMatchRow').classList.toggle('hidden', !ultima);
  if (ultima) $('miLastMatch').textContent = ultima;
  // Últimos resultados (desde esta versión, automático al terminar):
  // rival, marcador, GANADA/PERDIDA y fecha, máximo 10.
  const recent = (pulla && pulla.backup && Array.isArray(pulla.backup.recentResults))
    ? pulla.backup.recentResults
    : (pulla && Array.isArray(pulla.recentResults)) ? pulla.recentResults : [];
  const list = $('miRecentResults');
  if (list) {
    list.innerHTML = recent.map((r, ri) => {
      const fecha = Number.isFinite(Date.parse(r.at || ''))
        ? new Intl.DateTimeFormat(i18nLocale(), { day: 'numeric', month: 'short' }).format(new Date(r.at)) : '';
      return '<li class="miRecentRow"><span class="miRecentRival">vs ' + escapeHtml(r.rival || tx('k0135')) +
        ' <b>' + (Number(r.myScore) || 0) + '–' + (Number(r.rivalScore) || 0) + '</b>' +
        (fecha ? ' <span class="miDominoSub">' + fecha + '</span>' : '') + '</span>' +
        '<span class="miRecentBadge ' + (r.won ? 'ganada' : 'perdida') + '">' + (r.won ? tx('k0136') : 'PERDIDA') + '</span>' +
        (r.replay ? tx('k0137',{p0:(ri)}) : '') +
        '</li>';
    }).join('');
    list.querySelectorAll('.miReplayBtn').forEach((b) => {
      b.onclick = () => { const r = recent[Number(b.dataset.replay)]; if (r && r.replay) openReplay(r.replay, r.seat); };
    });
    const hint = $('miRecentHint');
    if (hint) hint.classList.toggle('hidden', recent.length > 0);
  }
}
// Reproductor de partidas (Renier, 2026-12-28, como su ajedrez:
// Opciones/Chat/Analizar/Atrás/Adelante): «para cuando uno quiera
// ver sus errores» y «analizar como jugó el contrario». Solo al
// terminar: en cada paso se ven las fichas que tenía CADA quien en
// ese momento (también el contrario), la cadena/brazos, pases toc
// toc y conteo de cada data. Controles Atrás/Adelante, reproducir/
// pausa, velocidad, inicio/final y salir. Solo partidos nuevos
// desde esta versión: los anteriores no tienen grabación.
let replayState = null;
function replayModeName(mode) {
  return { parejas: "Dos Pa' Dos", '1v1': tx('k0092'), solo: tx('k0093'), tasajo: tx('k0094'), quincena: tx('k0095'), longana: tx('k0096') }[mode] || mode;
}
function replayClone(x) { return JSON.parse(JSON.stringify(x)); }
function replayRemoveTile(hand, tile) {
  const i = hand.findIndex((t) => (t[0] === tile[0] && t[1] === tile[1]) || (t[0] === tile[1] && t[1] === tile[0]));
  if (i >= 0) hand.splice(i, 1);
}
function replaySideLabel(replay, side) {
  if (side === null || side === undefined) return tx('k0138');
  const seats = replay.mode === 'parejas' ? [Number(side), Number(side) + 2] : [Number(side)];
  return seats.map((s) => replay.names[s] || (tx('k0139',{p0:(s)}))).join(' + ');
}
function replayScoresText(replay, scores) {
  if (!scores || !Object.keys(scores).length) return '';
  return Object.keys(scores).map((sd) => replaySideLabel(replay, sd) + ' ' + scores[sd]).join(' · ');
}
function replayBuildSteps(replay) {
  const steps = [];
  const names = replay.names;
  replay.hands.forEach((h) => {
    const hands = replayClone(h.init);
    let chain = [];
    let center = null;
    let arms = [];
    let scores = replayClone(h.scores || {});
    const snap = (text, extra) => steps.push({
      hand: h.hand, text, hands: replayClone(hands), chain: replayClone(chain),
      center: center ? center.slice() : null, arms: replayClone(arms),
      scores: replayClone(scores), ...(extra || {}),
    });
    snap(tx('k0140',{p0:(h.hand),p1:((h.leader !== null && h.leader !== undefined ? tx('k1085',{p0:(names[h.leader])}) : ''))}), { start: true });
    h.events.forEach((e) => {
      const name = names[e.seat] || (tx('k0139',{p0:(e.seat)}));
      if (e.t === 'play') {
        replayRemoveTile(hands[e.seat], e.tile);
        let donde = '';
        if (replay.mode === 'quincena') {
          if (!center) {
            center = e.tile.slice();
            arms = e.tile[0] === e.tile[1]
              ? ['E', 'W', 'N', 'S'].map((dir) => ({ dir, owner: null, open: e.tile[0], tiles: [], abierto: false }))
              : [{ dir: 'W', owner: null, open: e.tile[0], tiles: [], abierto: false }, { dir: 'E', owner: null, open: e.tile[1], tiles: [], abierto: false }];
            donde = tx('k1456');
          } else {
            const arm = arms.find((a) => a.dir === e.end) || arms[0];
            if (arm) { arm.tiles.push({ tile: e.tile, placed: e.placed, by: e.seat }); arm.open = e.placed[1]; }
            donde = tx('k0141',{p0:(({ E: tx('k1462'), W: tx('k1463'), N: tx('k1464'), S: tx('k1465') }[e.end] || e.end))});
          }
          if (e.score) {
            scores[e.seat] = (scores[e.seat] || 0) + e.score;
            donde += tx('k1411',{p0:(e.score),p1:(tx('k0142',{p0:((e.sum || 0))}))});
          }
        } else if (replay.mode === 'longana') {
          if (!center || e.end === 'C') {
            center = e.tile.slice();
            arms = names.map((_, owner) => ({ dir: '', owner, open: null, tiles: [], abierto: false }));
            donde = tx('k1456');
          } else {
            const arm = arms.find((a) => a.owner === e.arm) || arms[e.seat];
            if (arm) {
              arm.tiles.push({ tile: e.tile, placed: e.placed, by: e.seat });
              arm.open = e.placed[1];
              if (arm.owner === e.seat) arm.abierto = false;
            }
            donde = e.arm === e.seat ? tx('k0143') : tx('k0144',{p0:((names[e.arm] || ''))});
          }
        } else {
          const item = { tile: e.tile, placed: e.placed, end: e.end, by: e.seat, salida: !chain.length };
          if (!chain.length) { chain = [item]; donde = tx('k0145'); }
          else if (e.end === 'L') { chain.unshift(item); donde = tx('k1458'); }
          else { chain.push(item); donde = tx('k1457'); }
        }
        snap(tx('k1461', { p0: name, p1: e.tile[0], p2: e.tile[1], p3: donde }), { seat: e.seat, tile: e.tile });
      } else if (e.t === 'pass') {
        if (replay.mode === 'longana') {
          const arm = arms.find((a) => a.owner === e.seat);
          if (arm) arm.abierto = true;
        }
        snap('👊 ' + name + tx('k0146',{p0:((replay.mode === 'longana' ? tx('k1086') : ''))}), { seat: e.seat, pass: true });
      } else if (e.t === 'draw') {
        hands[e.seat].push(e.tile.slice());
        snap(name + tx('k0147',{p0:(e.tile[0]),p1:(e.tile[1])}), { seat: e.seat });
      } else if (e.t === 'steal') {
        replayRemoveTile(hands[e.victim], e.tile);
        hands[e.seat].push(e.tile.slice());
        snap(name + ' le roba a ciegas a ' + (names[e.victim] || '') + ': [' + e.tile[0] + '|' + e.tile[1] + '].', { seat: e.seat });
      } else if (e.t === 'swap') {
        (e.out || []).forEach((t) => replayRemoveTile(hands[e.seat], t));
        (e.in || []).forEach((t) => hands[e.seat].push(t.slice()));
        snap(name + ' cambia sus ' + (e.out || []).length + tx('k0148'), { seat: e.seat });
      } else if (e.t === 'exit') {
        snap('🏆 ' + name + tx('k0149'), { seat: e.seat });
      } else if (e.t === 'abandon') {
        snap('🚪 ' + name + tx('k0150'), { seat: e.seat });
      }
    });
    if (h.end) {
      const end = h.end;
      const finalHands = replayClone(end.finalHands || hands);
      for (let i = 0; i < hands.length; i++) hands[i] = finalHands[i] || [];
      if (end.running && Object.keys(end.running).length) scores = replayClone(end.running);
      const nota = end.kind === 'tie' ? tx('k0151')
        : end.capicua ? tx('k0152')
        : end.tranque ? tx('k0153')
        : end.kind === 'domino' || /Pegado/.test(end.kind || '') ? tx('k0154')
        : '';
      snap(tx('k0155',{p0:(h.hand),p1:(names.map((n, i) => n + tx('k1087',{p0:(((end.individual || [])[i] || 0))})).join(' · ')),p2:((end.winSide === null ? tx('k1088') : replaySideLabel(replay, end.winSide) + tx('k1412',{p0:(end.points)}))),p3:((nota ? ' ' + nota : ''))}), { count: true, individual: end.individual || [] });
    }
  });
  const f = replay.final || {};
  const last = steps[steps.length - 1];
  steps.push({
    hand: last ? last.hand : 0,
    text: f.placements && f.placements.length
      ? tx('k1413',{p0:(f.placements.map((s, i) => (i + 1) + '. ' + names[s]).join(' · ')),p1:((f.loserSeat !== null && f.loserSeat !== undefined ? tx('k0156',{p0:(names[f.loserSeat])}) : ''))})
      : tx('k0157',{p0:(replaySideLabel(replay, f.winnerSide)),p1:((f.sideScores ? ' (' + replayScoresText(replay, f.sideScores) + ').' : '.'))}),
    hands: last ? replayClone(last.hands) : names.map(() => []),
    chain: last ? replayClone(last.chain) : [],
    center: last ? last.center : null,
    arms: last ? replayClone(last.arms) : [],
    scores: f.sideScores && Object.keys(f.sideScores).length ? replayClone(f.sideScores) : (last ? replayClone(last.scores) : {}),
    final: true,
  });
  return steps;
}
function replayTileHtml(tile, cls) {
  return '<span class="tile mini replayTile ' + (cls || '') + '" title="[' + tile[0] + '|' + tile[1] + ']">' +
    tileFacesHTML(tile[0], tile[1]) + '</span>';
}

function replayEsUltima(st, tile) {
  return st.tile && tile[0] === st.tile[0] && tile[1] === st.tile[1];
}
function replayBoardHtml(replay, st, mySeat) {
  const boardEl = $('replayBoard');
  const W = Math.max(300, (boardEl.clientWidth || 720) - 24);
  const cs = getComputedStyle(document.documentElement);
  let L = parseFloat(cs.getPropertyValue('--tileL')) || 64;
  let T = parseFloat(cs.getPropertyValue('--tileT')) || 34;
  const tileDiv = (faces, x, y, w, h, cls, title) =>
    '<div class="tile replayMesaTile ' + cls + '" title="' + title + '" style="left:' + x + 'px;top:' + y +
    'px;width:' + w + 'px;height:' + h + 'px">' + tileFacesHTML(faces[0], faces[1]) + '</div>';
  if (st.center) {
    // Cruz como en la mesa: centro, brazos extremo con extremo,
    // dobles atravesados y giro en esquina si el brazo llega al borde.
    const total = st.arms.reduce((n, a) => n + a.tiles.length, 1);
    if (total > 22) { L = Math.min(L, 46); T = Math.round(L * 0.53); }
    if (total > 32) { L = Math.min(L, 38); T = Math.round(L * 0.53); }
    const dirs = { E: [1, 0], W: [-1, 0], N: [0, -1], S: [0, 1] };
    const n = st.arms.length;
    const base = mySeat === null || mySeat === undefined ? 0 : Number(mySeat);
    const dirDe = (arm) => {
      if (replay.mode !== 'longana') return arm.dir;
      const offset = ((arm.owner - base) % n + n) % n;
      return (n === 2 ? ['S', 'N'] : n === 3 ? ['S', 'E', 'N'] : ['S', 'E', 'N', 'W'])[offset];
    };
    const centerDbl = st.center[0] === st.center[1];
    const cw = centerDbl ? T : L, ch = centerDbl ? L : T;
    const cx = W / 2;
    const maxHalf = 190;
    const placed = [{ tile: st.center, placed: st.center, x: cx, y: 0, horiz: !centerDbl, dbl: centerDbl, dir: 'E', centro: true }];
    const rects = [{ x1: cx - cw / 2, x2: cx + cw / 2, y1: -ch / 2, y2: ch / 2 }];
    const labels = [];
    for (const arm of st.arms) {
      let dir = dirDe(arm);
      let ex = cx + dirs[dir][0] * (cw / 2);
      let ey = dirs[dir][1] * (ch / 2);
      if (dir === 'N' || dir === 'S') ex = cx;
      if (dir === 'E' || dir === 'W') ey = 0;
      for (const item of arm.tiles) {
        const dbl = item.tile[0] === item.tile[1];
        const giros = dir === 'E' ? ['S', 'N'] : dir === 'W' ? ['N', 'S'] : dir === 'N' ? ['E', 'W'] : ['W', 'E'];
        let elegido = null;
        for (const cand of [dir, ...giros]) {
          const horiz = (cand === 'E' || cand === 'W') ? !dbl : dbl;
          const w = horiz ? L : T, h = horiz ? T : L;
          const gx = cand === dir ? ex : ex + dirs[dir][0] * (T / 2);
          const gy = cand === dir ? ey : ey + dirs[dir][1] * (T / 2);
          const x = gx + dirs[cand][0] * (w / 2);
          const y = gy + dirs[cand][1] * (h / 2);
          const r = { x1: x - w / 2, x2: x + w / 2, y1: y - h / 2, y2: y + h / 2 };
          const dentro = r.x1 >= 2 && r.x2 <= W - 2 && r.y1 >= -maxHalf && r.y2 <= maxHalf;
          const choca = rects.some((o) => r.x1 < o.x2 - 1 && r.x2 > o.x1 + 1 && r.y1 < o.y2 - 1 && r.y2 > o.y1 + 1);
          if (dentro && !choca) { elegido = { cand, horiz, w, h, x, y, r }; break; }
          if (!elegido && dentro) elegido = { cand, horiz, w, h, x, y, r };
        }
        if (!elegido) {
          const horiz = (dir === 'E' || dir === 'W') ? !dbl : dbl;
          const w = horiz ? L : T, h = horiz ? T : L;
          const x = Math.max(w / 2 + 2, Math.min(W - w / 2 - 2, ex + dirs[dir][0] * (w / 2)));
          const y = Math.max(-maxHalf + h / 2, Math.min(maxHalf - h / 2, ey + dirs[dir][1] * (h / 2)));
          elegido = { cand: dir, horiz, w, h, x, y, r: { x1: x - w / 2, x2: x + w / 2, y1: y - h / 2, y2: y + h / 2 } };
        }
        dir = elegido.cand;
        placed.push({ tile: item.tile, placed: item.placed, x: elegido.x, y: elegido.y, horiz: elegido.horiz, dbl, dir });
        rects.push(elegido.r);
        ex = elegido.x + dirs[dir][0] * (elegido.w / 2);
        ey = elegido.y + dirs[dir][1] * (elegido.h / 2);
        if (dir === 'E' || dir === 'W') ey = elegido.y;
        if (dir === 'N' || dir === 'S') ex = elegido.x;
      }
      labels.push({ arm, dir, x: ex, y: ey });
    }
    const minTop = Math.min(...placed.map((t) => t.y - (t.horiz ? T : L) / 2));
    const maxBottom = Math.max(...placed.map((t) => t.y + (t.horiz ? T : L) / 2));
    let html = '<div class="replayMesa" style="height:' + (maxBottom - minTop) + 'px;--rT:' + T + 'px">';
    for (const t of placed) {
      const w = t.horiz ? L : T, h = t.horiz ? T : L;
      let a = t.placed[0], b = t.placed[1];
      if (t.dir === 'W' || t.dir === 'N') { a = t.placed[1]; b = t.placed[0]; }
      const cls = (t.horiz ? 'horiz ' : '') + (t.dbl ? 'double ' : '') +
        (t.centro ? 'replayCenter ' : '') + (replayEsUltima(st, t.tile) && !t.centro ? 'replayLast' : '');
      html += tileDiv([a, b], t.x - w / 2, t.y - h / 2 - minTop, w, h, cls, '[' + t.tile[0] + '|' + t.tile[1] + ']');
    }
    for (const lb of labels) {
      const nombre = replay.mode === 'longana'
        ? (replay.names[lb.arm.owner] || '') + (lb.arm.abierto ? tx('k0158') : '')
        : ({ E: 'derecho', W: 'izquierdo', N: 'arriba', S: 'abajo' }[lb.dir] || lb.dir);
      const lx = Math.max(44, Math.min(W - 44, lb.x + dirs[lb.dir][0] * 30));
      const ly = Math.max(12, Math.min(maxBottom - minTop - 12, lb.y - minTop + dirs[lb.dir][1] * 16));
      html += '<div class="armLabel replayArmLabel' + (lb.arm.abierto ? tx('k1414') : '') +
        '" style="left:' + lx + 'px;top:' + ly + 'px">' + escapeHtml(nombre) + '</div>';
    }
    return html + '</div>';
  }
  if (!st.chain.length) {
    return tx('k0159');
  }
  let anchorIdx = st.chain.findIndex((it) => it.salida);
  if (anchorIdx < 0) anchorIdx = Math.floor((st.chain.length - 1) / 2);
  const laid = computeChainLayout(st.chain, W, L, T, anchorIdx);
  let html = '<div class="replayMesa" style="height:' + laid.height + 'px;--rT:' + T + 'px">';
  for (const p of laid.pos) {
    const cls = (p.corner ? 'corner ' : p.dbl ? 'double ' : 'horiz' + (p.dir === -1 ? ' rev' : '') + ' ') +
      (replayEsUltima(st, p.c.tile) ? 'replayLast' : '');
    html += tileDiv(chainTileFaces(p), p.px, p.py, p.w, p.h, cls, '[' + p.c.tile[0] + '|' + p.c.tile[1] + ']');
  }
  return html + '</div>';
}
function replayRender() {
  if (!replayState) return;
  const { replay, steps, idx, mySeat } = replayState;
  const st = steps[idx];
  $('replayTitle').textContent = tx('k0160',{p0:(replayModeName(replay.mode)),p1:(replay.target)});
  $('replayMeta').textContent = replay.names.join(' · ') +
    (st.scores && Object.keys(st.scores).length ? ' — ' + replayScoresText(replay, st.scores) : '');
  $('replayText').textContent = st.text;
  $('replayProgress').textContent = tx('k0161',{p0:(st.hand),p1:(idx),p2:((steps.length - 1))});
  const range = $('replayRange');
  range.max = String(steps.length - 1); range.value = String(idx);
  $('replayBackBtn').disabled = idx <= 0;
  $('replayFwdBtn').disabled = idx >= steps.length - 1;
  $('replayStartBtn').disabled = idx <= 0;
  $('replayEndBtn').disabled = idx >= steps.length - 1;
  $('replayPlayBtn').textContent = replayState.playing ? '⏸ Pausa' : tx('k0162');
  $('replaySpeedBtn').textContent = tx('k0163',{p0:(String(replayState.speed).replace('.', ','))});
  // Mesa de verdad, igual que en la partida: misma geometría que
  // la cadena en vivo (salida al centro, extremo con extremo,
  // dobles atravesados, giro paralelo) y cruz en Quincena/Longana.
  $('replayBoard').innerHTML = replayBoardHtml(replay, st, mySeat);
  // Manos de todos en este momento: la clave pa' analizar al contrario.
  $('replayHands').innerHTML = tx('k0164',{p0:(replay.names.map((n, seat) => {
      const hand = st.hands[seat] || [];
      const pts = hand.reduce((s, t) => s + t[0] + t[1], 0);
      const yo = mySeat !== null && mySeat !== undefined && Number(mySeat) === seat;
      return '<div class="replayHandRow' + (st.seat === seat ? ' replayTurn' : '') + '">' +
        '<b>' + escapeHtml(n) + (yo ? tx('k0101') : '') + '</b>' +
        '<span class="replayTiles">' + (hand.length ? hand.map((t) => replayTileHtml(t)).join('') : tx('k1089')) + '</span>' +
        '<span class="replayPts">' + hand.length + tx('k1090',{p0:(pts)});
    }).join(''))});
}
function replayStopTimer() {
  if (replayState && replayState.timer) { clearInterval(replayState.timer); replayState.timer = null; }
  if (replayState) replayState.playing = false;
}
function replayGo(idx) {
  if (!replayState) return;
  replayState.idx = Math.max(0, Math.min(replayState.steps.length - 1, idx));
  if (replayState.idx >= replayState.steps.length - 1) replayStopTimer();
  replayRender();
}
function replayTogglePlay() {
  if (!replayState) return;
  if (replayState.playing) { replayStopTimer(); replayRender(); return; }
  if (replayState.idx >= replayState.steps.length - 1) replayState.idx = 0;
  replayState.playing = true;
  const tick = () => {
    if (!replayState || !replayState.playing) return;
    if (replayState.idx >= replayState.steps.length - 1) { replayStopTimer(); replayRender(); return; }
    replayState.idx += 1;
    if (replayState.idx >= replayState.steps.length - 1) replayStopTimer();
    replayRender();
  };
  replayState.timer = setInterval(tick, Math.round(1400 / replayState.speed));
  replayRender();
}
function openReplay(replay, mySeat) {
  if (!replay || !Array.isArray(replay.hands) || !replay.hands.length) return;
  replayStopTimer();
  replayState = {
    replay, steps: replayBuildSteps(replay), idx: 0,
    playing: false, timer: null, speed: 1,
    mySeat: mySeat === undefined ? null : mySeat,
  };
  $('replayBox').classList.remove('hidden');
  replayRender();
  $('replayBox').scrollTop = 0;
}
function closeReplay() {
  replayStopTimer();
  replayState = null;
  $('replayBox').classList.add('hidden');
}
$('replayCloseBtn').onclick = closeReplay;
$('replayBackBtn').onclick = () => { replayStopTimer(); replayGo(replayState.idx - 1); };
$('replayFwdBtn').onclick = () => { replayStopTimer(); replayGo(replayState.idx + 1); };
$('replayStartBtn').onclick = () => { replayStopTimer(); replayGo(0); };
$('replayEndBtn').onclick = () => { replayStopTimer(); replayGo(replayState.steps.length - 1); };
$('replayPlayBtn').onclick = replayTogglePlay;
$('replaySpeedBtn').onclick = () => {
  if (!replayState) return;
  const speeds = [0.5, 1, 1.5, 2, 3];
  const i = speeds.indexOf(replayState.speed);
  replayState.speed = speeds[(i + 1) % speeds.length];
  if (replayState.playing) { replayStopTimer(); replayTogglePlay(); } else replayRender();
};
$('replayRange').oninput = (ev) => { replayStopTimer(); replayGo(Number(ev.target.value)); };
document.addEventListener('keydown', (ev) => {
  if (!replayState || $('replayBox').classList.contains('hidden')) return;
  if (ev.key === 'ArrowLeft') { replayStopTimer(); replayGo(replayState.idx - 1); }
  else if (ev.key === 'ArrowRight') { replayStopTimer(); replayGo(replayState.idx + 1); }
  else if (ev.key === 'Escape') closeReplay();
  else if (ev.key === ' ') { ev.preventDefault(); replayTogglePlay(); }
});

// Accesos rápidos del inicio (Mi perfil / Estadísticas / Ranking):
// scroll suave a cada tarjeta, sin salir de la sala general.
// Pestañas dentro del perfil / Mi Dominó (Renier, 2026-12-30:
// «Incluidos dentro de alguna pestaña en el perfil»): Mi perfil y
// Estadísticas generales de todos los jugadores, sin salir de la
// tarjeta. La general va sin fotos y con máquinas fuera.

// Comunicación (Renier, 2026-12-30): dos opciones, chat de la sala
// general y correo interno del juego. El correo solo vive dentro
// de la app (sin email externo): bandeja con aviso de sin leer,
// general pa' todos e individual a un jugador, y solo el Fundador
// escribe. Sin fotos aquí, como el ranking.
let commTab = 'correo';
let generalChatMsgs = [];
let generalChatUnread = 0;
function showCommTab(tab) {
  commTab = tab === 'chat' ? 'chat' : 'correo';
  const chatPanel = $('commTabChat'); const mailPanel = $('commTabCorreo');
  if (chatPanel) chatPanel.classList.toggle('hidden', commTab !== 'chat');
  if (mailPanel) mailPanel.classList.toggle('hidden', commTab !== 'correo');
  document.querySelectorAll('.commTabBtn[data-comm-tab]').forEach((b) => {
    const active = b.dataset.commTab === commTab;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
  });
  if (commTab === 'chat') { generalChatUnread = 0; renderGeneralChat(); }
  if (commTab === 'correo') send({ type: 'pullaRefresh', ...identityPayload() });
  renderCommBadges();
}
document.querySelectorAll('.commTabBtn[data-comm-tab]').forEach((b) => {
  b.onclick = () => showCommTab(b.dataset.commTab);
});
function renderCommBadges() {
  const mail = (pulla && pulla.mail) || {};
  const unread = mail.unread || 0;
  const setBadge = (id, n) => {
    const el = $(id); if (!el) return;
    el.textContent = n ? String(n) : '';
    el.title = n ? tx('k1538', { p0: n }) : '';
    el.classList.toggle('hidden', !n);
  };
  const privUnread = (pulla && pulla.privateChat && pulla.privateChat.unread) || 0;
  setBadge('mailBadge', unread);
  setBadge('privateBadge', privUnread);
  setBadge('chatBadge', generalChatUnread + privUnread);
  setBadge('commBadge', unread + generalChatUnread + privUnread);
}
function fmtMailDate(at) {
  try { return new Intl.DateTimeFormat(i18nLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(at)); }
  catch (e) { return ''; }
}
function renderMail() {
  const list = $('mailList'); if (!list) return;
  const mail = (pulla && pulla.mail) || {};
  const inbox = mail.inbox || [];
  list.innerHTML = '';
  if (!inbox.length) {
    const p = document.createElement('p'); p.className = 'hint'; p.textContent = tx('k1521'); list.appendChild(p);
  }
  for (const m of inbox) {
    const row = document.createElement('div');
    row.className = 'mailRow' + (m.read ? '' : ' mailUnread');
    const head = document.createElement('button');
    head.type = 'button'; head.className = 'mailHeadBtn';
    head.innerHTML = '<span class="mailSubject">' + (m.read ? '📩 ' : '🔴 ') + escapeHtml(m.subject) + '</span>' +
      '<span class="mailMeta">' + escapeHtml(tx('k1536', { p0: m.fromName })) + ' · ' +
      escapeHtml(m.scope === 'general' ? tx('k1534') : tx('k1536')) + ' · ' + escapeHtml(fmtMailDate(m.at)) + '</span>';
    const body = document.createElement('div');
    body.className = 'mailBody hidden'; body.textContent = m.body;
    head.onclick = () => {
      body.classList.toggle('hidden');
      if (!m.read) { m.read = true; row.classList.remove('mailUnread'); send({ type: 'mailRead', id: m.id, ...identityPayload() }); }
    };
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'friendRemoveBtn mailDeleteBtn'; del.textContent = tx('k1537');
    del.onclick = () => send({ type: 'mailDelete', id: m.id, ...identityPayload() });
    row.appendChild(head); row.appendChild(body); row.appendChild(del);
    list.appendChild(row);
  }
  const compose = $('mailCompose');
  if (compose) compose.classList.toggle('hidden', !mail.canSend);
  if (mail.canSend) {
    const sel = $('mailTarget');
    const prev = sel.value;
    sel.innerHTML = '';
    for (const r of mail.recipients || []) {
      const opt = document.createElement('option');
      opt.value = r.id; opt.textContent = r.name;
      sel.appendChild(opt);
    }
    if (prev) sel.value = prev;
    $('mailTargetWrap').classList.toggle('hidden', $('mailScope').value !== 'individual');
  }
}
function renderGeneralChat() {
  const list = $('generalChatList'); if (!list) return;
  list.innerHTML = '';
  if (!generalChatMsgs.length) {
    const p = document.createElement('p'); p.className = 'hint'; p.textContent = tx('k1548'); list.appendChild(p);
  }
  for (const m of generalChatMsgs) {
    const row = document.createElement('div'); row.className = 'generalChatRowMsg';
    row.innerHTML = '<b>' + escapeHtml(m.fromName) + ':</b> <span>' + escapeHtml(m.text) + '</span> <span class="mailMeta">' + escapeHtml(fmtMailDate(m.at)) + '</span>';
    list.appendChild(row);
  }
  list.scrollTop = list.scrollHeight;
}
function addGeneralChatMsg(m) {
  if (!m || generalChatMsgs.some((x) => x.id === m.id)) return;
  generalChatMsgs = [...generalChatMsgs, m].slice(-50);
  const mine = pulla && m.fromName === pulla.name;
  if (commTab !== 'chat' && !mine) { generalChatUnread += 1; pullaToast(tx('k1549')); }
  renderGeneralChat(); renderCommBadges();
}
function renderComm() {
  if (pulla && Array.isArray(pulla.generalChat)) {
    const known = new Set(generalChatMsgs.map((m) => m.id));
    for (const m of pulla.generalChat) if (!known.has(m.id)) generalChatMsgs.push(m);
    generalChatMsgs = generalChatMsgs.sort((a, b) => a.at - b.at).slice(-50);
  }
  renderMail(); renderGeneralChat(); renderPrivateChat(false); renderCommPeople(); renderFriendSearch(); renderCommBadges();
}

// Privado entre amigos y gente de la casa (Renier, 2026-12-30):
// por Comunicación se solicita amistad y, ya amigos, se habla en
// privado o en el chat de la sala. Sin fotos aquí.
let chatSubTab = 'sala';
let privateWithId = null;
function showChatSubTab(tab) {
  chatSubTab = tab === 'privado' ? 'privado' : 'sala';
  $('chatTabSala').classList.toggle('hidden', chatSubTab !== 'sala');
  $('chatTabPrivado').classList.toggle('hidden', chatSubTab !== 'privado');
  document.querySelectorAll('.commSubBtn[data-chat-tab]').forEach((b) => {
    const active = b.dataset.chatTab === chatSubTab;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
  });
  if (chatSubTab === 'privado') renderPrivateChat(true);
}
document.querySelectorAll('.commSubBtn[data-chat-tab]').forEach((b) => {
  b.onclick = () => showChatSubTab(b.dataset.chatTab);
});
function privateFriends() {
  return ((pulla && pulla.commPeople) || []).filter((x) => x.friendState === 'amigos');
}
function renderPrivateChat(markRead) {
  const sel = $('privateTarget'); const list = $('privateChatList');
  if (!sel || !list) return;
  const friends = privateFriends();
  const prev = privateWithId || sel.value;
  sel.innerHTML = '';
  for (const f of friends) {
    const opt = document.createElement('option');
    opt.value = f.id; opt.textContent = f.name;
    sel.appendChild(opt);
  }
  if (prev && friends.some((f) => f.id === prev)) sel.value = prev;
  privateWithId = sel.value || null;
  list.innerHTML = '';
  if (!friends.length) {
    const p = document.createElement('p'); p.className = 'hint'; p.textContent = tx('k1564'); list.appendChild(p);
    return;
  }
  const msgs = ((pulla && pulla.privateChat && pulla.privateChat.messages) || [])
    .filter((m) => m.withId === privateWithId);
  if (!msgs.length) {
    const p = document.createElement('p'); p.className = 'hint'; p.textContent = tx('k1558'); list.appendChild(p);
  }
  for (const m of msgs) {
    const row = document.createElement('div'); row.className = 'generalChatRowMsg';
    row.innerHTML = '<b>' + escapeHtml(m.fromName) + ':</b> <span>' + escapeHtml(m.text) + '</span> <span class="mailMeta">' + escapeHtml(fmtMailDate(m.at)) + '</span>';
    list.appendChild(row);
  }
  list.scrollTop = list.scrollHeight;
  if (markRead && privateWithId && pulla && pulla.privateChat && pulla.privateChat.unread) {
    send({ type: 'privateRead', withId: privateWithId, ...identityPayload() });
  }
}
function renderCommPeople() {
  const list = $('commPeopleList'); if (!list) return;
  list.innerHTML = '';
  for (const person of (pulla && pulla.commPeople) || []) {
    const row = document.createElement('div'); row.className = 'presenceRow';
    const left = document.createElement('span'); left.className = 'presenceName';
    left.innerHTML = '<b>' + escapeHtml(person.name) + '</b>';
    row.appendChild(left);
    const fctl = friendControl(person.friendState, person.id, person.name);
    if (fctl) row.appendChild(fctl);
    if (person.friendState === 'amigos') {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'presenceBtn'; btn.textContent = tx('k1563');
      btn.onclick = () => { privateWithId = person.id; showCommTab('chat'); showChatSubTab('privado'); };
      row.appendChild(btn);
    }
    list.appendChild(row);
  }
}

// Invitar amigos, enlace de desafío y buscar por nombre
// (Renier, 2027-01-01, como su foto pero sin contactos ni
// Facebook): compartir del móvil o copiar el enlace.
function appLink() { return HOST_LOCAL ? 'https://' + SERVIDOR + '/' : location.origin + location.pathname; }
function compartirTexto(texto, url) {
  const msg = $('friendInviteMsg');
  const Share = capPlugin('Share');
  if (Share) { uiSound('share'); Share.share({ title: tx('k1587'), text: texto, url, dialogTitle: tx('k1587') }).catch(() => {}); return; }
  if (navigator.share) { uiSound('share'); navigator.share({ title: tx('k1587'), text: texto, url }).catch(() => {}); return; }
  uiSound('copy');
  if (navigator.clipboard) navigator.clipboard.writeText(texto);
  if (msg) msg.textContent = tx('k1586');
}
if ($('inviteFriendsBtn')) $('inviteFriendsBtn').onclick = () => {
  const url = appLink();
  compartirTexto(tx('k1583', { p0: url }), url);
};
if ($('challengeLinkBtn')) $('challengeLinkBtn').onclick = () => {
  const msg = $('friendInviteMsg');
  if (state && state.code) {
    const url = appLink() + '?sala=' + state.code;
    compartirTexto(tx('k0321', { p0: state.code, p1: url }), url);
  } else {
    if (msg) msg.textContent = tx('k1584');
    const b = $('createBtn'); if (b) b.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
};
function renderFriendSearch() {
  const input = $('friendSearchInput'); const list = $('friendSearchResults');
  if (!input || !list) return;
  const q = input.value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  list.innerHTML = '';
  if (!q) { list.classList.add('hidden'); return; }
  list.classList.remove('hidden');
  const gente = ((pulla && pulla.commPeople) || []).filter((person) =>
    String(person.name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q));
  if (!gente.length) {
    const p = document.createElement('p'); p.className = 'hint'; p.textContent = tx('k1585');
    list.appendChild(p); return;
  }
  for (const person of gente.slice(0, 20)) {
    const row = document.createElement('div'); row.className = 'presenceRow';
    const left = document.createElement('span'); left.className = 'presenceName';
    left.innerHTML = '<b>' + escapeHtml(person.name) + '</b>';
    row.appendChild(left);
    const fctl = friendControl(person.friendState, person.id, person.name);
    if (fctl) row.appendChild(fctl);
    list.appendChild(row);
  }
}
if ($('friendSearchInput')) $('friendSearchInput').addEventListener('input', renderFriendSearch);

$('privateTarget').onchange = () => { privateWithId = $('privateTarget').value; renderPrivateChat(true); };
function sendPrivateChatMsg() {
  const input = $('privateChatInput');
  const text = input.value.trim();
  if (!text || !privateWithId) return;
  const n = myName(); if (!n) return;
  withNormas(() => { send({ type: 'privateChatSend', targetId: privateWithId, text, ...identityPayload(), name: n }); input.value = ''; });
}
$('privateChatSendBtn').onclick = sendPrivateChatMsg;
$('privateChatInput').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); sendPrivateChatMsg(); } });

$('mailScope').onchange = () => { $('mailTargetWrap').classList.toggle('hidden', $('mailScope').value !== 'individual'); };
$('mailCompose').onsubmit = (ev) => {
  ev.preventDefault();
  const scope = $('mailScope').value;
  const subject = $('mailSubject').value.trim();
  const body = $('mailBody').value.trim();
  const msgEl = $('mailComposeMsg');
  if (!subject || !body) { msgEl.textContent = tx('k1539'); return; }
  if (scope === 'individual' && !$('mailTarget').value) { msgEl.textContent = tx('k1540'); return; }
  msgEl.textContent = '';
  send({ type: 'mailSend', scope, targetId: scope === 'individual' ? $('mailTarget').value : null, subject, body, ...identityPayload() });
};
$('mailReadAllBtn').onclick = () => send({ type: 'mailReadAll', ...identityPayload() });
function sendGeneralChat() {
  const input = $('generalChatInput');
  const text = input.value.trim();
  if (!text) return;
  const n = myName(); if (!n) return;
  withNormas(() => { send({ type: 'generalChatSend', text, ...identityPayload(), name: n }); input.value = ''; });
}
$('generalChatSendBtn').onclick = sendGeneralChat;
$('generalChatInput').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); sendGeneralChat(); } });

function showProfileTab(tab) {
  const general = tab === 'general';
  const minePanel = $('profileTabMine'); const generalPanel = $('profileTabGeneral');
  if (minePanel) minePanel.classList.toggle('hidden', general);
  if (generalPanel) generalPanel.classList.toggle('hidden', !general);
  document.querySelectorAll('.profileTabBtn[data-profile-tab]').forEach((b) => {
    const active = b.dataset.profileTab === (general ? 'general' : 'mine');
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
  });
  if (general) renderGeneralStats();
}
document.querySelectorAll('.profileTabBtn[data-profile-tab]').forEach((b) => {
  b.onclick = () => showProfileTab(b.dataset.profileTab);
});
document.querySelectorAll('.quickBtn[data-goto]').forEach((b) => {
  b.onclick = () => {
    const dest = $(b.dataset.goto);
    if (dest) dest.scrollIntoView({ behavior: 'smooth', block: 'start' });
    // Comunicación: refrescar la bandeja al abrirla, pa' que el
    // correo que llegó con la app abierta se vea sin recargar.
    if (b.dataset.goto === 'commBox') send({ type: 'pullaRefresh', ...identityPayload() });
  };
});
// Código de jugador: copiar el mío y recuperar mi historial en
// este aparato. Es privado como una contraseña: solo se pinta en
// mi tarjeta, nunca en ranking, conectados ni cara a cara.
$('copyCodeBtn').onclick = async () => { uiSound('copy');
  const code = pulla && pulla.playerCode;
  const btn = $('copyCodeBtn');
  if (!code) { $('recoverMsg').textContent = tx('k0165'); return; }
  try { await navigator.clipboard.writeText(code); btn.textContent = '✓ Copiado'; }
  catch (e) {
    const ta = document.createElement('textarea');
    ta.value = code; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); btn.textContent = '✓ Copiado'; } catch (e2) { btn.textContent = tx('k0166'); }
    ta.remove();
  }
  setTimeout(() => { btn.textContent = tx('k0167'); }, 2000);
};
$('recoverBtn').onclick = () => {
  const code = $('recoverCode').value.trim().toUpperCase();
  const msgEl = $('recoverMsg');
  if (!code) { msgEl.textContent = tx('k0168'); return; }
  if (pulla && pulla.playerCode && code.replace(/[^A-Z0-9]/g, '') === pulla.playerCode.replace(/[^A-Z0-9]/g, '')) {
    msgEl.textContent = tx('k0169'); return;
  }
  const st = (pulla && pulla.stats) || {};
  const tengoHistorial = (st.won || 0) + (st.lost || 0) > 0 || (pulla && (pulla.lifetime || 0) > 0);
  if (tengoHistorial && !confirm(tx('k0170'))) return;
  msgEl.textContent = tx('k0171');
  send({ type: 'recoverCode', code });
};
function applyRecovered(msg) {
  const msgEl = $('recoverMsg');
  if (!msg || !msg.ok) {
    // Código falso: error claro y no se toca nada de este aparato.
    if (msgEl) msgEl.textContent = (msg && msg.message) || tx('k0172');
    return;
  }
  pid = msg.pid;
  try {
    localStorage.setItem('dominoPid', pid);
    localStorage.setItem('dominoPulla', JSON.stringify(msg.backup || {}));
    if (msg.name) localStorage.setItem('dominoName', msg.name);
    if (msg.avatar) localStorage.setItem('dominoFotoPerfil', msg.avatar);
    else localStorage.removeItem('dominoFotoPerfil');
  } catch (e) { /* queda para esta visita */ }
  if (msg.name) { $('name').value = msg.name; recordarNick(msg.name); }
  myAvatar = msg.avatar || null;
  $('recoverCode').value = '';
  if (msgEl) msgEl.textContent = msg.message || tx('k0173');
  renderAvatarBtn();
  sendHello();
}
// Unificar cuentas (Renier, 2026-12-27: Máster + Mrkubichi =
// Master K). Primero se revisa qué se suma y se confirma con
// calma; solo con el código secreto de la otra cuenta.
let pendingMergeCode = null;
$('mergeBtn').onclick = () => {
  const code = $('mergeCode').value.trim().toUpperCase();
  const msgEl = $('mergeMsg');
  if (!code) { msgEl.textContent = tx('k0174'); return; }
  if (pulla && pulla.playerCode && code.replace(/[^A-Z0-9]/g, '') === pulla.playerCode.replace(/[^A-Z0-9]/g, '')) {
    msgEl.textContent = tx('k0175'); return;
  }
  pendingMergeCode = code;
  msgEl.textContent = tx('k0176');
  send({ type: 'mergePreview', code, ...identityPayload() });
};
function confirmMerge(msg) {
  const msgEl = $('mergeMsg');
  if (!msg || !msg.ok) {
    pendingMergeCode = null;
    if (msgEl) msgEl.textContent = (msg && msg.message) || tx('k0177');
    return;
  }
  const cur = msg.current || {}; const src = msg.source || {};
  const newName = $('mergeName').value.trim().slice(0, 20);
  const nombreFinal = newName || cur.name || tx('k1459');
  const texto = tx('k0178',{p0:(cur.name),p1:((cur.balance || 0)),p2:((cur.won || 0)),p3:((cur.lost || 0)),p4:((cur.friends || 0)),p5:(src.name),p6:((src.balance || 0)),p7:((src.won || 0)),p8:((src.lost || 0)),p9:((src.friends || 0)),p10:((src.tapetes || 0)),p11:((src.phrases || 0)),p12:(nombreFinal),p13:(src.name)});
  if (!confirm(texto)) {
    pendingMergeCode = null;
    if (msgEl) msgEl.textContent = tx('k0179');
    return;
  }
  if (msgEl) msgEl.textContent = tx('k0180');
  send({ type: 'mergeAccounts', code: pendingMergeCode, newName, ...identityPayload() });
  pendingMergeCode = null;
}
function applyMergeResult(msg) {
  const msgEl = $('mergeMsg');
  if (!msg || !msg.ok) {
    if (msgEl) msgEl.textContent = (msg && msg.message) || tx('k0181');
    return;
  }
  if (msg.name) {
    $('name').value = msg.name;
    try { localStorage.setItem('dominoName', msg.name); } catch (e) {}
    recordarNick(msg.name);
  }
  $('mergeCode').value = '';
  if (msgEl) msgEl.textContent = msg.message || tx('k0182');
  pullaToast(msg.message || tx('k0182'));
  vibrar(200);
  sendHello();
}
// Tienda de la casa (Renier, 2026-12-27: «deberia haber una
// pestaña tienda»): una sola vista con tapetes coleccionables,
// frases premium y soportes, precios en P, comprado/candado y
// sello Fundador. La misma tienda se pinta en Tu Pulla y en la
// pestaña 🛒 Tienda, con la misma compra de siempre: comprar
// funciona también desde la sala general, sin entrar en sala.
function renderShop(shop) {
  if (!shop || !pulla) return;
  shop.innerHTML = '';
  const nav=document.createElement('div');nav.className='shopNav';
  [['tapetes',tx('k0183')],['avatares',tx('k1442')],['fichas',tx('k0184')],['stickers',tx('k1443')],['insignias',tx('k0185')],['efectos',tx('k0186')],['placas',tx('k0187')],['sonidos',tx('k0188')]].forEach(([slug,label])=>{const b=document.createElement('button');b.type='button';b.className='shopNavBtn';b.textContent=label;b.onclick=()=>{const t=shop.querySelector('[data-shop-section="'+slug+'"]');if(t)t.scrollIntoView({behavior:'smooth',block:'start'});};nav.appendChild(b);});
  shop.appendChild(nav);
  const note=document.createElement('p');note.className='hint shopHint';note.textContent=tx('k0190');shop.appendChild(note);
  const section = (title, hint, slug) => {
    const h = document.createElement('h4');
    h.className = 'shopSection'; h.textContent = title; if(slug)h.dataset.shopSection=slug;
    shop.appendChild(h);
    if (hint) {
      const p = document.createElement('p');
      p.className = 'hint shopHint'; p.textContent = hint;
      shop.appendChild(p);
    }
    const grid = document.createElement('div');
    grid.className = 'pullaShop';
    shop.appendChild(grid);
    return grid;
  };
  const priceBtn = (cls, dataAttr, id, price) =>
    '<button class="rackBtn ' + cls + '" ' + dataAttr + '="' + id + '"' + (pulla.balance < price ? ' disabled' : '') +
    '>🔒 <img class="coinMini" src="assets/pulla.png" alt=""> ' + price + ' P</button>';
  // Tapetes coleccionables por Pullas.
  const tapGrid = section(tx('k0191'), tx('k0192'),'tapetes');
  // Socio Fundador con la elección pendiente: botón claro aquí
  // (Tienda y Tu Pulla pintan la misma tienda) pa' elegir su
  // tapete de regalo cuando quiera, si cerró el aviso sin elegir.
  if (pulla.socioRegalo && pulla.socioRegalo.pendienteEleccion) {
    const banner = document.createElement('div');
    banner.className = 'socioElegirBanner';
    banner.innerHTML = tx('k0193');
    tapGrid.parentNode.insertBefore(banner, tapGrid);
    banner.querySelector('.socioElegirBtn').onclick = () => openSocioAviso();
  }
  const tapOwned = (pulla.tapetes && pulla.tapetes.owned) || [];
  ((pulla.tapetes && pulla.tapetes.catalog) || []).forEach((tp) => {
    const d = document.createElement('div');
    d.className = 'rackCard tapeteCard';
    const has = tapOwned.includes(tp.id);
    const esEdicionTester = !!(pulla.socioRegalo && pulla.socioRegalo.edicionTester === tp.id);
    d.innerHTML = '<div class="rackPreview tapetePreview-' + tp.id + '">' + (esEdicionTester ? tx('k0194') : '') + '<span class="rackTiles">▮▮▮</span></div>' +
      '<b>' + escapeHtml(tp.name) + '</b><p>' + escapeHtml(tp.desc) + '</p>' +
      (has ? '<span class="rackState">' + (pulla.founder ? tx('k0195') : (pulla.socioRegalo && pulla.socioRegalo.elegido && pulla.socioRegalo.tapete === tp.id ? tx('k0196') : (pulla.socioRegalo && pulla.socioRegalo.pendienteEleccion && pulla.socioRegalo.tapete === tp.id ? tx('k0197') : tx('k1444')))) + '</span>' +
        tx('k0198',{p0:(tp.id),p1:((myTapete === tp.id ? tx('k1091') : tx('k1092')))})
        : ((pulla.socioRegalo && pulla.socioRegalo.pendienteEleccion)
          ? tx('k0199',{p0:(tp.id),p1:(priceBtn('buyTapete', 'data-tapete', tp.id, tp.price))})
          : priceBtn('buyTapete', 'data-tapete', tp.id, tp.price)));
    tapGrid.appendChild(d);
  });
  // Marcos de avatar por Pullas: compra una vez, se equipa uno y
  // los demás lo ven en tu foto de la sala de espera.
  const marcoGrid = section(tx('k0200'), tx('k0201'),'avatares');
  const marcosOwned = (pulla.marcos && pulla.marcos.owned) || [];
  const marcoSel = (pulla.marcos && pulla.marcos.selected) || null;
  const miNombre = ($('name').value || localStorage.getItem('dominoName') || tx('k0009')).trim() || tx('k0009');
  ((pulla.marcos && pulla.marcos.catalog) || []).forEach((mk) => {
    const d = document.createElement('div');
    d.className = 'rackCard marcoCard' + (marcoSel === mk.id ? ' using' : '');
    const has = marcosOwned.includes(mk.id);
    d.innerHTML = '<div class="marcoPreview">' + avatarHTML({ name: miNombre, avatar: myAvatar, bot: false, frame: mk.id }) + '</div>' +
      '<b>' + escapeHtml(mk.name) + '</b><p>' + escapeHtml(mk.desc) + '</p>' +
      (has
        ? (marcoSel === mk.id
          ? '<span class="rackState">' + (pulla.founder ? tx('k0202') : '') + tx('k0203')
          : '<span class="rackState">' + (pulla.founder ? tx('k0195') : tx('k1444')) + tx('k0204',{p0:(mk.id)}))
        : (mk.founderOnly
          ? tx('k0205')
          : priceBtn('buyMarco', 'data-marco', mk.id, mk.price)));
    marcoGrid.appendChild(d);
  });
  const cosmeticoGrid=(title,hint,slug,kind,data,preview)=>{const grid=section(title,hint,slug);const owned=(data&&data.owned)||[];const sel=(data&&data.selected)||null;((data&&data.catalog)||[]).forEach((it)=>{const d=document.createElement('div');d.className='rackCard cosmeticoCard'+(sel===it.id?' using':'');const has=owned.includes(it.id);d.innerHTML=preview(it)+'<b>'+escapeHtml(it.name)+'</b><p>'+escapeHtml(it.desc)+'</p>'+(has?(sel===it.id?'<span class="rackState">'+(pulla.founder?tx('k0202'):'')+tx('k0206',{p0:(kind)}):'<span class="rackState">'+(pulla.founder?tx('k0195'):tx('k1444'))+tx('k0207',{p0:(kind),p1:(it.id)})):priceBtn('buyCosmetico','data-kind',kind,it.price).replace('data-kind="'+kind+'"','data-kind="'+kind+'" data-id="'+it.id+'"'));grid.appendChild(d);});return grid;};
  cosmeticoGrid(tx('k0210'),tx('k0211'),'fichas','ficha',pulla.fichas,(it)=>tx('k0212',{p0:(it.id),p1:(tileFacesHTML(9,6))}));
  // Soportes de fichas por Pullas.
  const rackGrid = section(tx('k0213'), tx('k0214') + (pulla.socioFundador ? ' ' + tx('k1499') : ''));
  const owned = (pulla.racks && pulla.racks.owned) || ['madera'];
  const selected = (pulla.racks && pulla.racks.selected) || 'madera';
  ((pulla.racks && pulla.racks.catalog) || []).forEach((r) => {
    const d = document.createElement('div');
    d.className = 'rackCard' + (selected === r.id ? ' using' : '');
    const has = owned.includes(r.id);
    const esRegaloSocio = !!(pulla.socioRegalo && (pulla.socioRegalo.soportes || []).includes(r.id));
    d.innerHTML = '<div class="rackPreview rack-' + r.id + '"><span class="rackTiles">▮▮▮</span></div>' +
      '<b>' + escapeHtml(r.name) + '</b><p>' + escapeHtml(r.desc) + '</p>' +
      (has
        ? (selected === r.id
          ? (pulla.founder ? '<span class="rackState">' + tx('k0202') + '</span>' + tx('k0215') : (esRegaloSocio ? tx('k1496') : tx('k0215')))
          : (pulla.founder ? '<span class="rackState">' + tx('k0195') + '</span>' + tx('k0216',{p0:(r.id)}).replace(/<span class="rackState">[^<]*<\/span>/, '') : (esRegaloSocio ? tx('k1495',{p0:(r.id)}) : tx('k0216',{p0:(r.id)}))))
        : priceBtn('buy', 'data-rack', r.id, r.price));
    rackGrid.appendChild(d);
  });
  // Frases premium por Pullas: compra una vez.
  const fraseGrid = section(tx('k0217'), tx('k0218'),'stickers');
  // Stickers nuevos sin cara (Renier, 2026-12-30), uno solo de
  // cada: Zapato/Pollona/Culillo ocupan el sitio de los especiales
  // con su cara, sin duplicados en Tienda ni en el chat.
  const stickersOwned = (pulla.stickers && pulla.stickers.owned) || [];
  const stickersCatalogo = (pulla.stickers && pulla.stickers.catalog) || [];
  // Todos los stickers se ven en la Tienda, uno solo de cada
  // (Renier, 2026-12-30: «No veo ningún sticker dentro de la
  // tienda? Me refiero a los otros»): los 15 incluidos salen con
  // su imagen y «Incluido ✓» —antes la sección solo pintaba las
  // frases y los incluidos no se dibujaban— y los 8 de Tienda a
  // 100 P. Mismo orden que el panel del chat.
  STICKERS().forEach(([id, label]) => {
    const st = stickersCatalogo.find((x) => x.id === id);
    const d = document.createElement('div');
    d.className = 'rackCard stickerCard';
    d.dataset.sticker = id;
    if (!st) {
      d.innerHTML = '<img class="stickerShopImg" src="assets/stickers/' + id + '.webp" alt="">' +
        '<b>' + escapeHtml(label) + '</b><span class="rackState">' + tx('k0225') + '</span>';
    } else {
      const has = stickersOwned.includes(st.id);
      d.innerHTML = '<img class="stickerShopImg" src="assets/stickers/' + st.id + '.webp" alt="">' +
        '<b>' + escapeHtml(st.name) + '</b><p>' + escapeHtml(st.desc) + '</p>' +
        (has ? '<span class="rackState">' + (pulla.founder ? tx('k0195') : tx('k1444')) + '</span>'
          : priceBtn('buySticker', 'data-sticker', st.id, st.price));
    }
    fraseGrid.appendChild(d);
  });
  const frasesOwned = (pulla.phrases && pulla.phrases.owned) || [];
  Object.entries((pulla.phrases && pulla.phrases.premium) || FRASES_PREMIUM).forEach(([id, price]) => {
    const txt = (REACCIONES_FINAL().flatMap(([, , l]) => l).find(([i]) => i === id) || [id, id])[1];
    const d = document.createElement('div');
    d.className = 'rackCard fraseCard';
    const has = frasesOwned.includes(id);
    d.innerHTML = '<b>' + escapeHtml(txt) + tx('k0219',{p0:((has ? '<span class="rackState">' + (pulla.founder ? tx('k0195') : 'Desbloqueada ✓') + '</span>'
        : priceBtn('buyFrase', 'data-phrase', id, price)))});
    fraseGrid.appendChild(d);
  });
  cosmeticoGrid(tx('k0220'),tx('k0221'),'insignias','insignia',pulla.insignias,(it)=>'<div class="insigniaPreview">'+insigniaHTML(it.id)+'</div>');
  const efectoGrid=section(tx('k0222'),tx('k0223'),'efectos');
  [[tx('k1418'),tx('k0224'),tx('k0225')],[tx('k1419'),tx('k0226'),tx('k0225')],[tx('k1420'),tx('k0227'),tx('k0228')]].forEach(([t,d,st])=>{const el=document.createElement('div');el.className='rackCard';el.innerHTML='<b>'+t+'</b><p>'+d+'</p><span class="rackState">'+st+'</span>';efectoGrid.appendChild(el);});
  cosmeticoGrid(tx('k0229'),tx('k0230'),'placas','placa',pulla.placas,(it)=>'<div class="placaPreview">'+placaNameHTML(miNombre,it.id)+'</div>');
  const sonidoGrid=section(tx('k0188'),tx('k0231'),'sonidos');
  [[tx('k1421'),tx('k0232'),tx('k0225')],[tx('k1422'),tx('k0233'),tx('k0228')]].forEach(([t,d,st])=>{const el=document.createElement('div');el.className='rackCard';el.innerHTML='<b>'+t+'</b><p>'+d+'</p><span class="rackState">'+st+'</span>';sonidoGrid.appendChild(el);});
  shop.querySelectorAll('.buyCosmetico').forEach((b)=>{b.onclick=()=>send({type:'buyCosmetico',kind:b.dataset.kind,id:b.dataset.id,...identityPayload()});});
  shop.querySelectorAll('.useCosmetico').forEach((b)=>{b.onclick=()=>send({type:'selectCosmetico',kind:b.dataset.kind,id:b.dataset.id,...identityPayload()});});
  shop.querySelectorAll('.buyTapete').forEach((b) => { b.onclick = () => send({ type: 'buyTapete', tapete: b.dataset.tapete, ...identityPayload() }); });
  shop.querySelectorAll('.socioGiftBtn').forEach((b) => { b.onclick = () => openSocioAviso(b.dataset.tapete); });
  shop.querySelectorAll('.buyMarco').forEach((b) => { b.onclick = () => send({ type: 'buyMarco', marco: b.dataset.marco, ...identityPayload() }); });
  shop.querySelectorAll('.useMarco').forEach((b) => { b.onclick = () => send({ type: 'selectMarco', marco: b.dataset.marco, ...identityPayload() }); });
  shop.querySelectorAll('.useTapete').forEach((b) => { b.onclick = () => { applyTapete(b.dataset.tapete, true); try { renderPulla(); } catch (e) {} }; });
  shop.querySelectorAll('.buyFrase').forEach((b) => { b.onclick = () => send({ type: 'buyPhrase', phrase: b.dataset.phrase, ...identityPayload() }); });
  shop.querySelectorAll('.buySticker').forEach((b) => { b.onclick = () => send({ type: 'buySticker', sticker: b.dataset.sticker, ...identityPayload() }); });
  shop.querySelectorAll('.rackBtn.buy').forEach((b) => { b.onclick = () => send({ type: 'buyRack', rack: b.dataset.rack, ...identityPayload() }); });
  shop.querySelectorAll('.useRack').forEach((b) => { b.onclick = () => send({ type: 'selectRack', rack: b.dataset.rack, ...identityPayload() }); });
}
function openTienda() {
  // Renier en vivo (2026-12-27): «toco en tienda y no sale nada».
  // La tienda se abre y se ve al momento; pintar el saldo y
  // pedir refresco va después, nunca antes de mostrarla.
  const box = $('tiendaBox');
  box.classList.remove('hidden');
  box.scrollTop = 0;
  try { renderPulla(); } catch (e) {}
  send({ type: 'pullaRefresh', ...identityPayload() });
  const close = $('tiendaClose'); if (close) close.focus({ preventScroll: true });
}
function closeTienda() { $('tiendaBox').classList.add('hidden'); }

function socioAvisoHTML() {
  const r = pulla && pulla.socioRegalo;
  if (r && r.pendienteEleccion && r.tapete) return tx('k0234',{p0:(escapeHtml(socioTapeteNombre(r.tapete)))}) + '<br>' + tx('k1499');
  if (r && r.pendienteEleccion) return tx('k0235') + '<br>' + tx('k1499');
  if (r && r.elegido) return tx('k0236',{p0:(escapeHtml(socioTapeteNombre(r.tapete)))}) + '<br>' + tx('k1499');
  return tx('k0237') + '<br>' + tx('k1499');
}
function renderPulla() {
  const chip = $('pullaChip');
  renderRanking();
  renderGeneralStats();
  renderVersus();
  renderMiDomino();
  renderComm();
  if (pulla && pulla.friends) renderFriends(pulla.friends);
  if (!pulla) { chip.classList.add('hidden'); return; }
  chip.classList.remove('hidden');
  $('pullaBalance').textContent = pulla.balance;
  const faviso = $('fundadorAviso'); if (faviso) faviso.classList.toggle('hidden', !pulla.founder);
  const saviso = $('socioAviso'); if (saviso) { saviso.classList.toggle('hidden', !pulla.socioFundador); saviso.innerHTML = socioAvisoHTML(); }
  chip.classList.toggle('canClaim', !!pulla.canClaim);
  $('pullaDot').classList.toggle('hidden', !pulla.canClaim);
  // Panel
  $('pullaSaldo').textContent = pulla.balance;
  const rk = pulla.rank || {};
  $('pullaRank').textContent = rk.name || '';
  $('pullaRankNext').textContent = rk.next
    ? tx('k0238',{p0:(Math.max(0, rk.nextMin - pulla.lifetime)),p1:(rk.next),p2:(pulla.lifetime)})
    : tx('k0239',{p0:(rk.name),p1:(pulla.lifetime)});
  const pct = rk.next ? Math.min(100, Math.round(((pulla.lifetime - rk.min) / (rk.nextMin - rk.min)) * 100)) : 100;
  $('pullaRankBar').style.width = pct + '%';
  $('pullaStreak').textContent = pulla.canClaim
    ? tx('k0240',{p0:(pulla.cycleDay),p1:(pulla.todayReward)})
    : tx('k0241',{p0:(pulla.cycleDay),p1:(pulla.streak)});
  const claimBtn = $('pullaClaimBtn');
  claimBtn.classList.toggle('hidden', !pulla.canClaim);
  claimBtn.textContent = tx('k0242',{p0:(pulla.todayReward)});
  const cal = $('pullaCal'); cal.innerHTML = '';
  (pulla.calendar || []).forEach((reward, i) => {
    const day = i + 1;
    const d = document.createElement('div');
    d.className = 'calDay' + (day <= pulla.claimedInCycle ? ' claimed' : '') + (pulla.canClaim && day === pulla.cycleDay ? ' today' : '') + (day === 30 ? ' gordo' : '');
    d.innerHTML = '<span class="calNum">' + day + '</span><span class="calReward">' + (day <= pulla.claimedInCycle ? '✓ ' : '') + reward + '</span>' + (day === 30 ? tx('k0243') : (day % 7 === 0 ? tx('k0244') : ''));
    cal.appendChild(d);
  });
  myTapeteEdicionTester = (pulla.socioRegalo && pulla.socioRegalo.edicionTester) || null;
  refreshTapeteLocks();
  paintTapete();
  renderAvatarBtn();
  renderShop($('pullaShop'));
  renderShop($('tiendaShop'));
  try { buildStickerPanel(); } catch (e) {}
  const ts = $('tiendaSaldo'); if (ts) ts.textContent = pulla.balance;
  const tf = $('tiendaFundador'); if (tf) tf.classList.toggle('hidden', !pulla.founder);
  const tsocio = $('tiendaSocio'); if (tsocio) { tsocio.classList.toggle('hidden', !pulla.socioFundador); tsocio.innerHTML = socioAvisoHTML(); }
  // Tabla de la casa
  const tbl = $('pullaTable'); tbl.innerHTML = '';
  (pulla.table || []).forEach((row, i) => {
    const tr = document.createElement('tr');
    if (pulla.yourPos === i + 1) tr.className = 'meRow';
    tr.innerHTML = '<td>' + (i + 1) + '</td><td>' + escapeHtml(row.name) + '</td><td>' + escapeHtml(row.rank) + '</td><td>' + row.lifetime + '</td>';
    tbl.appendChild(tr);
  });
  $('pullaPos').textContent = pulla.yourPos
    ? tx('k0245',{p0:(pulla.yourPos),p1:(pulla.tableTotal)})
    : tx('k0246');
}
function copyLink(btn) {
  const link = $('shareLink').value;
  const codigo = state && state.code ? state.code : '';
  const Share = capPlugin('Share');
  if (Share) { uiSound('share'); Share.share({ title: tx('k0247'), text: tx('k0248',{p0:(codigo)}), url: link, dialogTitle: tx('k0249') }).catch(() => {}); return; }
  uiSound('copy'); $('shareLink').select(); navigator.clipboard && navigator.clipboard.writeText(link); btn.textContent = tx('k0250'); setTimeout(() => { btn.textContent = tx('k0251'); }, 2000);
}
$('copyBtn').onclick = () => copyLink($('copyBtn'));
$('whatsappBtn').addEventListener('click', () => uiSound('whatsapp'));
$('copyRoomCodeBtn').onclick = () => {
  uiSound('copy');
  const btn = $('copyRoomCodeBtn');
  const codigo = state && state.code ? state.code : '';
  if (codigo && navigator.clipboard) navigator.clipboard.writeText(codigo);
  btn.textContent = tx('k0252');
  setTimeout(() => { btn.textContent = tx('k0253'); }, 2000);
};
// Empezar reenvía primero el ajuste tal como se ve en pantalla
// (Renier, 2026-12-28: «Rellenar con máquinas» marcado y el botón
// «Faltan 3 jugadores» apagado): si el toque del ajuste se perdió
// por una reconexión, el servidor lo recibe ahora, en orden, antes
// del arranque, y las máquinas rellenan.
$('startBtn').onclick = () => { sendSettings(); send({ type: 'start' }); };
function sendSettings() {
  const payload = { type: 'settings', mode: $('modeSel').value, target: Number($('targetSel').value), pace: $('paceSel').value, campeones: $('campeonesChk').checked, fillBots: $('botsChk').checked, sinMaquinas: $('sinMaquinasChk').checked, players: Number($('jugadoresSel').value), publicChallenge: !!($('publicChallengeLobbyChk') && $('publicChallengeLobbyChk').checked), serie: $('serieSel') ? $('serieSel').value : 'libre' };
  if (ws && ws.readyState === 1) send(payload);
  else { pendingSettings = payload; connect(); }
}
// Al marcar «Rellenar con máquinas» el botón se enciende al momento,
// sin esperar el eco del servidor: lo que se ve marcado manda.
function refreshStartBtnFromChecks() {
  if (!state || state.phase !== 'lobby') return;
  const seatedHumans = state.players.filter((p) => !p.bot && p.seat !== null && p.seat !== undefined).length;
  const n = state.settings.mode === '1v1' ? 2 : (state.settings.mode === 'quincena' || state.settings.mode === 'longana') ? ([2, 3, 4].includes(state.settings.players) ? state.settings.players : 2) : 4;
  const fill = $('botsChk').checked && !$('sinMaquinasChk').checked;
  const waiting = state.settings.mode === 'tasajo'
    ? (!fill && seatedHumans < 2)
    : (state.settings.mode === 'quincena' || state.settings.mode === 'longana')
      ? (!fill && seatedHumans < n)
      : !fill && seatedHumans < n;
  const startBtn = $('startBtn');
  const faltan = Math.max(0, (state.settings.mode === 'tasajo' ? 2 : n) - seatedHumans);
  startBtn.disabled = waiting;
  startBtn.classList.toggle('ready', !waiting);
  startBtn.textContent = waiting
    ? (seatedHumans <= 0 ? tx('k0254')
      : faltan === 1 ? tx('k0255')
      : tx('k0256',{p0:(faltan)}))
    : (fill && faltan > 0 ? tx('k0257') : tx('k0258'));
  $('waitBox').classList.toggle('hidden', !waiting);
}
for (const id of ['targetSel', 'paceSel', 'jugadoresSel', 'publicChallengeLobbyChk', 'serieSel']) $(id).onchange = sendSettings;
$('campeonesChk').onchange = () => { if ($('campeonesChk').checked && $('serieSel')) $('serieSel').value = 'libre'; sendSettings(); };
$('modeSel').onchange = () => {
  // En 1 contra 1, por defecto se espera al rival humano, sin máquinas.
  if ($('modeSel').value === '1v1') { $('sinMaquinasChk').checked = true; $('botsChk').checked = false; }
  const esTasajo = $('modeSel').value === 'tasajo';
  const esQuincena = $('modeSel').value === 'quincena';
  const esLongana = $('modeSel').value === 'longana';
  $('tasajoSack').classList.toggle('hidden', !esTasajo);
  // Carga Tasajo es Exprés sí o sí (20 s) y La Quincena es
  // 1 minuto por turno sí o sí: ritmo fijo de cada modalidad.
  $('paceSel').disabled = esTasajo || esQuincena;
  if (esTasajo) $('paceSel').value = 'expres';
  if (esQuincena) $('paceSel').value = 'minuto';
  if (!esTasajo && !esQuincena && $('paceSel').value === 'minuto') $('paceSel').value = 'clasica';
  // La Longana es a 100 tantos sí o sí (dictado de Renier).
  $('targetSel').disabled = esTasajo || esLongana;
  if (esLongana) $('targetSel').value = '100';
  $('campeonesChk').disabled = esTasajo || esQuincena || esLongana;
  if (esTasajo || esQuincena || esLongana) $('campeonesChk').checked = false;
  // La serie es de los modos de tantos: en Tasajo/Quincena, libre.
  if ($('serieSel')) { $('serieSel').disabled = esTasajo || esQuincena; if (esTasajo || esQuincena) $('serieSel').value = 'libre'; }
  // La Quincena: a 150 tantos por defecto, con opción de 200.
  if (esQuincena && $('targetSel').value === '100') $('targetSel').value = '150';
  // La Quincena (Renier, 2026-12-22): mesa de 2 por defecto y sin
  // máquinas, para jugar mano a mano; el anfitrión puede subir a
  // 3 o 4 jugadores o activar rellenar con máquinas hasta ese número.
  $('jugadoresBox').classList.toggle('hidden', !esQuincena && !esLongana);
  if (esQuincena) { $('jugadoresSel').value = '2'; $('sinMaquinasChk').checked = true; $('botsChk').checked = false; }
  // La Longana: cruz de 4 por defecto; el anfitrión puede bajar a
  // 2 o 3, o activar rellenar con máquinas hasta ese número.
  if (esLongana) { $('jugadoresSel').value = '4'; $('sinMaquinasChk').checked = true; $('botsChk').checked = false; }
  sendSettings();
};
$('sinMaquinasChk').onchange = () => { if ($('sinMaquinasChk').checked) $('botsChk').checked = false; refreshStartBtnFromChecks(); sendSettings(); };
$('botsChk').onchange = () => { if ($('botsChk').checked) $('sinMaquinasChk').checked = false; refreshStartBtnFromChecks(); sendSettings(); };
$('chatSend').onclick = sendChat;
$('chatInput').onkeydown = (e) => { if (e.key === 'Enter') sendChat(); };
function sendChat() { const t = $('chatInput').value.trim(); if (t) { send({ type: 'chat', text: t }); uiSound('msgOut'); $('chatInput').value = ''; } }
// Mensajes rápidos del chat de mesa: van por el chat de siempre,
// con su filtro, administrador y reportar/bloquear intactos.
document.querySelectorAll('.chatQuickBtn[data-quick-key]').forEach((b) => {
  b.onclick = () => { send({ type: 'chat', quickKey: b.dataset.quickKey }); uiSound('msgOut'); };
});
// Stickers de Mrkubichi (Renier, 2026-12-26): panel tocable junto a los
// mensajes rápidos; el servidor solo acepta esta lista blanca de ids.
const STICKERS = () => [
  ['dale-cana', tx('k0259')], ['jugada', tx('k0260')], ['vamos', tx('k0261')],
  ['animo', tx('k0262')], ['pensando', tx('k0263')],
  ['buenos-dias', tx('k0264')], ['dios-siempre', tx('k0265')],
  ['tu-puedes', tx('k0266')], ['buena-partida', tx('k0267')],
  ['relajate', tx('k0268')], ['perfecto', tx('k0269')],
  ['ganador', tx('k0270')], ['perdedor', tx('k0271')],
  ['pollona', tx('k0272')], ['zapato', tx('k0273')], ['culillo', tx('k0274')],
  ['la-gorda', tx('k1483')], ['capicua', tx('k1484')],
  ['agua', tx('k1507')], ['tranque', tx('k1508')], ['tremendo-pase', tx('k1509')],
  ['dale-que-te-toca', tx('k1513')], ['bota-gorda', tx('k1514')],
  ['victoria', tx('k0275')], ['derrota', tx('k0276')],
  ['pollito-buenos-dias', tx('k1588')], ['dios-te-bendiga', tx('k1589')], ['vamos-por-mas', tx('k1590')], ['domino-cubano-logo', tx('k1591')], ['juega', tx('k1592')], ['comparte-la-pasion', tx('k1593')], ['disfruta-el-domino', tx('k1594')], ['felicidades', tx('k1595')], ['cuba-corazon', tx('k1596')], ['gracias', tx('k1597')], ['una-gran-familia', tx('k1598')], ['alabao', tx('k1599')], ['no-hay-casualidad', tx('k1600')], ['sufree', tx('k1601')], ['yo-juego-mucho-palito', tx('k1602')], ['al-saber-le-llaman-suerte', tx('k1603')], ['a-llorar-al-parque', tx('k1604')], ['a-llorar-a-maternidad', tx('k1605')], ['aqui-hay-gandinga', tx('k1606')], ['te-deje-ganar', tx('k1607')], ['tiralas-pa-arriba', tx('k1608')], ['cumpleanos-bendiga', tx('k1609')], ['cumpleanos-fiesta', tx('k1610')], ['cumplas-muchos-mas', tx('k1611')], ['cumpleanos-corazon', tx('k1612')], ['cumpleanos-tarta', tx('k1613')], ['muchas-felicidades', tx('k1614')], ['disfruta-tu-dia', tx('k1615')], ['cumpleanos-suerte', tx('k1616')], ['suenos-realidad', tx('k1617')], ['cumpleanos-celebracion', tx('k1618')],
];
const STICKER_LABELS = new Proxy({}, { get: (_, id) => { const f = STICKERS().find(([i]) => i === id); return f ? f[1] : undefined; } });
const STICKERS_PREMIUM = ['la-gorda', 'zapato', 'pollona', 'culillo', 'capicua', 'agua', 'tranque', 'tremendo-pase', 'dale-que-te-toca', 'bota-gorda', 'pollito-buenos-dias', 'dios-te-bendiga', 'vamos-por-mas', 'domino-cubano-logo', 'juega', 'comparte-la-pasion', 'disfruta-el-domino', 'felicidades', 'cuba-corazon', 'gracias', 'una-gran-familia', 'alabao', 'no-hay-casualidad', 'sufree', 'yo-juego-mucho-palito', 'al-saber-le-llaman-suerte', 'a-llorar-al-parque', 'a-llorar-a-maternidad', 'aqui-hay-gandinga', 'te-deje-ganar', 'tiralas-pa-arriba', 'cumpleanos-bendiga', 'cumpleanos-fiesta', 'cumplas-muchos-mas', 'cumpleanos-corazon', 'cumpleanos-tarta', 'muchas-felicidades', 'disfruta-tu-dia', 'cumpleanos-suerte', 'suenos-realidad', 'cumpleanos-celebracion'];
function buildStickerPanel() {
  const panel = $('stickerPanel'); if (!panel) return;
  panel.innerHTML = '';
  const owned = (pulla && pulla.stickers && pulla.stickers.owned) || [];
  for (const [id, label] of STICKERS()) {
    const locked = STICKERS_PREMIUM.includes(id) && !owned.includes(id);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'stickerPick' + (locked ? ' locked' : '');
    b.title = locked ? tx('k1494',{p0:(label),p1:(100)}) : label;
    b.setAttribute('aria-label', tx('k0277',{p0:(b.title)}));
    const img = document.createElement('img');
    img.src = 'assets/stickers/' + id + '.webp'; img.alt = label; img.loading = 'lazy';
    b.appendChild(img);
    if (locked) { const lock = document.createElement('span'); lock.className = 'stickerLock'; lock.textContent = '🔒 100 P'; b.appendChild(lock); }
    b.onclick = () => {
      panel.classList.add('hidden'); $('stickerBtn').setAttribute('aria-expanded', 'false');
      if (locked) { openTienda(); return; }
      send({ type: 'sticker', sticker: id }); uiSound('msgOut');
    };
    panel.appendChild(b);
  }
  $('stickerBtn').onclick = () => {
    const open = panel.classList.toggle('hidden') === false;
    $('stickerBtn').setAttribute('aria-expanded', String(open));
  };
}
buildStickerPanel();
// Indicador de mensaje nuevo con el chat minimizado.
let chatUnread = 0;
function renderChatBadge() {
  const badge = $('chatBadge'); if (!badge) return;
  badge.textContent = chatUnread ? '💬 ' + chatUnread + (chatUnread === 1 ? tx('k1423') : tx('k1424')) : '';
  badge.classList.toggle('hidden', !chatUnread);
  $('chatBox').classList.toggle('hasUnread', chatUnread > 0);
  // Luz fucsia intermitente en pantalla (Renier, 2026-12-27): se ve
  // aunque el chat quede fuera de pantalla en horizontal. Fucsia vivo
  // porque contrasta en tapete azul, rojo y blanco sin parecer error.
  const alert = $('chatAlert');
  if (alert) {
    alert.classList.toggle('hidden', !chatUnread);
    $('chatAlertCount').textContent = chatUnread ? String(chatUnread) : '';
  }
}
function chatVisible() {
  const box = $('chatBox');
  if (!box || box.classList.contains('hidden') || box.classList.contains('collapsed')) return false;
  const r = box.getBoundingClientRect();
  return r.bottom > 0 && r.top < window.innerHeight;
}
function noteChatActivity(fromOther) {
  if (!fromOther) return;
  if (!chatVisible()) { chatUnread += 1; renderChatBadge(); }
}
(function wireChatAlert() {
  const alert = $('chatAlert'); if (!alert) return;
  alert.onclick = () => {
    if (typeof setChatCollapsed === 'function') setChatCollapsed(false);
    clearChatUnread();
    $('chatBox').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
})();
function clearChatUnread() { chatUnread = 0; renderChatBadge(); }
function addChat(line) { const d = document.createElement('div'); d.textContent = line; $('chatLog').appendChild(d); $('chatLog').scrollTop = 1e6; noteChatActivity(true); }
function blockedNames() { try { return JSON.parse(localStorage.getItem('dominoBloqueados') || '[]'); } catch (e) { return []; } }
function addChatMsg(msg) {
  if (msg.fromId && msg.fromId !== myId && blockedNames().includes(msg.name)) return;
  const d = document.createElement('div'); d.className = 'chatLine';
  const span = document.createElement('span'); span.textContent = msg.name + ': '; d.appendChild(span);
  if (msg.sticker && STICKER_LABELS[msg.sticker]) {
    const img = document.createElement('img');
    img.className = 'chatSticker'; img.src = 'assets/stickers/' + msg.sticker + '.webp';
    img.alt = tx('k0278',{p0:(STICKER_LABELS[msg.sticker])});
    d.appendChild(img);
  } else {
    span.textContent = msg.name + ': ' + msg.text;
    if (msg.textKey) { span.dataset.chatKey = msg.textKey; span.dataset.chatName = msg.name; }
  }
  if (msg.fromId && msg.fromId !== myId) {
    const rep = document.createElement('button'); rep.type = 'button'; rep.className = 'chatMini'; rep.textContent = tx('k1448'); rep.dataset.i18nBtn = 'k1448'; rep.title = tx('k0279');
    rep.onclick = () => reportMsg(msg);
    const blk = document.createElement('button'); blk.type = 'button'; blk.className = 'chatMini'; blk.textContent = tx('k1449'); blk.dataset.i18nBtn = 'k1449'; blk.title = tx('k1450',{p0:(msg.name)});
    blk.onclick = () => blockUser(msg);
    d.appendChild(rep); d.appendChild(blk);
  }
  $('chatLog').appendChild(d); $('chatLog').scrollTop = 1e6;
  if (msg.reaccion) showReaccionSign(msg.name, msg.text);
  if (msg.fromId && msg.fromId !== myId) uiSound('msgIn');
  noteChatActivity(!!(msg.fromId && msg.fromId !== myId));
}
function reportMsg(msg) {
  const reason = prompt(tx('k1451',{p0:(msg.name),p1:(tx('k0280'))}), 'insulto');
  if (reason === null) return;
  const r = ['insulto', 'acoso', 'sexual', 'spam'].includes(String(reason).trim().toLowerCase()) ? String(reason).trim().toLowerCase() : 'otro';
  send({ type: 'report', targetId: msg.fromId, chatId: msg.id, text: msg.text, reason: r });
}
function blockUser(msg) {
  if (!confirm(tx('k0281',{p0:(msg.name)}))) return;
  const list = blockedNames(); if (!list.includes(msg.name)) list.push(msg.name);
  localStorage.setItem('dominoBloqueados', JSON.stringify(list));
  send({ type: 'block', targetId: msg.fromId });
  document.querySelectorAll('.chatLine').forEach((el) => { if (el.textContent.startsWith(msg.name + ':')) el.remove(); });
}

$('passBtn').onclick = () => send({ type: 'pass' });
$('drawBtn').onclick = () => { tasajoRobos++; send({ type: 'draw' }); };
$('swapBtn').onclick = () => send({ type: 'swap' });
$('rotateBtn').onclick = () => { rotateMode = !rotateMode; $('rotateBtn').textContent = rotateMode ? tx('k0282') : tx('k0283'); renderHand(); };
// «Ordenar»: agrupa la mano uniendo los números iguales (todos los 9 juntos,
// luego los 8…) con el número mayor arriba, para verla mejor y elegir la data.
// Se puede ordenar en cualquier momento de la mano (Renier, 2026-12-22) y
// con «Ordenar siempre» la mano se mantiene ordenada sola.
let sortAlways = localStorage.getItem('dominoOrdenarSiempre') === '1';
// forceOrientation solo cuando Renier toca «Ordenar» o activa «Ordenar
// siempre»: el render automático conserva el giro manual de cada ficha
// (antes lo deshacía al momento y «girar fichas no va», 2026-12-26).
function sortHandOrder(forceOrientation) {
  const m = state && state.match; if (!m || !m.yourHand) return;
  const byId = {}; m.yourHand.forEach((t) => { byId[t[0] + '-' + t[1]] = t; });
  handOrder = handOrder.filter((id) => byId[id]);
  m.yourHand.forEach((t) => { const id = t[0] + '-' + t[1]; if (!handOrder.includes(id)) handOrder.push(id); });
  handOrder.sort((x, y) => {
    const a = byId[x], b = byId[y];
    const amax = Math.max(a[0], a[1]), bmax = Math.max(b[0], b[1]);
    if (bmax !== amax) return bmax - amax;
    return Math.min(b[0], b[1]) - Math.min(a[0], a[1]);
  });
  handOrder.forEach((id) => { const t = byId[id]; if (forceOrientation || flipped[id] === undefined) flipped[id] = t[0] < t[1]; });
}
$('sortBtn').onclick = () => { sortHandOrder(true); renderHand(); };
$('sortAlwaysChk').checked = sortAlways;
$('sortAlwaysChk').onchange = () => {
  sortAlways = $('sortAlwaysChk').checked;
  localStorage.setItem('dominoOrdenarSiempre', sortAlways ? '1' : '0');
  if (sortAlways) sortHandOrder(true);
  renderHand();
};
$('endL').onclick = () => playSelected('L');
$('endR').onclick = () => playSelected('R');
$('endN').onclick = () => playSelected('N');
$('endS').onclick = () => playSelected('S');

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

// Dorso como el dominó cubano original de la foto: «Cuba» en letra manuscrita
// arriba, triángulo rojo con la estrella blanca apuntando hacia abajo y las
// franjas azules y blancas en vertical hasta el borde inferior, con brillo
// nacarado y filete dorado. SVG escalable: se lee en la parrilla de elección
// y la estrella se ve en los dorsos pequeños de los contrarios.
function cubaBackSVG() {
  return '<svg viewBox="0 0 36 68" preserveAspectRatio="none" aria-hidden="true">' +
    '<defs><linearGradient id="nacar" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#f8f4ec"/><stop offset="1" stop-color="#efe8da"/></linearGradient></defs>' +
    '<rect x="0" y="0" width="36" height="68" fill="url(#nacar)"/>' +
    '<rect x="0" y="25" width="7.2" height="43" fill="#10275c"/><rect x="7.2" y="25" width="7.2" height="43" fill="#ffffff"/>' +
    '<rect x="14.4" y="25" width="7.2" height="43" fill="#10275c"/><rect x="21.6" y="25" width="7.2" height="43" fill="#ffffff"/>' +
    '<rect x="28.8" y="25" width="7.2" height="43" fill="#10275c"/>' +
    '<polygon points="3,17 33,17 18,39" fill="#cf142b"/>' +
    '<polygon points="18,20.6 19.4,24.6 23.6,24.7 20.3,27.2 21.5,31.2 18,28.8 14.5,31.2 15.7,27.2 12.4,24.7 16.6,24.6" fill="#ffffff"/>' +
    tx('k0284');
}

// --- Cadena con posiciones calculadas (unida, giros paralelos) ---
// La primera ficha sale en el CENTRO de la mesa y la cadena crece desde ahí
// hacia ambas cabezas: el brazo derecho baja en giros paralelos y el
// izquierdo sube, así nunca se cruzan. Sin huecos ni solapes; los dobles van
// atravesados y centrados sobre la línea, tocando a sus vecinas por el centro.
let lastChain = [];
let anchorKey = null; // ficha de salida de la mano (queda en el centro)
function tileKey(c) { return Math.min(c.tile[0], c.tile[1]) + '-' + Math.max(c.tile[0], c.tile[1]); }
// Fichas descolocadas un pelín tras el golpe de tranque (Renier,
// 2026-12-27: «quizas las fichas puedan descolocarse un pelin»):
// giro y desplazamiento mínimos por ficha, más cerca de la última
// ficha del tranque más, como mesa golpeada de verdad. Se guarda
// por ficha para que sobreviva a los redibujos de la cadena y se
// limpia al empezar la siguiente data.
let fichasDescolocadas = new Map();
let descolocacionSello = 0;
function aplicarDescolocacion(el) {
  const d = fichasDescolocadas.get(el.dataset.key);
  if (d) el.style.transform = 'translate(' + d.dx + 'px,' + d.dy + 'px) rotate(' + d.giro + 'deg)';
}
// Geometría ÚNICA de la cadena, compartida por la mesa en vivo y
// por el reproductor (Renier, 2026-12-28: «Al reproducir la partida
// las fichas no quedan bien colocadas como en la partida»): salida
// anclada al centro, extremo con extremo sin huecos, dobles
// atravesados centrados sobre la línea y giro de esquina cara a
// cara con fila paralela pegada. Devuelve posiciones; quien pinta
// decide el contenedor.
function computeChainLayout(chainItems, W, L, T, anchorIdx) {
  const pos = new Array(chainItems.length);
  const dims = chainItems.map((c) => {
    const dbl = c.tile[0] === c.tile[1];
    return { c, dbl, w: dbl ? T : L, h: dbl ? L : T };
  });
  const a = dims[anchorIdx];
  pos[anchorIdx] = { ...a, px: (W - a.w) / 2, cy: 0, dir: 1, corner: false };
  function growArm(indices, armSign, rowStep, startCursor) {
    let outward = armSign, cursor = startCursor, cy = 0;
    let prev = pos[anchorIdx];
    indices.forEach((i) => {
      const d = dims[i];
      const fits = outward === 1 ? cursor + d.w <= W : cursor - d.w >= 0;
      if (!fits) {
        const besideFits = !prev.corner && (outward === 1 ? prev.px + prev.w + T <= W : prev.px - T >= 0);
        if (besideFits) {
          const px = outward === 1 ? prev.px + prev.w : prev.px - T;
          const top = rowStep === 1 ? prev.cy - T / 2 : prev.cy + T / 2 - L;
          pos[i] = { ...d, px, cy: top + L / 2, w: T, h: L, dir: armSign * outward, corner: true, flip: rowStep === -1 };
          cy = prev.cy + rowStep * L;
          outward = -outward;
          cursor = outward === 1 ? px : px + T;
          prev = pos[i];
          return;
        }
        const px = outward === 1 ? prev.px + prev.w - T : prev.px;
        const top = rowStep === 1 ? prev.cy + prev.h / 2 : prev.cy - prev.h / 2 - L;
        pos[i] = { ...d, px, cy: top + L / 2, w: T, h: L, dir: armSign * outward, corner: true, flip: rowStep === -1 };
        cy = rowStep === 1 ? top + L - T / 2 : top + T / 2;
        outward = -outward;
        cursor = outward === 1 ? px + T : px;
        prev = pos[i];
        return;
      }
      if (d.dbl && prev.corner) {
        const px = prev.px;
        cy = rowStep === 1 ? prev.cy + prev.h / 2 + L / 2 : prev.cy - prev.h / 2 - L / 2;
        pos[i] = { ...d, px, cy, dir: armSign * outward, corner: false };
        cursor = outward === 1 ? px + T : px;
        prev = pos[i];
        return;
      }
      const px = outward === 1 ? cursor : cursor - d.w;
      cursor = outward === 1 ? px + d.w : px;
      pos[i] = { ...d, px, cy, dir: armSign * outward, corner: false };
      prev = pos[i];
    });
  }
  const rightIdx = []; for (let i = anchorIdx + 1; i < dims.length; i++) rightIdx.push(i);
  const leftIdx = []; for (let i = anchorIdx - 1; i >= 0; i--) leftIdx.push(i);
  growArm(rightIdx, 1, 1, (W + a.w) / 2);
  growArm(leftIdx, -1, -1, (W - a.w) / 2);
  const minTop = Math.min(...pos.map((q) => q.cy - q.h / 2));
  const maxBottom = Math.max(...pos.map((q) => q.cy + q.h / 2));
  pos.forEach((q) => { q.py = q.cy - q.h / 2 - minTop; });
  return { pos, height: maxBottom - minTop, anchorIdx };
}
// Caras tal como se leen en la mesa según la posición calculada.
function chainTileFaces(p) {
  const c = p.c;
  if (p.corner) return [c.placed[0], c.placed[1]];
  if (!p.dbl && p.dir === -1) return [c.placed[1], c.placed[0]];
  return [c.placed[0], c.placed[1]];
}
function layoutChain() {
  const chain = $('chain'); if (!chain) return;
  chain.innerHTML = '';
  if (!lastChain.length) { chain.style.height = ''; anchorKey = null; fichasDescolocadas.clear(); return; }
  const cs = getComputedStyle(document.documentElement);
  const L = parseFloat(cs.getPropertyValue('--tileL')) || 64;
  const T = parseFloat(cs.getPropertyValue('--tileT')) || 34;
  const W = Math.max(chain.clientWidth || 320, L * 3);
  if (lastChain.length === 1) anchorKey = tileKey(lastChain[0]);
  let anchorIdx = lastChain.findIndex((c) => tileKey(c) === anchorKey);
  if (anchorIdx < 0) { anchorIdx = Math.floor((lastChain.length - 1) / 2); anchorKey = tileKey(lastChain[anchorIdx]); }
  const laid = computeChainLayout(lastChain, W, L, T, anchorIdx);
  chain.style.height = laid.height + 'px';
  laid.pos.forEach((p) => {
    const t = document.createElement('div');
    t.className = p.corner ? 'tile corner' : p.dbl ? 'tile double' : 'tile horiz' + (p.dir === -1 ? ' rev' : '');
    t.style.left = p.px + 'px'; t.style.top = p.py + 'px';
    t.dataset.key = tileKey(p.c);
    t.setAttribute('aria-label', tx('k0285',{p0:(p.c.placed[0]),p1:(p.c.placed[1])}));
    const faces = chainTileFaces(p);
    t.innerHTML = tileFacesHTML(faces[0], faces[1]);
    aplicarDescolocacion(t);
    chain.appendChild(t);
  });
  registrarUltimaFicha(lastChain.map(tileKey));
  aplicarOndaPendiente();
}

// La Quincena en pantalla: el doble de salida en el centro y sus 4
// brazos en cruz (derecha, izquierda, arriba y abajo), cadena
// extremo con extremo y dobles atravesados, como en la mesa. Si un
// brazo llega al borde, gira en esquina. Las fichas se achican según
// el brazo más largo para que la cruz quepa en el móvil en horizontal.
function layoutQuincena(m) {
  const chain = $('chain'); if (!chain) return;
  chain.innerHTML = '';
  const board = m.quincena && m.quincena.board;
  if (!board) { chain.style.height = ''; return; }
  const W = Math.max(chain.clientWidth || 360, 320);
  const maxArm = Math.max(1, ...board.arms.map((a) => a.tiles.length));
  const L = Math.max(34, Math.min(64, Math.floor((W / 2 - 14) / Math.max(2, maxArm * 0.72)), Math.floor(330 / Math.max(2, maxArm * 0.72))));
  const T = Math.round(L * 0.53);
  const cx = W / 2;
  const placedTiles = [];
  const center = board.center;
  const centerDbl = center[0] === center[1];
  placedTiles.push({ tile: center, placed: center, x: cx, y: 0, horiz: !centerDbl, dbl: centerDbl });
  const dirs = { E: [1, 0], W: [-1, 0], N: [0, -1], S: [0, 1] };
  const turnTo = { E: 'S', W: 'N', N: 'E', S: 'W' };
  for (const arm of board.arms) {
    let dir = arm.dir;
    // Cursor: borde del centro (o de la última ficha) en la dirección del brazo.
    let ex = cx + dirs[dir][0] * ((centerDbl ? T : L) / 2);
    let ey = dirs[dir][1] * (centerDbl ? L / 2 : T / 2);
    if (dir === 'N' || dir === 'S') ex = cx;
    if (dir === 'E' || dir === 'W') ey = 0;
    for (const item of arm.tiles) {
      const dbl = item.tile[0] === item.tile[1];
      const horiz = (dir === 'E' || dir === 'W') ? !dbl : dbl;
      const w = horiz ? L : T;
      const h = horiz ? T : L;
      let x = ex + dirs[dir][0] * (w / 2);
      let y = ey + dirs[dir][1] * (h / 2);
      if (x - w / 2 < 2 || x + w / 2 > W - 2) {
        // Esquina: el brazo gira y sigue pegado a la última ficha.
        dir = turnTo[dir];
        const horiz2 = (dir === 'E' || dir === 'W') ? !dbl : dbl;
        const w2 = horiz2 ? L : T;
        const h2 = horiz2 ? T : L;
        x = ex + dirs[dir][0] * (w2 / 2) - (dirs[dir][0] ? 0 : 0);
        y = ey + dirs[dir][1] * (h2 / 2);
        placedTiles.push({ tile: item.tile, placed: item.placed, x, y, horiz: horiz2, dbl, dir });
        ex = x + dirs[dir][0] * (w2 / 2);
        ey = y + dirs[dir][1] * (h2 / 2);
        continue;
      }
      placedTiles.push({ tile: item.tile, placed: item.placed, x, y, horiz, dbl, dir });
      ex = x + dirs[dir][0] * (w / 2);
      ey = y + dirs[dir][1] * (h / 2);
    }
  }
  const minTop = Math.min(...placedTiles.map((t) => t.y - (t.horiz ? T : L) / 2));
  const maxBottom = Math.max(...placedTiles.map((t) => t.y + (t.horiz ? T : L) / 2));
  chain.style.height = (maxBottom - minTop) + 'px';
  chain.style.setProperty('--qL', L + 'px');
  chain.style.setProperty('--qT', T + 'px');
  for (const t of placedTiles) {
    const w = t.horiz ? L : T;
    const h = t.horiz ? T : L;
    const el = document.createElement('div');
    el.className = 'tile qTile' + (t.horiz ? ' horiz' : '') + (t.dbl ? ' double' : '');
    el.style.left = (t.x - w / 2) + 'px';
    el.style.top = (t.y - h / 2 - minTop) + 'px';
    el.dataset.key = tileKey(t);
    el.setAttribute('aria-label', tx('k0285',{p0:(t.placed[0]),p1:(t.placed[1])}));
    // La cara que casa queda pegada a la ficha anterior del brazo.
    let a = t.placed[0], b = t.placed[1];
    if (t.dir === 'W' || t.dir === 'N') { a = t.placed[1]; b = t.placed[0]; }
    el.innerHTML = tileFacesHTML(a, b);
    aplicarDescolocacion(el);
    chain.appendChild(el);
  }
  registrarUltimaFicha(placedTiles.map(tileKey));
  aplicarOndaPendiente();
}


// La Longana en pantalla: el centro de la cruz y el brazo de cada
// jugador apuntando a su lado (el mío siempre abajo, hacia mí; el
// siguiente a la derecha, como gira la mesa). Dobles atravesados
// sobre su brazo, sin ramas. Si un brazo llega al borde del tapete
// gira en esquina y sigue pegado, pa' que la cruz quepa en el móvil
// en horizontal (390 de alto) y en vertical sin tapar mi mano. El
// nombre de cada dueño va al final de su brazo y el brazo abierto
// por un pase se marca en dorado con «abierto».
function longanaRelDir(owner, mineSeat, n) {
  const base = mineSeat === null || mineSeat === undefined ? 0 : mineSeat;
  const offset = ((owner - base) % n + n) % n;
  const dirs = n === 2 ? ['S', 'N'] : n === 3 ? ['S', 'E', 'N'] : ['S', 'E', 'N', 'W'];
  return dirs[offset];
}
function longanaHeads(board, arm) {
  if (arm.tiles.length) return [arm.open];
  return board.center[0] === board.center[1] ? [board.center[0]] : board.center.slice();
}
function layoutLongana(m) {
  const chain = $('chain'); if (!chain) return;
  chain.innerHTML = '';
  const board = m.longana && m.longana.board;
  if (!board) { chain.style.height = ''; return; }
  const mine = me();
  const mineSeat = mine && mine.seat !== null && mine.seat !== undefined ? mine.seat : null;
  const n = board.arms.length;
  const W = Math.max(chain.clientWidth || 360, 320);
  const girado = document.body.classList.contains('girado');
  const altoPantalla = girado ? window.innerWidth : window.innerHeight;
  const horizontal = altoPantalla <= 520;
  const totalFichas = board.arms.reduce((s2, a) => s2 + a.tiles.length, 1);
  let L = horizontal ? 46 : 54;
  if (totalFichas > 22) L = Math.min(L, 40);
  if (totalFichas > 32) L = Math.min(L, 34);
  const T = Math.round(L * 0.53);
  const cx = W / 2;
  const maxHalf = horizontal ? 104 : 168;
  const dirs = { E: [1, 0], W: [-1, 0], N: [0, -1], S: [0, 1] };
  const placedTiles = [];
  const rects = [];
  const center = board.center;
  const centerDbl = center[0] === center[1];
  const centerW = centerDbl ? T : L, centerH = centerDbl ? L : T;
  placedTiles.push({ tile: center, placed: center, x: cx, y: 0, horiz: !centerDbl, dbl: centerDbl, dir: 'E' });
  rects.push({ x1: cx - centerW / 2, x2: cx + centerW / 2, y1: -centerH / 2, y2: centerH / 2 });
  const labels = [];
  for (const arm of board.arms) {
    let dir = longanaRelDir(arm.owner, mineSeat, n);
    // Cursor: borde del centro en la dirección del brazo.
    let ex = cx + dirs[dir][0] * (centerW / 2);
    let ey = dirs[dir][1] * (centerH / 2);
    if (dir === 'N' || dir === 'S') ex = cx;
    if (dir === 'E' || dir === 'W') ey = 0;
    for (const item of arm.tiles) {
      const dbl = item.tile[0] === item.tile[1];
      // Direcciones a probar: seguir derecho; si no cabe o choca,
      // girar en esquina (primero hacia el lado con más sitio).
      const giros = dir === 'E' ? ['S', 'N'] : dir === 'W' ? ['N', 'S'] : dir === 'N' ? ['E', 'W'] : ['W', 'E'];
      let elegido = null;
      for (const cand of [dir, ...giros]) {
        const horiz = (cand === 'E' || cand === 'W') ? !dbl : dbl;
        const w = horiz ? L : T, h = horiz ? T : L;
        // Al girar, la ficha se pega a la cara extrema de la anterior:
        // su centro se desplaza medio grosor en la dirección vieja.
        const gx = cand === dir ? ex : ex + dirs[dir][0] * (T / 2);
        const gy = cand === dir ? ey : ey + dirs[dir][1] * (T / 2);
        const x = gx + dirs[cand][0] * (w / 2);
        const y = gy + dirs[cand][1] * (h / 2);
        const r = { x1: x - w / 2, x2: x + w / 2, y1: y - h / 2, y2: y + h / 2 };
        const dentro = r.x1 >= 2 && r.x2 <= W - 2 && r.y1 >= -maxHalf && r.y2 <= maxHalf;
        const choca = rects.some((o) => r.x1 < o.x2 - 1 && r.x2 > o.x1 + 1 && r.y1 < o.y2 - 1 && r.y2 > o.y1 + 1);
        if (dentro && !choca) { elegido = { cand, horiz, w, h, x, y, r }; break; }
        if (!elegido && dentro) elegido = { cand, horiz, w, h, x, y, r };
      }
      if (!elegido) {
        const horiz = (dir === 'E' || dir === 'W') ? !dbl : dbl;
        const w = horiz ? L : T, h = horiz ? T : L;
        const x = Math.max(w / 2 + 2, Math.min(W - w / 2 - 2, ex + dirs[dir][0] * (w / 2)));
        const y = Math.max(-maxHalf + h / 2, Math.min(maxHalf - h / 2, ey + dirs[dir][1] * (h / 2)));
        elegido = { cand: dir, horiz, w, h, x, y, r: { x1: x - w / 2, x2: x + w / 2, y1: y - h / 2, y2: y + h / 2 } };
      }
      dir = elegido.cand;
      placedTiles.push({ tile: item.tile, placed: item.placed, x: elegido.x, y: elegido.y, horiz: elegido.horiz, dbl, dir, arm: arm.owner });
      rects.push(elegido.r);
      ex = elegido.x + dirs[dir][0] * (elegido.w / 2);
      ey = elegido.y + dirs[dir][1] * (elegido.h / 2);
      if (dir === 'E' || dir === 'W') ey = elegido.y;
      if (dir === 'N' || dir === 'S') ex = elegido.x;
    }
    labels.push({ arm, dir, x: ex, y: ey });
  }
  const minTop = Math.min(-maxHalf, ...placedTiles.map((t) => t.y - (t.horiz ? T : L) / 2));
  const maxBottom = Math.max(maxHalf, ...placedTiles.map((t) => t.y + (t.horiz ? T : L) / 2));
  chain.style.height = (maxBottom - minTop) + 'px';
  chain.style.setProperty('--qL', L + 'px');
  chain.style.setProperty('--qT', T + 'px');
  for (const t of placedTiles) {
    const w = t.horiz ? L : T;
    const h = t.horiz ? T : L;
    const el = document.createElement('div');
    el.className = 'tile qTile' + (t.horiz ? ' horiz' : '') + (t.dbl ? ' double' : '');
    el.style.left = (t.x - w / 2) + 'px';
    el.style.top = (t.y - h / 2 - minTop) + 'px';
    el.dataset.key = tileKey(t);
    el.setAttribute('aria-label', tx('k0285',{p0:(t.placed[0]),p1:(t.placed[1])}));
    // La cara que casa (placed[0]) queda pegada a la ficha anterior.
    let a = t.placed[0], b = t.placed[1];
    if (t.dir === 'W' || t.dir === 'N') { a = t.placed[1]; b = t.placed[0]; }
    el.innerHTML = tileFacesHTML(a, b);
    aplicarDescolocacion(el);
    chain.appendChild(el);
  }
  for (const lb of labels) {
    const el = document.createElement('div');
    const esMio = mineSeat !== null && lb.arm.owner === mineSeat;
    el.className = 'armLabel' + (lb.arm.abierto ? tx('k1414') : '') + (esMio ? ' mio' : '');
    const nombre = seatName(lb.arm.owner);
    el.textContent = (esMio ? tx('k0286') : nombre) + (lb.arm.abierto ? tx('k0158') : '');
    el.title = tx('k0287',{p0:(nombre),p1:((lb.arm.abierto ? tx('k1093') : ''))});
    const lx = Math.max(44, Math.min(W - 44, lb.x + dirs[lb.dir][0] * 30));
    const ly = Math.max(12, Math.min(maxBottom - minTop - 12, lb.y - minTop + dirs[lb.dir][1] * 16));
    el.style.left = lx + 'px';
    el.style.top = ly + 'px';
    chain.appendChild(el);
  }
  registrarUltimaFicha(placedTiles.map(tileKey));
  aplicarOndaPendiente();
}

window.addEventListener('resize', () => { if (replayState && !$('replayBox').classList.contains('hidden')) replayRender(); if (state && state.settings.mode === 'quincena' && state.match) layoutQuincena(state.match); else if (state && state.settings.mode === 'longana' && state.match) layoutLongana(state.match); else layoutChain(); });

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
// Chat minimizable para que no robe pantalla ni tape fichas en
// horizontal; con mensajes nuevos, el indicador avisa sin abrirlo.
function setChatCollapsed(c) {
  $('chatBox').classList.toggle('collapsed', c);
  $('chatToggle').textContent = c ? tx('k0288') : tx('k0289');
  $('chatToggle').setAttribute('aria-expanded', String(!c));
  if (!c) clearChatUnread();
}
$('chatToggle').onclick = () => setChatCollapsed(!$('chatBox').classList.contains('collapsed'));
if (window.matchMedia('(orientation: landscape) and (max-height: 520px)').matches) setChatCollapsed(true);

function me() { return state && state.players.find((p) => p.id === state.you); }
function seatName(seat) {
  const p = state.players.find((x) => x.seat === seat);
  if (p) return p.name;
  // Carga Tasajo: quien gana su puesto queda libre y puede irse de la
  // sala; su nombre sigue saliendo desde la foto de nombres del servidor.
  const m = state.match;
  if (m && m.tasajo && m.tasajo.names && m.tasajo.names[seat]) return m.tasajo.names[seat];
  if (m && m.quincena && m.quincena.names && m.quincena.names[seat]) return m.quincena.names[seat];
  if (m && m.longana && m.longana.names && m.longana.names[seat]) return m.longana.names[seat];
  if (m && m.result && m.result.names && m.result.names[seat]) return m.result.names[seat];
  return tx('k0139',{p0:(seat)});
}

// Botella de agua que cambia de esquina durante el partido
// (Renier, 2026-12-27): avanza al terminar cada data y, si la
// data se alarga, cada 40 s en la mesa. Se desliza detrás de la
// cadena (CSS), sin capturar toques; con reducir movimiento el
// cambio es directo, sin deslizamiento.
let botellaEsquina = 0;
let botellaUltimaFase = '';
function moverBotella() {
  const b = $('botellaAgua'); if (!b) return;
  b.classList.remove('esquina' + botellaEsquina);
  botellaEsquina = (botellaEsquina + 1) % 4;
  b.classList.add('esquina' + botellaEsquina);
}
setInterval(() => {
  if (!state || !['playing', 'handEnd', 'saleTu', 'picking', 'salida'].includes(state.phase)) return;
  moverBotella();
}, 40000);
// Propuesta de revancha (Renier, 2026-12-31): quien toca Revancha
// propone y espera; el otro —o los otros, en mesa de 4— ven
// «{nombre} te propone revancha» con «Aceptar revancha» en la
// misma ventana final/resumen, y Nueva partida normal pa' decidir
// otra cosa. En parejas nadie cambia de asiento: se mantienen.
function rematchProposalInfo() {
  const pr = state && state.rematchProposal;
  if (!pr) return null;
  return {
    byId: pr.byId, byName: pr.byName,
    iProposed: pr.byId === state.you,
    iPending: (pr.pending || []).some((p) => p.id === state.you),
    iAccepted: (pr.accepts || []).some((p) => p.id === state.you),
    pendingNames: (pr.pending || []).map((p) => p.name).join(', '),
  };
}
function applyRematchBtn(btn, normalLabel) {
  if (!btn) return null;
  const info = rematchProposalInfo();
  btn.classList.remove('acceptRematch');
  if (info && info.iPending) {
    btn.textContent = tx('k1568');
    btn.classList.add('acceptRematch');
    btn.disabled = false;
    btn.onclick = () => send({ type: 'rematchAccept' });
  } else if (info && info.iProposed) {
    btn.textContent = tx('k1569', { p0: info.pendingNames });
    btn.disabled = true;
    btn.onclick = null;
  } else if (info && info.iAccepted) {
    btn.textContent = tx('k1570', { p0: info.pendingNames });
    btn.disabled = true;
    btn.onclick = null;
  } else {
    btn.textContent = normalLabel;
    btn.disabled = false;
    btn.onclick = () => send({ type: 'rematch' });
  }
  return info;
}
function rematchProposalLineHtml() {
  const info = rematchProposalInfo();
  return info && info.iPending
    ? '<div class="rematchProposalLine">' + escapeHtml(tx('k1567', { p0: info.byName })) + '</div>' : '';
}
// La ventana final se actualiza sola cuando llega la propuesta,
// sin esconderla: el botón pasa a Aceptar/Esperando en su sitio.
function renderRematchProposal() {
  const btn = $('celeRematchBtn');
  const line = $('celeRematchProposal');
  if (!btn && !line) return;
  const info = btn ? applyRematchBtn(btn, btn.dataset.normalLabel || btn.textContent) : rematchProposalInfo();
  if (line) {
    const show = !!(info && info.iPending);
    line.textContent = show ? tx('k1567', { p0: info.byName }) : '';
    line.classList.toggle('hidden', !show);
  }
}
function render() {
  if (!state) return;
  // Al arrancar la siguiente partida (revancha aceptada por todos)
  // la ventana final se cierra sola en todas las pantallas; la
  // celebración de quedar libre en Carga Tasajo no se toca.
  if (state.phase !== 'matchEnd') {
    const cele = $('celebration');
    if (cele && cele.dataset.libre !== '1') cele.classList.add('hidden');
  }
  $('home').classList.add('hidden');
  $('chatBox').classList.remove('hidden');
  const inLobby = state.phase === 'lobby';
  if (state.phase === 'handEnd' && botellaUltimaFase !== 'handEnd') moverBotella();
  botellaUltimaFase = state.phase;
  document.body.classList.toggle('inLobby', inLobby);
  document.querySelectorAll('.lobbyQuick').forEach((b) => b.classList.toggle('hidden', !inLobby));
  if (!inLobby) { prevLobbyPlayers = null; prevLobbyCode = null; }
  $('lobby').classList.toggle('hidden', !inLobby);
  $('table').classList.toggle('hidden', inLobby);
  if (inLobby) renderLobby(); else renderTable();
  renderSpectatorsBar();
  renderRematchProposal();
  renderIdleCancel(state.match, me());
  renderCampeonesPanel();
  renderReaccionesMesa();
  // La Pulla: mi mano luce sobre mi soporte elegido.
  const mine = me();
  const handName = $('myHandName');
  // Foto de perfil solo en la sala (Renier, 2026-12-23: «solo en la sala»):
  // en la mesa, «Tu mano» sin foto, como antes. El espectador no
  // tiene mano: mira la cadena y los dorsos, sin botones de jugar.
  const watching = !!state.youWatching || (!!mine && (mine.seat === null || mine.seat === undefined) && state.phase !== 'lobby');
  document.body.classList.toggle('watching', watching);
  if (handName) handName.textContent = watching ? tx('k0290') : tx('k0291');
  for (const id of ['sortBtn', 'rotateBtn']) { const b = $(id); if (b) b.classList.toggle('hidden', watching); }
  const sortAlwaysLabel = document.querySelector('.sortAlwaysLabel');
  if (sortAlwaysLabel) sortAlwaysLabel.classList.toggle('hidden', watching);
  const hand = $('myHand');
  hand.className = 'rack-' + ((mine && mine.rack) || 'madera') + (((mine && mine.tileStyle) || (pulla && pulla.fichas && pulla.fichas.selected)) ? ' ficha-' + ((mine && mine.tileStyle) || pulla.fichas.selected) : '');
  maybeAutoPulla();
  checkOrientation();
}

let prevLobbyPlayers = null; // id -> nombre, para avisar entra/sale una vez
let prevLobbyCode = null;
let lobbyToastTimer = null;
function lobbyToast(texto) {
  const el = $('lobbyToast'); if (!el) return;
  el.textContent = texto;
  el.classList.remove('hidden');
  clearTimeout(lobbyToastTimer);
  lobbyToastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
}
// Aviso discreto en la mesa (Renier, 2026-12-28): «👁️ X está
// mirando», sin tapar la cadena ni capturar la mesa. Quien mira ve
// su aviso y el botón pa' salir cuando quiera, sin abandono.
function renderSpectatorsBar() {
  const bar = $('spectatorsBar'); if (!bar || !state) return;
  const specs = state.spectators || [];
  const watching = !!state.youWatching;
  if (state.phase === 'lobby' || (!specs.length && !watching)) {
    bar.classList.add('hidden'); bar.innerHTML = ''; return;
  }
  const otros = specs.filter((p) => p.id !== state.you);
  let texto = '';
  if (watching) texto = tx('k0292');
  else if (specs.length === 1) texto = '👁️ ' + specs[0].name + tx('k0293');
  else texto = '👁️ ' + specs.map((p) => p.name).join(', ') + tx('k0294');
  if (watching && otros.length) texto += tx('k0295',{p0:(otros.map((p) => p.name).join(', '))});
  bar.innerHTML = '<span>' + escapeHtml(texto) + '</span>' +
    (watching ? tx('k0296') : '');
  bar.classList.remove('hidden');
  const exit = $('watchExitBtn');
  if (exit) exit.onclick = goSalaGeneral;
}
// Mesa de los Campeones (Renier, 2026-12-28): trono con racha de
// victorias, Reyes de la mesa, marcador de campeones, cola de
// retadores y aplausos de la grada, con su frase en pantalla.
// En la sala de espera el panel va entero; en la mesa, compacto
// pa' no tapar la cadena, y los botones de la grada solo pa'
// quien mira sin asiento.
const CAMPEONES_REACCIONES_GRADA = () => [
  ['aplauso', tx('k1425')],
  ['fuego', '🔥'],
  ['asombro', '😱'],
  ['fiesta', '🎉'],
  ['trono', tx('k0297')],
];
function campeonesPanelHTML(compacto) {
  const c = state && state.campeones;
  if (!c) return '';
  const trono = c.throne
    ? '👑 <b>' + escapeHtml(c.throne.names.join(' + ')) + tx('k0298',{p0:(c.throne.streak),p1:((c.throne.streak === 1 ? tx('k1426') : tx('k1427')))})
    : tx('k0299');
  let html = '<p class="campeonesFrase">«' + escapeHtml(c.frase || '') + '»</p>' +
    '<p class="campeonesTrono">' + trono + '</p>';
  if (!compacto) {
    if (c.reyes) {
      html += tx('k0300',{p0:(escapeHtml(c.reyes.names.join(' + '))),p1:(c.reyes.streak),p2:((c.reyes.streak === 1 ? tx('k1428') : tx('k1429')))});
    }
    if ((c.history || []).length) {
      html += tx('k0301',{p0:(c.history.slice(0, 5).map((h) => '<li>👑 ' + escapeHtml(h.names.join(' + ')) + ' · ' +
          h.streak + (h.streak === 1 ? tx('k1408') : tx('k1409')) + tx('k1447')).join(''))});
    }
  }
  // Archivo de Partidas (Renier, 2026-12-28): legendarias de
  // Campeones con estadísticas de repetición (quién ganó,
  // puntuación, duración y jugadores), ⭐ favorita de cada quien
  // y «La jugada del día». En la mesa solo la jugada del día, pa'
  // no tapar la cadena; el archivo entero va en la sala.
  const arch = c.archivo || {};
  const jugada = arch.jugadaDelDia;
  if (jugada) {
    html += tx('k0302',{p0:(escapeHtml(jugada.name)),p1:(jugada.points),p2:(jugada.hand),p3:((jugada.capicua ? tx('k1094') : '')),p4:((jugada.deHoy ? '' : tx('k1095')))});
  }
  if (!compacto) {
    const fmtDur = (ms) => {
      const seg = Math.round((Number(ms) || 0) / 1000);
      if (!seg) return tx('k0303');
      return seg < 60 ? seg + ' s' : Math.floor(seg / 60) + ' min ' + (seg % 60) + ' s';
    };
    const favs = arch.favoritas || [];
    const filaArchivo = (e, legendaria) => {
      const fav = favs.includes(e.id);
      const marcador = Object.values(e.scores || {}).join(' – ');
      return '<li>' + (legendaria ? '🏆 ' : '') + '<b>' + escapeHtml((e.winnerNames || []).join(' + ')) + tx('k0304',{p0:(escapeHtml(marcador)),p1:(escapeHtml((e.players || []).join(' · '))),p2:(fmtDur(e.durationMs)),p3:((e.hands || 0)),p4:((e.streak ? tx('k0109',{p0:(e.streak)}) : '')),p5:(((e.reasons || []).length ? ' · ' + escapeHtml(e.reasons.join(' · ')) : '')),p6:((e.hasReplay ? tx('k1096',{p0:(escapeHtml(e.id))}) : '')),p7:(escapeHtml(e.id)),p8:(fav),p9:((fav ? tx('k1097') : tx('k1098')))});
    };
    if ((arch.legendarias || []).length) {
      html += tx('k0305',{p0:(arch.legendarias.map((e) => filaArchivo(e, true)).join(''))});
    }
    if ((arch.ultimas || []).length) {
      html += tx('k0306',{p0:(arch.ultimas.map((e) => filaArchivo(e, false)).join(''))});
    } else {
      html += tx('k0307');
    }
  }
  const cola = c.queue || [];
  html += tx('k0308',{p0:((cola.length ? cola.map((q, i) => (i + 1) + '. ' + escapeHtml(q.name)).join(' · ') : tx('k1099')))});
  if (!c.youSeated) {
    html += '<div class="campeonesBtns">' +
      (c.youQueued
        ? tx('k0309')
        : tx('k0310')) +
      CAMPEONES_REACCIONES_GRADA().map(([id, txt]) =>
        tx('k0311',{p0:(id),p1:(txt)})).join('') +
      '</div>';
  }
  return html;
}
function renderCampeonesPanel() {
  const enLobby = state && state.phase === 'lobby';
  for (const [id, compacto] of [['campeonesPanelLobby', false], ['campeonesPanelTable', true]]) {
    const el = $(id); if (!el) continue;
    const visible = !!(state && state.campeones) && (id === 'campeonesPanelLobby' ? enLobby : !enLobby);
    el.classList.toggle('hidden', !visible);
    el.innerHTML = visible ? campeonesPanelHTML(compacto) : '';
    if (!visible) continue;
    el.querySelectorAll('.campeonesQueueBtn').forEach((b) => {
      b.onclick = () => { send({ type: 'campeonesQueue', join: b.dataset.join === '1' }); uiSound('button'); };
    });
    el.querySelectorAll('.campeonesGradaBtn').forEach((b) => {
      b.onclick = () => { send({ type: 'campeonesReaction', reaccion: b.dataset.reaccion }); uiSound('msgOut'); };
    });
    el.querySelectorAll('.campeonesReplayBtn').forEach((b) => {
      b.onclick = () => { send({ type: 'campeonesReplay', id: b.dataset.id }); uiSound('button'); };
    });
    el.querySelectorAll('.campeonesFavBtn').forEach((b) => {
      b.onclick = () => { send({ type: 'campeonesFavorite', id: b.dataset.id }); uiSound('button'); };
    });
  }
}
function renderLobby() {
  $('roomCode').textContent = state.code;
  $('shareLink').value = (HOST_LOCAL ? 'https://' + SERVIDOR + '/' : location.origin + location.pathname) + '?sala=' + state.code;
  const mine = me();
  $('hostSettings').classList.toggle('hidden', !(mine && mine.isHost));
  const n = state.settings.mode === '1v1' ? 2 : (state.settings.mode === 'quincena' || state.settings.mode === 'longana') ? ([2, 3, 4].includes(state.settings.players) ? state.settings.players : 2) : 4;
  const seats = $('seats'); seats.innerHTML = '';
  for (let s = 0; s < n; s++) {
    const p = state.players.find((x) => x.seat === s);
    const d = document.createElement('div');
    const pareja = state.settings.mode === 'parejas' ? (s % 2 === 0 ? ' parejaA' : ' parejaB') : '';
    d.className = 'seat' + pareja + (p && p.id === state.you ? tx('k1431') : '') + (!p ? ' empty' : '');
    const sideLabel = state.settings.mode === 'parejas' ? (s % 2 === 0 ? tx('k0313') : tx('k0314')) : '';
    const top = tx('k0315',{p0:((s + 1)),p1:((sideLabel ? ' · ' + sideLabel : ''))});
    if (p) {
      const dot = p.bot ? '' : '<span class="connDot ' + (p.connected ? 'on' : 'off') + '" aria-hidden="true"></span>';
      const estado = p.bot ? tx('k0316') : (p.connected ? tx('k0317') : tx('k0318'));
      d.innerHTML = top +
        '<span class="seatAvatarWrap">' + avatarHTML(p) + dot + '</span>' +
        '<span class="seatName">' + placaNameHTML(p.name,p.plate) + (p.isHost ? ' 👑' : '') + (p.id === state.you ? tx('k0101') : '') + '</span>' +
        (!p.bot && (p.rank || p.socioFundador || p.badge) ? '<span class="seatMeta">' + (p.badge ? insigniaHTML(p.badge) + ' ' : '') + (p.socioFundador ? socioBadgeHTML() + ' ' : '') + (p.rank ? '<span class="rankTag">⭐ ' + escapeHtml(p.rank) + '</span>' : '') + '</span>' : '') +
        '<span class="seatState">' + estado + '</span>' +
        (p.bot ? '<button type="button" class="seatBtn">Sentarme</button>' : '');
    } else {
      const reserva = (state.partnerInvites || []).find((inv) => inv.toSeat === s);
      if (reserva) {
        d.className += ' reserved';
        d.innerHTML = top +
          '<span class="seatAvatarWrap"><span class="avatar seatSilueta" aria-hidden="true">🤝</span></span>' +
          '<b class="seatName">Reservado</b>' +
          tx('k0319',{p0:(escapeHtml(reserva.fromName)),p1:(escapeHtml(reserva.toName))});
      } else {
        d.innerHTML = top +
          '<span class="seatAvatarWrap"><span class="avatar seatSilueta" aria-hidden="true">👤</span></span>' +
          tx('k0320');
      }
    }
    if ((!p && !(state.partnerInvites || []).some((inv) => inv.toSeat === s)) || (p && p.bot)) d.onclick = () => send({ type: 'chooseSeat', seat: s });
    seats.appendChild(d);
  }
  // Compartir sala: WhatsApp con invitación, código y enlace listos.
  const wa = $('whatsappBtn');
  if (wa) wa.href = 'https://wa.me/?text=' + encodeURIComponent(tx('k0321',{p0:(state.code),p1:($('shareLink').value)}));
  // Indicador de visibilidad del reto libre, según el estado real.
  const vis = $('retoVisibilidad');
  if (vis) vis.textContent = state.settings.publicChallenge
    ? tx('k0322')
    : tx('k0323');
  // Jugadores X/Y y aviso breve cuando alguien entra o abandona la
  // sala de espera (una vez; reconectar el mismo no repite aviso).
  const seatedNow = state.players.filter((x) => x.seat !== null && x.seat !== undefined && x.seat < n).length;
  const countEl = $('lobbyCount');
  if (countEl) countEl.textContent = tx('k0324',{p0:(seatedNow),p1:(n)});
  const humansNow = new Map(state.players.filter((x) => !x.bot).map((x) => [x.id, x.name]));
  if (prevLobbyPlayers && prevLobbyCode === state.code) {
    const avisos = []; let entroAlguien = false; let salioAlguien = false;
    for (const [id, nombre] of humansNow) {
      if (id !== state.you && !prevLobbyPlayers.has(id)) { avisos.push('👋 ' + nombre + tx('k0325')); entroAlguien = true; }
    }
    for (const [id, nombre] of prevLobbyPlayers) {
      if (id !== state.you && !humansNow.has(id)) { avisos.push('🚪 ' + nombre + tx('k0326')); salioAlguien = true; }
    }
    if (avisos.length) {
      lobbyToast(avisos.join(' · '));
      if (entroAlguien) uiSound('playerIn');
      if (salioAlguien) uiSound('playerOut');
    }
  }
  prevLobbyPlayers = humansNow;
  prevLobbyCode = state.code;
  // Espera de jugadores: sin máquinas, la partida no arranca hasta completar humanos.
  $('jugadoresBox').classList.toggle('hidden', state.settings.mode !== 'quincena' && state.settings.mode !== 'longana');
  if ([2, 3, 4].includes(state.settings.players)) $('jugadoresSel').value = String(state.settings.players);
  $('modeSel').value = state.settings.mode;
  // Tantos, ritmo y Campeones también se sincronizan con la sala
  // real (Renier, 2026-12-29: retó a Bea a 100 y salió a 150):
  // si el selector se quedaba en el 150 de antes, al tocar
  // Comenzar (que reenvía el ajuste en pantalla) pisaba los 100
  // del reto configurado.
  if ([100, 150, 200].includes(Number(state.settings.target))) $('targetSel').value = String(state.settings.target);
  $('targetSel').disabled = state.settings.mode === 'tasajo' || state.settings.mode === 'longana';
  if (['clasica', 'expres', 'minuto'].includes(state.settings.pace)) $('paceSel').value = state.settings.pace;
  $('paceSel').disabled = state.settings.mode === 'tasajo' || state.settings.mode === 'quincena';
  $('campeonesChk').checked = !!state.settings.campeones;
  $('campeonesChk').disabled = state.settings.mode === 'tasajo' || state.settings.mode === 'quincena' || state.settings.mode === 'longana';
  $('sinMaquinasChk').checked = !!state.settings.sinMaquinas;
  $('botsChk').checked = !!state.settings.fillBots;
  if ($('publicChallengeLobbyChk')) $('publicChallengeLobbyChk').checked = !!state.settings.publicChallenge;
  if ($('serieSel')) {
    $('serieSel').value = state.settings.serie || 'libre';
    $('serieSel').disabled = state.settings.mode === 'tasajo' || state.settings.mode === 'quincena' || !!state.settings.campeones;
  }
  const seatedHumans = state.players.filter((p) => !p.bot && p.seat !== null && p.seat !== undefined).length;
  const waiting = state.settings.mode === 'tasajo'
    ? (!state.settings.fillBots && seatedHumans < 2)
    : (state.settings.mode === 'quincena' || state.settings.mode === 'longana')
      ? (!state.settings.fillBots && seatedHumans < n)
      : !state.settings.fillBots && seatedHumans < n;
  $('waitBox').classList.toggle('hidden', !waiting);
  if (waiting) {
    $('waitText').textContent = state.settings.mode === 'quincena'
      ? tx('k0329',{p0:(n),p1:((n - seatedHumans)),p2:(Math.max(2, seatedHumans))})
      : state.settings.mode === 'longana'
      ? tx('k0330',{p0:(n),p1:((n - seatedHumans))})
      : state.settings.mode === 'tasajo'
      ? tx('k0331')
      : state.settings.mode === '1v1'
        ? tx('k0332')
        : tx('k0333',{p0:((n - seatedHumans))});
  }
  const startBtn = $('startBtn');
  startBtn.disabled = waiting;
  const faltan = Math.max(0, (state.settings.mode === 'tasajo' ? 2 : n) - seatedHumans);
  startBtn.classList.toggle('ready', !waiting);
  startBtn.textContent = waiting
    ? (seatedHumans <= 0 ? tx('k0254')
      : faltan === 1 ? tx('k0255')
      : tx('k0256',{p0:(faltan)}))
    : (state.settings.fillBots && faltan > 0 ? tx('k0257') : tx('k0258'));
  if (state.settings.mode === 'tasajo' && state.tasajoStartAt) {
    const secs = Math.max(0, Math.ceil((state.tasajoStartAt - Date.now()) / 1000));
    $('waitBox').classList.remove('hidden');
    $('waitText').textContent = tx('k0334',{p0:(secs)});
  }
  const specs = state.players.filter((p) => p.spectator && !p.bot);
  $('salaGeneralLobbyBtn').textContent = mine && mine.isHost ? tx('k0335') : tx('k0336');
  $('lobbyHint').textContent = (state.settings.mode === 'longana' ? tx('k0337') : '') +
    (state.settings.campeones ? tx('k0338') : '') +
    (state.settings.serie === 'uno' ? tx('k0339')
      : state.settings.serie === 'mejor3' ? tx('k0340') : '') +
    (specs.length ? tx('k0341',{p0:(specs.map((p) => p.name).join(', '))}) : tx('k0342')) +
    (state.settings.mode === 'parejas' ? tx('k0343') : '') +
    (mine && mine.isHost ? tx('k0344') : tx('k0345'));
  renderPartnerPanel();
}

function sideLabel(seat) {
  if (!state) return '';
  if (state.settings.mode === 'parejas') return seat % 2 === 0 ? tx('k0346') : tx('k0347');
  return seatName(seat);
}
function sideName(sd) {
  return state.settings.mode === 'parejas' ? (String(sd) === '0' ? tx('k0346') : tx('k0347')) : seatName(Number(sd));
}
// Nombres de los jugadores de un bando (en parejas, los dos), para
// la tarjeta final VS y el marcador: nombres de verdad, no «Pareja A».
function sidePlayersName(sd, marks) {
  const names = (marks && marks.names) || [];
  const nameAt = (seat) => names[seat] || seatName(seat);
  if (state && state.settings.mode === 'parejas') {
    const base = Number(sd) % 2;
    return [base, base + 2].map(nameAt).join(' + ');
  }
  return nameAt(Number(sd));
}
function mySideOf() {
  const mine = me();
  return mine && mine.seat !== null && mine.seat !== undefined
    ? String(state.settings.mode === 'parejas' ? mine.seat % 2 : mine.seat) : null;
}
// Reacciones/quejas del perdedor (Renier, 2026-12-26): pestaña
// para desahogarse al terminar el partido. Solo la ve quien
// perdió; «¡Nos dieron pollona, socio!» solo si la pollona fue a
// su pareja en Dos Pa' Dos y «¡Fue por un pelito!» solo perdiendo
// por 15 tantos o menos. El servidor valida lo mismo con su
// lista blanca; al tocar una sale a toda la mesa como letrero y
// queda en el chat.
const REACCIONES_PERDEDOR = () => [
  ['suerte', tx('k0348')],
  ['pollona-pareja', tx('k0349')],
  ['pelito', tx('k0350')],
  ['revancha', tx('k0351')],
  ['dale-agua', tx('k0352')],
];
function reaccionesDisponibles(marks) {
  if (!marks || marks.tasajo || !state) return [];
  const mySide = mySideOf();
  if (mySide === null || mySide === String(marks.winnerSide)) return [];
  return REACCIONES_PERDEDOR().filter(([id]) => {
    if (id === 'pollona-pareja') {
      return state.settings.mode === 'parejas' &&
        (marks.pollonaSides || []).map(String).includes(mySide);
    }
    if (id === 'pelito') {
      const diff = (Number((marks.sideScores || {})[marks.winnerSide]) || 0) -
        (Number((marks.sideScores || {})[mySide]) || 0);
      return diff > 0 && diff <= 15;
    }
    return true;
  });
}
// Reacciones al terminar la partida (Renier, 2026-12-27): secciones
// según asiento; el servidor valida con su lista blanca.
const FRASES_PREMIUM = { 'fin-ganador-7': 150, 'fin-ganador-10': 150, 'fin-ganador-11': 150, 'fin-picar-1': 150, 'fin-cubano-3': 150, 'fin-cubano-7': 150 };
function fraseBloqueada(id) {
  return id in FRASES_PREMIUM && !((typeof pulla !== 'undefined' && pulla && pulla.phrases && pulla.phrases.owned) || []).includes(id);
}
function reaccionPickHtml(id, txt, attr) {
  const lock = fraseBloqueada(id);
  const corona = !lock && id in FRASES_PREMIUM && typeof pulla !== 'undefined' && pulla && pulla.founder;
  return '<button type="button" class="reaccionPick' + (lock ? ' bloqueada' : '') + '" ' + attr + '="' + id + '"' + (lock ? ' data-premium="'+FRASES_PREMIUM[id]+'"' : '') + '>' + (lock ? '🔒 ' : corona ? '👑 ' : '') + txt + (lock ? ' · ' + FRASES_PREMIUM[id] + tx('k1445') : '') + '</button>';
}
const REACCIONES_FINAL = () => [
  ['ganador', tx('k0354'), [
    ['fin-ganador-1', tx('k0355')],
    ['fin-ganador-2', tx('k0356')],
    ['fin-ganador-3', tx('k0357')],
    ['fin-ganador-4', tx('k0358')],
    ['fin-ganador-5', tx('k0359')],
    ['fin-ganador-6', tx('k0360')],
    ['fin-ganador-7', tx('k0361')],
    ['fin-ganador-8', tx('k0362')],
    ['fin-ganador-9', tx('k0363')],
    ['fin-ganador-10', tx('k0364')],
    ['fin-ganador-11', tx('k0365')],
  ]],
  ['perdedor2', tx('k0366'), [
    ['fin-perdedor2-1', tx('k0367')],
    ['fin-perdedor2-2', tx('k0368')],
    ['fin-perdedor2-3', tx('k0369')],
    ['fin-perdedor2-4', tx('k0370')],
    ['fin-perdedor2-5', tx('k0371')],
    ['fin-perdedor2-6', tx('k0372')],
    ['fin-perdedor2-7', tx('k0373')],
    ['fin-perdedor2-8', tx('k0374')],
    ['fin-perdedor2-9', tx('k0375')],
    ['fin-perdedor2-10', tx('k0376')],
    ['fin-perdedor2-11', tx('k0377')],
  ]],
  ['picar', tx('k0378'), [
    ['fin-picar-1', tx('k0379')],
    ['fin-picar-2', tx('k0380')],
    ['fin-picar-3', tx('k0381')],
    ['fin-picar-4', tx('k0382')],
    ['fin-picar-5', tx('k0383')],
    ['fin-picar-6', tx('k0384')],
    ['fin-picar-7', tx('k0385')],
    ['fin-picar-8', tx('k0386')],
  ]],
  ['deportividad', '🤝 Deportividad', [
    ['fin-deportividad-1', tx('k0387')],
    ['fin-deportividad-2', tx('k0388')],
    ['fin-deportividad-3', tx('k0389')],
    ['fin-deportividad-4', tx('k0390')],
    ['fin-deportividad-5', tx('k0391')],
    ['fin-deportividad-6', tx('k0392')],
    ['fin-deportividad-7', tx('k0393')],
  ]],
  ['cubano', tx('k0394'), [
    ['fin-cubano-1', tx('k0395')],
    ['fin-cubano-2', tx('k0396')],
    ['fin-cubano-3', tx('k0397')],
    ['fin-cubano-4', tx('k0398')],
    ['fin-cubano-5', tx('k0399')],
    ['fin-cubano-6', tx('k0400')],
    ['fin-cubano-7', tx('k0401')],
    ['fin-cubano-8', tx('k0402')],
  ]],
];
let reaccionesOpen = false;
function reaccionesHtml(marks) {
  if (!marks || marks.tasajo || !state) return '';
  const mySide = mySideOf(); if (mySide === null) return '';
  const gane = mySide === String(marks.winnerSide);
  let secciones = '';
  const viejas = reaccionesDisponibles(marks);
  if (viejas.length) secciones += tx('k0403',{p0:(viejas.map(([id, txt]) => tx('k1100',{p0:(id),p1:(txt)})).join(''))});
  secciones += REACCIONES_FINAL().map(([cat, titulo, lista]) => {
    if (cat === 'ganador' && !gane) return '';
    if (cat === 'perdedor2' && gane) return '';
    return '<div class="reaccionMesaSeccion">' + titulo + '</div>' +
      lista.map(([id, txt]) => reaccionPickHtml(id, txt, 'data-reaccion')).join('');
  }).join('');
  if (!secciones) return '';
  return '<div class="reaccionesBox">' +
    '<button type="button" class="reaccionesBtn" aria-expanded="' + (reaccionesOpen ? 'true' : 'false') + tx('k0404',{p0:((reaccionesOpen ? '' : ' hidden')),p1:(secciones)});
}
function wireReacciones(root) {
  if (!root) return;
  const btn = root.querySelector('.reaccionesBtn');
  const panel = root.querySelector('.reaccionesPanel');
  if (!btn || !panel) return;
  btn.onclick = () => {
    reaccionesOpen = panel.classList.toggle('hidden') === false;
    btn.setAttribute('aria-expanded', String(reaccionesOpen));
    const cele = root.closest ? root.closest('#celebration') : null;
    if (cele) cele.classList.toggle('reaccionesAbiertas', reaccionesOpen);
    // Con el panel abierto la pantalla final no se va sola:
    // el perdedor se desahoga con calma.
    if (reaccionesOpen) clearTimeout(celebrateTimer);
  };
  panel.querySelectorAll('.reaccionPick').forEach((b) => {
    b.onclick = () => { if (b.dataset.premium) { send({ type: 'buyPhrase', phrase: b.dataset.reaccion }); } else send({ type: 'reaccion', reaccion: b.dataset.reaccion }); uiSound('msgOut'); };
  });
}
// Reacciones/quejas en la mesa durante la data (Renier, 2026-12-26):
// botón 😤 junto al chat con secciones «Quejas» y «Mano malísima». Qué
// frases aplican lo decide el servidor (match.reaccionesMesa, solo las
// mías): mano malísima con la cadena en sus primeras 4 fichas, la gorda
// tras la data si me quedó el doble 9 o una ficha alta, matar la salida
// solo en Dos Pa' Dos. Al tocar una sale a toda la mesa como letrero y
// queda en el chat, igual que las del perdedor.
const REACCIONES_MESA = () => [
  ['quejas', tx('k0405'), [
    ['gorda', tx('k0406')],
    ['agachao', tx('k0407')],
    ['embarque', tx('k0408')],
    ['mata-salida', tx('k0409')],
    ['tenia-juego', tx('k0410')],
  ]],
  ['mano', tx('k0411'), [
    ['ni-pies', tx('k0412')],
    ['pura-letra', tx('k0413')],
    ['ni-doble', tx('k0414')],
    ['data-sola', tx('k0415')],
  ]],
];
let reaccionMesaSig = '';
function renderReaccionesMesa() {
  const btn = $('reaccionMesaBtn'); const panel = $('reaccionMesaPanel');
  if (!btn || !panel) return;
  const ids = (state && state.phase !== 'lobby' && state.match && state.match.reaccionesMesa) || [];
  // Renier (2026-12-27): botón también en la cabecera del chat de la
  // partida, visible con el chat minimizado en horizontal.
  const chatBtn = $('reaccionChatBtn');
  btn.classList.toggle('hidden', !ids.length);
  if (chatBtn) chatBtn.classList.toggle('hidden', !ids.length);
  if (!ids.length) { panel.classList.add('hidden'); btn.setAttribute('aria-expanded', 'false'); if (chatBtn) chatBtn.setAttribute('aria-expanded', 'false'); reaccionMesaSig = ''; return; }
  const sig = ids.join(',');
  if (sig === reaccionMesaSig) return;
  reaccionMesaSig = sig;
  panel.innerHTML = REACCIONES_MESA().concat(REACCIONES_FINAL()).map(([, titulo, lista]) => {
    const picks = lista.filter(([id]) => ids.includes(id));
    if (!picks.length) return '';
    return '<div class="reaccionMesaSeccion">' + titulo + '</div>' +
      picks.map(([id, txt]) => reaccionPickHtml(id, txt, 'data-reaccion-mesa')).join('');
  }).join('');
  panel.querySelectorAll('[data-reaccion-mesa]').forEach((b) => {
    b.onclick = () => {
      if (b.dataset.premium) send({ type: 'buyPhrase', phrase: b.dataset.reaccionMesa });
      else send({ type: 'reaccion', reaccion: b.dataset.reaccionMesa });
      uiSound('msgOut');
      panel.classList.add('hidden'); btn.setAttribute('aria-expanded', 'false');
      const cb = $('reaccionChatBtn'); if (cb) cb.setAttribute('aria-expanded', 'false');
    };
  });
}
(function wireReaccionesMesa() {
  const btn = $('reaccionMesaBtn'); const panel = $('reaccionMesaPanel');
  const chatBtn = $('reaccionChatBtn');
  if (!btn || !panel) return;
  const toggle = () => {
    // Desde la cabecera con el chat minimizado: se amplía y se abre
    // el mismo panel, sin duplicar lógica.
    if ($('chatBox').classList.contains('collapsed')) setChatCollapsed(false);
    const open = panel.classList.toggle('hidden') === false;
    btn.setAttribute('aria-expanded', String(open));
    if (chatBtn) chatBtn.setAttribute('aria-expanded', String(open));
    if (open) { const sp = $('stickerPanel'); if (sp) sp.classList.add('hidden'); }
  };
  btn.onclick = toggle;
  if (chatBtn) chatBtn.onclick = toggle;
})();
let reaccionSignTimer = null;
function showReaccionSign(name, text) {
  const el = $('reaccionSign'); if (!el) return;
  el.textContent = '😤 ' + name + ': ' + text;
  el.classList.remove('hidden');
  el.classList.remove('reaccionIn'); void el.offsetWidth; el.classList.add('reaccionIn');
  clearTimeout(reaccionSignTimer);
  reaccionSignTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}
// Imagen de derrota de Renier (2026-12-26): ficha triste con
// sombrero cubano y «¡Esta vez no pudo ser!». Solo en la pantalla
// del perdedor ordinario de tantos: el ganador nunca la ve y con
// pollona, zapato o Culillo manda su celebración. Los botones
// dibujados en la imagen son decoración; los reales van debajo.
function derrotaImgHtml(marks, youWon) {
  if (!marks || marks.tasajo || youWon !== false) return '';
  const mySide = mySideOf();
  const victima = (arr) => (arr || []).map(String).includes(String(mySide));
  if (victima(marks.pollonaSides) || victima(marks.zapatoSides)) return '';
  if (marks.culillo && String(marks.culillo.victimSide) === String(mySide)) return '';
  return tx('k0417');
}
// Imagen del zapato de Renier (2026-12-26): bota grande y
// «¡ZAPATO! ¡Bien Jugada!». Sustituye la bota emoji en la
// celebración del zapato, en las dos pantallas como estaba
// (quien lo da y quien lo recibe), con su audio zapato.mp3.
// Imagen de la pollona de Renier (2026-12-26): gallina gorda
// bailando y «¡POLLONA!». Solo frente a quien pierde a cero, con
// su audio y kikirikí; quien la da ve «¡Ganaste! ¡Pollona!» sin
// gallina ni esta imagen. Sustituye la gallina anterior.
// Stickers especiales de Renier como sello automático en su
// celebración (2026-12-26), además de poder mandarlos por el chat.
// Tamaño moderado junto a la imagen grande, sin tapar VS ni botones.
function celeStickerHtml(id, label) {
  return '<img class="celeSticker" src="assets/stickers/' + id + tx('k0418',{p0:(label)});
}
function pollonaImgHtml(marks, youWon) {
  if (!marks || marks.tasajo || youWon !== false) return '';
  const mySide = mySideOf();
  if (!(marks.pollonaSides || []).map(String).includes(String(mySide))) return '';
  return tx('k0419');
}
function zapatoImgHtml(marks) {
  if (!marks || marks.tasajo || !(marks.zapatoSides || []).length) return '';
  return tx('k0420');
}
// Imagen del Culillo de Renier (2026-12-26): ficha celebrando con
// congas y maracas y «¡CULILLO!». En las dos pantallas del Culillo
// (quien remonta y quien lo recibe), con su audio culillo.mp3, sin
// duplicar el letrero en grande. Solo con Culillo real; si además
// hay pollona o zapato, manda su celebración y esta no sale.
function culilloImgHtml(marks) {
  if (!marks || marks.tasajo || !marks.culillo) return '';
  if ((marks.pollonaSides || []).length || (marks.zapatoSides || []).length) return '';
  return tx('k0421');
}
// Marcador superior claro: quién va ganando (👑 y dorado) y cuánto
// le falta para la meta del partido (100/150/200), en una línea que
// no tapa la cadena ni empuja las fichas.
function scorebarHtml(ss, target, extra) {
  const sides = Object.keys(ss || {});
  if (!sides.length) return '';
  const top = Math.max(...sides.map((sd) => Number(ss[sd]) || 0));
  const leaders = sides.filter((sd) => (Number(ss[sd]) || 0) === top);
  const chips = sides.map((sd) => {
    const leader = leaders.length === 1 && leaders[0] === sd && top > 0;
    return '<span class="scoreChip' + (leader ? ' leader' : '') + '">' + (leader ? '👑 ' : '') +
      escapeHtml(sidePlayersName(sd)) + ' <b>' + (Number(ss[sd]) || 0) + '</b></span>';
  }).join('<span class="scoreVs">VS</span>');
  const falta = Math.max(0, (Number(target) || 150) - top);
  const estado = top === 0
    ? 'a ' + target + tx('k1404')
    : leaders.length > 1
      ? tx('k0422',{p0:(falta),p1:(target)})
      : 'va ganando ' + escapeHtml(sidePlayersName(leaders[0])) + tx('k0423',{p0:(falta),p1:(target)});
  return chips + '<span class="scoreMeta">' + estado + (extra || '') + '</span>';
}
// Tarjeta protagonista de fin de partida (idea traída por Renier):
// el resultado es lo primero que se ve, marcador grande tipo VS con
// nombres y tantos de cada bando, Victoria/Derrota, manos, meta y
// casillas de pases toc toc y capicúas reales del resumen.
function finalCardHtml(marks, youWon, headline) {
  if (!marks || !marks.sideScores || marks.winnerSide === undefined || marks.tasajo) return '';
  const winnerSide = String(marks.winnerSide);
  const mySide = mySideOf();
  let sides = Object.keys(marks.sideScores);
  if (sides.length === 2 && mySide !== null && sides.includes(mySide)) {
    sides = [mySide, sides.find((sd) => sd !== mySide)];
  } else {
    sides = sides.slice().sort((a, b) => (String(b) === winnerSide) - (String(a) === winnerSide) ||
      (Number(marks.sideScores[b]) || 0) - (Number(marks.sideScores[a]) || 0));
  }
  const winnerName = sidePlayersName(winnerSide, marks);
  const title = headline || (youWon ? tx('k0424') : tx('k0425',{p0:(winnerName)}));
  const target = marks.target || (state.match && state.match.target) || state.settings.target || 150;
  const sum = marks.summary || {};
  const hands = sum.handsPlayed !== undefined ? sum.handsPlayed : ((state.match && state.match.handHistory) || []).length;
  const vs = sides.map((sd, i) => {
    const won = String(sd) === winnerSide;
    return (i ? '<span class="finalVs">VS</span>' : '') +
      '<span class="finalSide' + (won ? ' winner' : '') + '">' +
      '<span class="finalScore">' + (Number(marks.sideScores[sd]) || 0) + '</span>' +
      '<span class="finalName">' + escapeHtml(sidePlayersName(sd, marks)) + '</span>' +
      '<span class="finalTag ' + (won ? 'victoria' : 'derrota') + '">' + (won ? tx('k0275') : tx('k0276')) + '</span></span>';
  }).join('');
  let h = tx('k0426',{p0:(escapeHtml(title)),p1:((youWon === false ? tx('k1101') : '')),p2:((sides.length > 2 ? ' many' : '')),p3:(vs),p4:(hands),p5:((hands === 1 ? tx('k1102') : tx('k1103'))),p6:(target)});
  if (sum.totalPasses !== undefined || sum.capicuas !== undefined) {
    h += '<div class="finalStats">' +
      '<span class="finalStat"><b>' + (sum.totalPasses ?? 0) + tx('k0427',{p0:((sum.capicuas ?? 0))});
  }
  return h + '</div>';
}

// Fichas de mi mano que casan ahora mismo (con salida obligada si la hay).
function myPlayable(m) {
  if (!m.yourHand) return [];
  let moves;
  if (state.settings.mode === 'quincena') {
    const board = m.quincena && m.quincena.board;
    moves = !board ? m.yourHand.slice()
      : m.yourHand.filter((t) => board.arms.some((a) => t[0] === a.open || t[1] === a.open));
  } else if (state.settings.mode === 'longana') {
    const board = m.longana && m.longana.board;
    const mine = me();
    const mySeat = mine ? mine.seat : null;
    moves = !board ? m.yourHand.slice()
      : m.yourHand.filter((t) => board.arms.some((a) =>
          (a.owner === mySeat || a.abierto) && longanaHeads(board, a).some((h) => t[0] === h || t[1] === h)));
  } else {
    moves = m.yourHand.filter((t) => !m.ends || t[0] === m.ends[0] || t[1] === m.ends[0] || t[0] === m.ends[1] || t[1] === m.ends[1]);
  }
  return m.forcedTile ? moves.filter((t) => (t[0] + '-' + t[1]) === m.forcedTile) : moves;
}

// Elección de fichas como al lavarlas en la mesa real: las 55 fichas
// pequeñas, mezcladas sobre el tapete (el servidor manda las posiciones y
// giros del lavado, iguales para todos). Se elige tocando una a una o
// deslizando el dedo sobre varias para apartarlas: el servidor valida cada
// elección y coge de tu cola cuando te llega el turno (orden de asientos).
// Los ya tomados se ven apagados con la inicial de quien lo cogió.
let swipe = null; // arrastre en curso: {id, marked: [idx...]}
function pickTileSizePx() {
  const grid = $('pickGrid');
  const W = grid.clientWidth || 360, H = grid.clientHeight || 220;
  // Misma fórmula que game.js (pickTileSize): ficha pequeña, 55 con aire.
  const cellW = W / 11, cellH = H / 5;
  let h = Math.min(cellH * 0.9, cellW * 1.55);
  h = Math.max(28, Math.min(72, h));
  return { w: h * 36 / 68, h };
}
function myPickInfo(m, mine) {
  if (!mine || mine.seat === null || mine.seat === undefined) return null;
  const hand = (m.pick.counts[mine.seat] || 0);
  const queued = (m.pick.yourQueue || []).filter((idx) => m.pick.taken[idx] === null);
  const target = m.pick.target || 10;
  // Todos cogen a la vez: puedo coger siempre que me falten fichas.
  const remaining = target - hand - queued.length;
  return { seat: mine.seat, hand, queued, remaining, target, myTurn: remaining > 0 };
}
// Dar agua: al empezar la elección, las 55 fichas se mueven en remolino
// ~1,2 s y se asientan en sus posiciones mezcladas finales. Durante el
// remolino no se puede elegir (el servidor también espera).
let pickAnim = null;
function swirlTransform(idx, p, px, py, W, H, rot) {
  const ang = idx * 2.39996 + p * 2.4;
  const R = Math.min(W, H) * 0.34 * (1 - p);
  const ringX = W / 2 + Math.cos(ang) * R;
  const ringY = H / 2 + Math.sin(ang) * R * 0.72;
  const x = ringX + (px - ringX) * p;
  const y = ringY + (py - ringY) * p;
  const r = rot + (1 - p) * 270;
  return 'translate(-50%,-50%) translate(' + (x - px).toFixed(1) + 'px,' + (y - py).toFixed(1) + 'px) rotate(' + r.toFixed(1) + 'deg)';
}
function renderPick(m, mine) {
  const grid = $('pickGrid'); grid.innerHTML = '';
  const info = myPickInfo(m, mine);
  grid.classList.toggle('mine', !!(info && info.myTurn));
  const size = pickTileSizePx();
  grid.style.setProperty('--pickH', size.h + 'px');
  const scatter = m.pick.scatter || [];
  const animKey = m.handNumber + '|' + scatter.map((s) => s.x + ',' + s.y + ',' + s.rot).join(';');
  if (!pickAnim || pickAnim.key !== animKey) {
    if (scatter.length && m.pick.taken.every((t) => t === null)) {
      pickAnim = { key: animKey, start: performance.now(), done: false };
      darAguaSound();
      setTimeout(() => { if (pickAnim && pickAnim.key === animKey) { pickAnim.done = true; renderTable(); } }, 1250);
    } else {
      pickAnim = { key: animKey, start: 0, done: true };
    }
  }
  const animating = pickAnim && !pickAnim.done;
  const p0 = animating ? Math.min(1, (performance.now() - pickAnim.start) / 1200) : 1;
  m.pick.taken.forEach((seat, idx) => {
    const sc = scatter[idx] || { x: 50, y: 50, rot: 0, z: idx + 1 };
    const b = document.createElement('button');
    b.type = 'button';
    const isQueued = info && info.queued.includes(idx);
    const isSwiping = swipe && swipe.marked.includes(idx);
    b.className = 'pickBack' + (seat !== null ? ' taken' : '') + (isQueued ? ' queued' : '') + (isSwiping ? ' swiping' : '');
    b.dataset.idx = idx;
    // Centro en % del lavado, recortado para que la ficha girada no se
    // salga del tapete por los bordes.
    const W = grid.clientWidth || 360, H = grid.clientHeight || 220;
    const rad = sc.rot * Math.PI / 180;
    const ex = (size.w * Math.abs(Math.cos(rad)) + size.h * Math.abs(Math.sin(rad))) / 2;
    const ey = (size.w * Math.abs(Math.sin(rad)) + size.h * Math.abs(Math.cos(rad))) / 2;
    const px = Math.max(ex, Math.min(W - ex, sc.x / 100 * W));
    const py = Math.max(ey, Math.min(H - ey, sc.y / 100 * H));
    b.style.left = px + 'px';
    b.style.top = py + 'px';
    b.style.zIndex = sc.z;
    b.style.setProperty('--rot', sc.rot + 'deg');
    b.setAttribute('aria-label', seat !== null ? tx('k0428',{p0:(seatName(seat))}) : isQueued ? tx('k0429') : tx('k0430'));
    b.innerHTML = cubaBackSVG() + (seat !== null ? '<span class="pickWho">' + escapeHtml(seatName(seat).slice(0, 1)) + '</span>' : isQueued || isSwiping ? '<span class="pickWho mine">✓</span>' : '');
    grid.appendChild(b);
    if (animating && seat === null && b.animate) {
      const frames = [p0, Math.min(1, p0 + (1 - p0) * 0.4), Math.min(1, p0 + (1 - p0) * 0.75), 1]
        .map((p) => ({ transform: swirlTransform(idx, p, px, py, W, H, sc.rot) }));
      b.animate(frames, { duration: Math.max(60, (1 - p0) * 1200), easing: 'ease-out' });
    }
  });
}
// Marca las fichas libres que el dedo va tocando al deslizar: una ficha se
// marca cuando el dedo pasa cerca de su centro (su centro siempre está
// libre: ninguna vecina lo tapa).
function swipeMarkAt(clientX, clientY, single) {
  const m = state && state.match; if (!m || !m.pick) return;
  const info = myPickInfo(m, me()); if (!info) return;
  const grid = $('pickGrid');
  const size = pickTileSizePx();
  const radius = Math.max(size.w, size.h) * 0.62;
  const already = new Set([...info.queued, ...swipe.marked]);
  const room = (info.target || 10) - info.hand - already.size;
  if (room <= 0) return;
  const found = [];
  grid.querySelectorAll('.pickBack').forEach((el) => {
    const idx = Number(el.dataset.idx);
    if (m.pick.taken[idx] !== null || already.has(idx)) return;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (Math.hypot(clientX - cx, clientY - cy) <= radius) found.push({ idx, d: Math.hypot(clientX - cx, clientY - cy) });
  });
  found.sort((a, b) => a.d - b.d);
  // Al tocar (single) se marca solo la ficha más cercana, para elegir una
  // a una aunque el montón esté agrupado; al deslizar se marcan todas las
  // que el dedo va tocando.
  for (const f of found.slice(0, single ? 1 : room)) {
    swipe.marked.push(f.idx);
    const el = grid.querySelector('.pickBack[data-idx="' + f.idx + '"]');
    if (el) { el.classList.add('swiping'); if (!el.querySelector('.pickWho')) el.innerHTML += '<span class="pickWho mine">✓</span>'; }
  }
}
function setupPickSwipe() {
  const grid = $('pickGrid');
  grid.addEventListener('pointerdown', (e) => {
    const m = state && state.match;
    if (!m || state.phase !== 'picking' || !m.pick) return;
    if (pickAnim && !pickAnim.done) return; // dando agua: aún no se elige
    const info = myPickInfo(m, me());
    if (!info || info.remaining <= 0) return;
    e.preventDefault();
    swipe = { id: e.pointerId, marked: [] };
    try { grid.setPointerCapture(e.pointerId); } catch (err) { /* sin captura */ }
    swipeMarkAt(e.clientX, e.clientY, true);
  });
  grid.addEventListener('pointermove', (e) => {
    if (!swipe || e.pointerId !== swipe.id) return;
    e.preventDefault();
    swipeMarkAt(e.clientX, e.clientY);
  });
  const finish = (e) => {
    if (!swipe || e.pointerId !== swipe.id) return;
    const marked = swipe.marked.slice();
    swipe = null;
    // Tocar una a una también pasa por aquí (arrastre de una sola ficha):
    // el servidor coge la primera al instante si es tu turno y aparta el
    // resto para tus siguientes turnos.
    if (marked.length) send({ type: 'pickBatch', indices: marked });
    else renderPick(state.match, me());
  };
  grid.addEventListener('pointerup', finish);
  grid.addEventListener('pointercancel', finish);
}
function pickTurnText(m, mine) {
  const target = m.pick.target || 10;
  const counts = m.pick.counts.map((c, seat) => seatName(seat) + ' ' + c + '/' + target).join(' · ');
  if (pickAnim && !pickAnim.done) return tx('k0431',{p0:(counts)});
  const info = myPickInfo(m, mine);
  if (!info) return tx('k0432',{p0:(counts)});
  if (info.remaining > 0) {
    // Todos a la vez, como en la mesa de verdad: nadie espera a que
    // el rival coja. Si te tardas, el sistema completa las tuyas.
    let aviso = '';
    if (m.pick.autoAt) {
      const secs = Math.max(0, Math.ceil((m.pick.autoAt - Date.now()) / 1000));
      aviso = tx('k0433',{p0:(secs)});
    }
    return tx('k0434',{p0:(info.hand),p1:(target),p2:(aviso),p3:(counts)});
  }
  return tx('k0435',{p0:(target),p1:(counts)});
}
setupPickSwipe();
// Abandono (Renier, 2026-12-21): quien se sale tiene 20 s para
// volver a su asiento; la mesa entera ve la cuenta atrás.
function abandonText(m) {
  const ab = (m && m.abandon) || {};
  const parts = Object.entries(ab).map(([seat, at]) => {
    const secs = Math.max(0, Math.ceil((at - Date.now()) / 1000));
    return '⏳ ' + seatName(Number(seat)) + tx('k0436',{p0:(secs)});
  });
  return parts.join(' · ');
}
function renderAbandon(m) {
  const el = $('abandonInfo');
  if (!el) return;
  const txt = abandonText(m);
  el.textContent = txt;
  el.classList.toggle('hidden', !txt);
}
// Inactividad y cancelar de mutuo acuerdo (Renier, 2026-12-24): avisos
// bajo la mesa, sin tapar la cadena ni la mano, con cuenta atrás.
function renderIdleCancel(m, mine) {
  const idleEl = $('idleInfo');
  if (idleEl) {
    if (m && m.idle) {
      const secs = Math.max(0, Math.ceil((m.idle.deadline - Date.now()) / 1000));
      const thinkTxt = {
        ajedrez: tx('k0437'),
        marti: tx('k0438'),
        manana: tx('k0439'),
        yaquelin: tx('k0440'),
        espabila: tx('k0441'),
      }[m.idle.level] || tx('k0441');
      const isMe = mine && mine.seat === m.idle.seat;
      idleEl.textContent = tx('k0442',{p0:(seatName(m.idle.seat)),p1:(thinkTxt),p2:((isMe ? tx('k1104',{p0:(secs)}) : tx('k1105',{p0:(secs)})))});
      idleEl.classList.remove('hidden');
    } else idleEl.classList.add('hidden');
  }
  const cancelEl = $('cancelInfo');
  const voteBox = $('cancelVoteBox');
  const v = m && m.cancelVote;
  if (!v) {
    if (cancelEl) { cancelEl.classList.add('hidden'); cancelEl.dataset.sig = ''; }
    if (voteBox) { voteBox.classList.add('hidden'); voteBox.dataset.sig = ''; voteBox.innerHTML = ''; }
  } else {
    const secs = Math.max(0, Math.ceil((v.expiresAt - Date.now()) / 1000));
    const iVote = !!(mine && v.pending.includes(mine.seat));
    const iAsked = !!(mine && mine.seat === v.bySeat);
    const sig = v.bySeat + '|' + v.accepts.join(',') + '|' + v.pending.join(',') + '|' + secs + '|' + (mine ? mine.seat : '-') + '|' + document.documentElement.lang;
    const texto = '🤝 <b>' + escapeHtml(v.byName) + tx('k0443',{p0:(v.accepts.map(seatName).join(', ')),p1:((v.pending.length ? tx('k1106',{p0:(v.pending.map(seatName).join(', '))}) : '')),p2:(secs),p3:(iAsked ? tx('k1108') : '')});
    if (cancelEl) {
      if (cancelEl.dataset.sig !== sig) { cancelEl.dataset.sig = sig; cancelEl.innerHTML = texto; }
      cancelEl.classList.remove('hidden');
    }
    // Bien visible (Renier, 2026-12-30): quien vota ve el aviso fijo
    // arriba con Aceptar/Rechazar grandes, en mesa y en sala, sin
    // depender de bajar la pantalla ni del chat.
    if (voteBox) {
      if (iVote) {
        if (voteBox.dataset.sig !== sig) {
          const primera = !voteBox.dataset.sig;
          voteBox.dataset.sig = sig;
          voteBox.innerHTML = texto + '<br>' + tx('k1107');
          const yes = $('cancelYesBtn'); const no = $('cancelNoBtn');
          if (yes) yes.onclick = () => send({ type: 'cancelVote', accept: true });
          if (no) no.onclick = () => send({ type: 'cancelVote', accept: false });
          if (primera) vibrar(200);
        }
        voteBox.classList.remove('hidden');
      } else { voteBox.classList.add('hidden'); voteBox.dataset.sig = ''; voteBox.innerHTML = ''; }
    }
  }
  // Botones discretos de la mesa: solo sentado y en partida.
  const enPartida = state && ['picking', 'playing', 'salida', 'handEnd', 'saleTu'].includes(state.phase)
    && mine && mine.seat !== null && mine.seat !== undefined && !mine.abandoned
    && !(m && m.tasajo && m.tasajo.yourPlace);
  const ab = $('abandonBtn'); const cb = $('cancelBtn');
  if (ab) ab.classList.toggle('hidden', !enPartida);
  if (cb) { cb.classList.toggle('hidden', !enPartida); cb.disabled = !!(m && m.cancelVote); }
}
// Contador de la elección: refresca el texto cada medio segundo para
// que se vean bajar los segundos antes de que el sistema coja por ti.
setInterval(() => {
  if (state && state.phase === 'lobby' && state.tasajoStartAt) renderLobby();
  if (state && state.phase === 'playing' && state.match && state.match.timerEnds) {
    const secs = Math.max(0, Math.ceil((state.match.timerEnds - Date.now()) / 1000));
    const ti = $('turnInfo');
    ti.textContent = ti.textContent.replace(/ · ⏱ \d+ s$/, '') + ' · ⏱ ' + secs + ' s';
    // Red de seguridad: reloj a 0 con la elección de lado pendiente ->
    // la ficha elegida entra sola por la primera cabeza válida y la
    // partida sigue (el servidor también destraba por su vigilante).
    if (secs === 0 && pendingSide) {
      const mine = me();
      if (mine && state.match.turn === mine.seat) playSelected(pendingSide.ends[0]);
    }
  }
  if (state && state.phase === 'picking' && state.match && state.match.pick) {
    $('turnInfo').textContent = pickTurnText(state.match, me());
  }
  if (state && state.match && state.match.abandon && Object.keys(state.match.abandon).length) renderAbandon(state.match);
  if (state && state.match && (state.match.idle || state.match.cancelVote)) renderIdleCancel(state.match, me());
  if (state && state.phase === 'salida' && state.match && state.match.tasajo && state.match.tasajo.salida && state.match.tasajo.salida.endsAt) {
    const el = $('salidaSecs');
    if (el) el.textContent = Math.max(0, Math.ceil((state.match.tasajo.salida.endsAt - Date.now()) / 1000));
  }
}, 500);
window.addEventListener('resize', () => {
  if (state && state.phase === 'picking' && state.match && state.match.pick) renderPick(state.match, me());
});

// Carga Tasajo: discutir la salida a mano. Cada contendiente toca una
// ficha por el dorso entre las que quedaron en la mesa; al elegir todos
// se viran a la vez y sale la más alta.
function renderSalida(m, mine) {
  const g = $('salidaGrid');
  const sal = state.phase === 'salida' && m.tasajo ? m.tasajo.salida : null;
  g.classList.toggle('hidden', !sal);
  if (!sal) { g.innerHTML = ''; return; }
  if (sal.draws) {
    g.innerHTML = '<div class="salidaDraws">' + sal.draws.map((d) =>
      '<span class="salidaDraw' + (sal.winner === d.seat ? ' win' : '') + '"><b>' + escapeHtml(seatName(d.seat)) + tx('k0444',{p0:(tileFacesHTML(d.tile[0], d.tile[1]))})).join('') + '</div>' +
      (sal.winner !== null && sal.winner !== undefined
        ? tx('k0445',{p0:(escapeHtml(seatName(sal.winner)))})
        : tx('k0446'));
    return;
  }
  const iAmContender = mine && sal.contenders.includes(mine.seat);
  const iPicked = sal.yourPick !== null && sal.yourPick !== undefined;
  let html = '<p class="salidaMsg">' + (iAmContender
    ? (iPicked ? tx('k0447') : tx('k0448'))
    : tx('k0449')) + '</p><div class="salidaBacks">';
  for (let i = 0; i < sal.boneyardCount; i++) {
    html += '<span class="back' + (iPicked && sal.yourPick === i ? ' picked' : '') + (iAmContender && !iPicked ? ' pickable' : '') + tx('k0450',{p0:(i),p1:(cubaBackSVG())});
  }
  html += tx('k0451',{p0:((sal.pickedSeats.length ? sal.pickedSeats.map(seatName).join(', ') : tx('k1109'))),p1:((sal.endsAt ? Math.max(0, Math.ceil((sal.endsAt - Date.now()) / 1000)) : 20))});
  g.innerHTML = html;
  if (iAmContender && !iPicked) g.querySelectorAll('.back.pickable').forEach((el) => { el.onclick = () => send({ type: 'salidaPick', index: Number(el.dataset.salida) }); });
}

function renderTable() {
  const m = state.match; if (!m) return;
  const mine = me();
  // Contador simple con los puntos de todos.
  const ss = m.sideScores || {};
  if (state.settings.mode === 'tasajo' && m.tasajo) {
    $('scorebar').innerHTML = tx('k0452',{p0:(m.tasajo.boneyard),p1:((m.tasajo.exited.length ? tx('k1110',{p0:(m.tasajo.exited.map(seatName).join(', '))}) : tx('k1111')))});
  } else if (state.settings.mode === 'longana' && m.longana) {
    const abiertos = m.longana.board ? m.longana.board.arms.filter((a) => a.abierto).map((a) => seatName(a.owner)) : [];
    $('scorebar').innerHTML = tx('k0453',{p0:(scorebarHtml(ss, m.target,
      (m.dataDoble ? tx('k0455') : '') +
      (abiertos.length ? tx('k1112',{p0:(abiertos.map(escapeHtml).join(', '))}) : '') +
      (state.serie && state.serie.mode === 'mejor3'
        ? tx('k0456',{p0:(Object.keys(ss).map((sd) => escapeHtml(sidePlayersName(sd)) + ' ' + ((state.serie.wins || {})[sd] || 0)).join(' · '))})
        : state.serie && state.serie.mode === 'uno' ? tx('k0457') : '')))});
  } else if (state.settings.mode === 'quincena' && m.quincena) {
    const q = m.quincena;
    $('scorebar').innerHTML = tx('k0454',{p0:(scorebarHtml(ss, m.target,
      (q.board ? tx('k1113',{p0:(q.sum)}) : '') +
      (q.last && q.last.score ? ' · +' + q.last.score + tx('k1434',{p0:(escapeHtml(seatName(q.last.seat)))}) : '')))});
  } else $('scorebar').innerHTML = scorebarHtml(ss, m.target,
    (m.dataDoble ? tx('k0455') : '') +
    (state.serie && state.serie.mode === 'mejor3'
      ? tx('k0456',{p0:(Object.keys(ss).map((sd) => escapeHtml(sidePlayersName(sd)) + ' ' + ((state.serie.wins || {})[sd] || 0)).join(' · '))})
      : state.serie && state.serie.mode === 'uno' ? tx('k0457') : ''));
  // Contrarios: dorsos «Cuba» y cantidad; «Pasa» junto a quien está pasando.
  // Al terminar la mano todos viran sus fichas para el conteo: se ven las
  // fichas de cada contrario boca arriba con los puntos que suma su mano.
  const counting = (state.phase === 'handEnd' || state.phase === 'saleTu' || state.phase === 'matchEnd') && m.revealedHands;
  const opp = $('opponents'); opp.innerHTML = '';
  state.players.filter((p) => p.seat !== null && p.seat !== undefined && (!mine || p.id !== mine.id)).forEach((p) => {
    const d = document.createElement('div');
    d.className = 'opp' + (m.turn === p.seat ? ' turn' : '');
    const pasa = m.passingSeat === p.seat ? tx('k0458') : '';
    const tasajoOut = m.tasajo && m.tasajo.exited.includes(p.seat);
    const brazoAbierto = m.longana && m.longana.board && m.longana.board.arms.some((a) => a.owner === p.seat && a.abierto)
      ? tx('k0459') : '';
    const tasajoStealable = m.tasajo && mine && m.turn === mine.seat && m.tasajo.stealVictim === p.seat && state.phase === 'playing';
    if (counting) {
      const hand = m.revealedHands[p.seat] || [];
      const pts = hand.reduce((s, t) => s + t[0] + t[1], 0);
      const faces = hand.map((t) => '<span class="tile mini">' + tileFacesHTML(t[0], t[1]) + '</span>').join('');
      d.innerHTML = '<b>' + escapeHtml(p.name) + '</b>' + (p.bot ? ' 🤖' : '') + pasa + '<br>' +
        (hand.length ? hand.length + tx('k0460',{p0:(pts)}) : tx('k0461')) +
        '<div class="backs revealed">' + faces + '</div>' + rackBarHTML(p);
    } else {
      const backs = Array.from({ length: p.tileCount || 0 }, (_, i) => '<span class="back' + (tasajoStealable ? ' stealable' : '') + tx('k0462',{p0:(i),p1:(cubaBackSVG())})).join('');
      d.innerHTML = '<b>' + escapeHtml(p.name) + '</b>' + (p.bot ? ' 🤖' : '') + pasa + brazoAbierto +
        (p.abandoned ? tx('k0463') : '') +
        (tasajoOut ? tx('k0464') : '') + '<br>' +
        (p.abandoned ? tx('k0465') : tasajoOut ? tx('k0466') : (p.tileCount ?? '') + tx('k1435')) + '<div class="backs">' + backs + '</div>' + rackBarHTML(p);
      if (tasajoStealable) d.querySelectorAll('.back.stealable').forEach((el) => { el.onclick = () => send({ type: 'steal', index: Number(el.dataset.steal) }); });
    }
    opp.appendChild(d);
  });
  renderCount(m, counting);
  // Fase de elección: parrilla de dorsos sobre el tapete.
  const picking = state.phase === 'picking' && m.pick;
  $('board').classList.toggle('picking', !!picking);
  $('pickGrid').classList.toggle('hidden', !picking);
  $('chain').classList.toggle('hidden', !!picking);
  if (picking) renderPick(m, mine);
  renderSalida(m, mine);
  // Cadena recta y unida extremo con extremo, con giros paralelos al llegar
  // al extremo. Posiciones calculadas: sin huecos ni solapes; los dobles van
  // atravesados y centrados sobre la línea, tocando a sus vecinas por el centro.
  lastChain = m.chain;
  if (state.settings.mode === 'quincena' && m.quincena && m.quincena.board) layoutQuincena(m);
  else if (state.settings.mode === 'longana' && m.longana && m.longana.board) layoutLongana(m);
  else layoutChain();
  if (!m.chain.length && !picking) $('chain').textContent = tx('k0467');
  const myTurn = mine && mine.seat !== null && mine.seat !== undefined && m.turn === mine.seat && state.phase === 'playing';
  const myMoves = myTurn ? myPlayable(m) : [];
  $('turnInfo').textContent = state.phase === 'salida' && m.tasajo && m.tasajo.salida
    ? (m.tasajo.salida.draws
      ? tx('k0468',{p0:(m.tasajo.salida.draws.map((d) => seatName(d.seat) + tx('k1114',{p0:(d.tile[0]),p1:(d.tile[1])})).join(' · ')),p1:((m.tasajo.salida.winner !== null && m.tasajo.salida.winner !== undefined ? tx('k1115',{p0:(seatName(m.tasajo.salida.winner))}) : tx('k1116')))})
      : (mine && state.youWatching ? tx('k0449') : tx('k0469')))
    : picking
    ? pickTurnText(m, mine)
    : state.phase === 'saleTu' ? tx('k0470') :
    state.phase === 'handEnd' ? handEndText(m) :
    state.phase === 'matchEnd' ? tx('k0471') :
    m.passingSeat !== null && m.passingSeat !== undefined ? (m.passingSeat === (mine && mine.seat) ? tx('k0472') : seatName(m.passingSeat) + tx('k0473')) :
    myTurn ? (state.settings.mode === 'tasajo' && !myMoves.length
        ? (m.tasajo && m.tasajo.boneyard > 0 ? (tasajoRobos > 0 ? tx('k0474') : tx('k0475')) : tx('k0476',{p0:(seatName(m.tasajo ? m.tasajo.stealVictim : m.turn))}))
        : tx('k0477',{p0:((state.settings.mode === 'longana' && !m.chain.length
            ? (m.forcedTile ? tx('k1117') : tx('k1118'))
            : state.settings.mode === 'longana'
            ? tx('k1119')
            : state.settings.mode === 'quincena' && !m.chain.length
            ? (m.forcedTile ? tx('k1120') : tx('k1121'))
            : m.forcedTile ? tx('k1122') : (m.lastEvent && m.lastEvent.type === 'rematchLead' && !m.chain.length ? tx('k1123') : '')))}))
      : tx('k0478',{p0:(seatName(m.turn)),p1:(((state.settings.mode === 'quincena' || state.settings.mode === 'longana') && !m.chain.length && m.forcedTile ? tx('k1124') : (m.lastEvent && m.lastEvent.type === 'rematchLead' && !m.chain.length ? tx('k1125') : '')))});
  // Elección de lado pendiente: los botones «aquí» vuelven a verse tras
  // cualquier estado nuevo; si ya no es mi turno o la ficha salió de mi
  // mano, la elección se cancela limpia.
  if (pendingSide) {
    const stillMine = myTurn && m.yourHand && m.yourHand.some((t) => t[0] + '-' + t[1] === pendingSide.tileId);
    if (stillMine) {
      selectedTile = pendingSide.tileId;
      showSideButtons();
      $('turnInfo').textContent = state.settings.mode === 'longana'
        ? tx('k0479')
        : state.settings.mode === 'quincena'
        ? tx('k0480')
        : tx('k0481');
    } else { pendingSide = null; selectedTile = null; hideSideButtons(); }
  }
  renderAbandon(m);
  renderIdleCancel(m, mine);
  // Carga Tasajo: si ya gané mi puesto y quedé libre, la barra lo
  // recuerda y deja salir a jugar otra mesa al momento (o seguir
  // mirando esta, sin obligación).
  const freeBar = $('tasajoFreeBar');
  if (m.tasajo && m.tasajo.yourPlace && state.phase === 'playing') {
    const puesto = m.tasajo.yourPlace === 1 ? tx('k0482') : m.tasajo.yourPlace === 2 ? tx('k0483') : tx('k0484');
    freeBar.innerHTML = tx('k0485',{p0:(puesto)});
    $('freePlayBtn').onclick = goSalaGeneral;
    freeBar.classList.remove('hidden');
  } else freeBar.classList.add('hidden');
  // Pasar: teniendo jugada no se puede pasar (botón oculto); sin jugada el
  // pase es automático con su toc toc, así que el botón nunca hace falta.
  if (myTurn && !eraMiTurno) vibrar(120); // aviso en la mano al llegar tu turno
  eraMiTurno = !!myTurn;
  const pb = $('passBtn');
  const db = $('drawBtn');
  const tasajoRobar = state.settings.mode === 'tasajo' && myTurn && !myMoves.length && m.tasajo && m.tasajo.boneyard > 0;
  // Renier (2026-12-22): al que no lleva le sale el saco transparente con
  // fichas y su texto, y las fichas restantes a la vista por el dorso
  // para elegir cuál robar tocándola, una a una hasta que lleve.
  const sackPanel = $('tasajoSackPanel');
  if (tasajoRobar) {
    const by = $('tasajoBoneyard');
    by.innerHTML = Array.from({ length: m.tasajo.boneyard }, (_, i) =>
      tx('k0486',{p0:(i),p1:(cubaBackSVG())})).join('');
    by.querySelectorAll('.back.drawable').forEach((el) => {
      el.onclick = () => { tasajoRobos++; send({ type: 'draw', index: Number(el.dataset.draw) }); };
    });
    sackPanel.classList.remove('hidden');
  } else sackPanel.classList.add('hidden');
  // Textos de Renier: al primer robo «Carga tu Tasajo y Roba Fichas»;
  // si robó y sigue sin llevar, «Sigue Robando hasta que lleves».
  if (!myTurn) tasajoRobos = 0;
  db.textContent = tasajoRobos > 0 ? tx('k0474') : tx('k0487');
  db.classList.add('hidden'); // el robo ahora se elige en el saco, a la vista
  pb.classList.toggle('hidden', !!state.youWatching || !!(myTurn && myMoves.length));
  pb.disabled = true;
  pb.textContent = (mine && m.passingSeat === mine.seat) ? 'Pasando…' : tx('k0488');
  // Letrero breve del pase: «¡Me paso!» con el nombre de quien pasa,
  // visible durante el intervalo del toc toc; no bloquea la mesa.
  const sign = $('passSign');
  if (state.code !== announcedRoom) { announcedRoom = state.code; announcedJokes.clear(); }
  // Cada broma se anuncia una sola vez por su número de secuencia. Si una
  // secuencia baja respecto a lo ya mostrado es un partido nuevo (revancha)
  // y esa broma vuelve a contar desde cero. Nunca se borra lo mostrado a
  // mitad de partido: si la primera frase de número es la del 4, su letrero no
  // puede repetirse aunque otro letrero lo interrumpa.
  const jokeSeqs = {
    think: m.thinkSeq || 0, drill: m.drillSeq || 0, bota: m.botaSeq || 0,
    num: m.numSeq || 0,
    agachao: m.agachaoSeq || 0, dobla: m.doblaSeq || 0, casino: m.casinoSeq || 0, mata: m.mataSeq || 0, pajarito: m.pajaritoSeq || 0, pollo: m.polloSeq || 0, una: m.unaSeq || 0, pegue: m.pegueSeq || 0, start: m.startSeq || 0, pullaSiete: m.pullaSieteSeq || 0,
  };
  Object.keys(jokeSeqs).forEach((k) => { if (jokeSeqs[k] < (shownJokes[k] || 0)) shownJokes[k] = 0; });
  if (!(m.thinkSeq || 0)) shownJokes.thinkPhase = 0;
  if (!(m.startSeq || 0)) shownJokes.startPhase = 0;
  sign.classList.toggle('capicuaBig', !!(m.endJoke && m.endJoke.kind === 'capicua'));
  if (m.endJoke) {
    // Bromas de fin de data de Renier (2026-12-22), una a una para
    // toda la mesa: capicúa en grande, cierre/tranque ganado bajito,
    // tranque que pierde y quedarse con el doble 9 (lechona/puerca)
    // o el doble 6 (caja del muerto).
    const ej = m.endJoke;
    const ejNames = (ej.seats || []).map((seat) => seatName(seat)).join(' y ');
    const tranqueTxt = {
      quintopiso: tx('k0489'),
      trenandando: tx('k0490'),
      rueda: tx('k0491'),
      potrero: tx('k0492'),
      pichon: tx('k0493'),
      gavilan: tx('k0494'),
    }[ej.level] || tx('k0489');
    const bajitoTxt = fraseTranque(ej);
    sign.textContent = ej.kind === 'gallinaDientes'
      ? '🐔😂 ' + ejNames + tx('k0495')
      : ej.kind === 'conclusiones'
      ? '😂 ' + fraseTranque(ej)
      : ej.kind === 'capicua'
      ? tx('k0496',{p0:(ejNames)})
      : ej.kind === 'bajito'
        ? '😂 ' + ejNames + ': «' + bajitoTxt + '»'
        : ej.kind === 'tranquePerdio'
        ? '😂 ' + ejNames + ', ' + tranqueTxt.charAt(0).toLowerCase() + tranqueTxt.slice(1)
        : ej.kind === 'queda9'
          ? '🐷😂 ' + ejNames + ': «' + (ej.level === 'puerca' ? tx('k0497') : tx('k0498')) + '»'
          : '😂 ' + ejNames + tx('k0499');
    sign.classList.add('joke');
    const ejKey = (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|endJoke|' + ej.kind + '|' + (ej.seq || 0);
    if (sign.dataset.seat !== ejKey && !announcedJokes.has(ejKey)) {
      announcedJokes.add(ejKey);
      sign.dataset.seat = ejKey;
      sign.classList.remove('hidden');
      sign.classList.remove('knock'); sign.classList.remove('jokeIn'); void sign.offsetWidth; sign.classList.add('jokeIn');
    } else if (sign.dataset.seat === ejKey) {
      sign.classList.remove('hidden');
    }
  } else if (m.passingSeat !== null && m.passingSeat !== undefined) {
    const isMe = mine && m.passingSeat === mine.seat;
    // Broma de Renier: al tercer pase seguido sale «¿Qué cogiste, números o letras?»
    const joke = m.jokeSeat !== null && m.jokeSeat !== undefined && m.jokeSeat === m.passingSeat;
    // Broma del enemigo en parejas: el compañero mató la ficha del afectado.
    const enemy = m.enemyJoke && m.enemyJoke.affected === m.passingSeat;
    // Bromas de Renier al pasarse: rotan en el partido sin repetirse
    // seguidas (el servidor manda el nivel 0-23 en cada pase, y solo
    // a quien se pasa: pase privado, 2026-12-25).
    const passJokes = [
      tx('k1436'),
      tx('k0500'),
      tx('k0501'),
      tx('k0502'),
      tx('k0503'),
      tx('k0504'),
      tx('k0505'),
      tx('k0506'),
      tx('k0507'),
      tx('k0508'),
      tx('k0509'),
      tx('k0510'),
      tx('k0511'),
      tx('k0512'),
      tx('k0513'),
      tx('k0514'),
      tx('k0515'),
      tx('k0516'),
      tx('k0517'),
      tx('k0518'),
      tx('k0519'),
      tx('k0520'),
      tx('k0521'),
      tx('k0522'),
    ];
    const passJoke = (m.passJokeLevel !== null && m.passJokeLevel !== undefined)
      ? passJokes[m.passJokeLevel % passJokes.length] : null;
    // Frases del mal compañero: rotan en el partido sin repetirse
    // seguidas (el servidor manda el nivel 0-2 en cada aparición).
    const enemyJokes = [
      tx('k1437'),
      tx('k0523'),
      tx('k0524'),
    ];
    const enemyTxt = enemyJokes[((m.enemyJoke && m.enemyJoke.level) || 0) % enemyJokes.length];
    const passBase = enemy
      ? (isMe ? '😂 ' + enemyTxt : '😂 ' + seatName(m.passingSeat) + ': «' + enemyTxt + '»')
      : joke
        ? (isMe ? tx('k0525') : '😂 ' + seatName(m.passingSeat) + tx('k0526'))
        : (isMe ? tx('k0527') : tx('k0528',{p0:(seatName(m.passingSeat))}));
    // Broma de Renier: si el contrario se pasa a tu salida, quien
    // salió le dice «¡Te cogí cagando!» (sustituye la frase del pase).
    const cagando = m.cagandoSeat !== null && m.cagandoSeat !== undefined;
    // Pase privado (Renier, 2026-12-25): el mensaje del pase solo le
    // sale a quien se pasa; a los demás solo les llega el toc toc,
    // sin letrero, para que la mesa vaya más dinámica. Se quedan
    // como estaban aprobadas «¡Te cogí cagando!» y la del enemigo,
    // que son de la mesa entera.
    if (!isMe && !enemy && !cagando) {
      sign.classList.add('hidden');
      sign.dataset.seat = '';
    } else {
      sign.textContent = cagando
        ? passBase + ' 😂 ' + seatName(m.cagandoSeat) + tx('k0529')
        : passJoke ? passBase + ' 😂 ' + passJoke : passBase;
      sign.classList.toggle('joke', true);
      const signKey = String(m.passingSeat) + (enemy ? '-enemy' + ((m.enemyJoke && m.enemyJoke.seq) || 0) : joke ? '-joke' : '') + '-pass' + (m.passJokeSeq || 0) + (cagando ? '-cagando' + (m.cagandoSeq || 0) : '');
      if (sign.dataset.seat !== signKey || sign.classList.contains('hidden')) {
        sign.dataset.seat = signKey;
        sign.classList.remove('hidden');
        sign.classList.remove('jokeIn'); sign.classList.remove('knock'); void sign.offsetWidth; sign.classList.add('knock');sign.classList.remove('knock'); sign.classList.remove('jokeIn'); void sign.offsetWidth; sign.classList.add('jokeIn');
      }
    }
  } else if (mine && m.thinkJokeSeat !== null && m.thinkJokeSeat !== undefined && m.thinkJokeSeat !== mine.seat && (!m.thinkSeq || (m.thinkSeq || 0) > (shownJokes.think || 0) || ((sign.dataset.seat || '') === 'think-' + (m.thinkSeq || 0) || (sign.dataset.seat || '').startsWith('think-' + (m.thinkSeq || 0) + '-')) || (m.thinkLevel === 'kimba' && (m.thinkSeq || 0) === (shownJokes.think || 0) && (m.thinkPhase || 0) > (shownJokes.thinkPhase || 0)))) {
    // Bromas de Renier: quien piensa demasiado provoca una frase que
    // rota en el partido para no repetirse, y les sale a los demás
    // jugadores, contrarios y compañero; a él no, para que vea la
    // mesa sin distracción (corrección de Renier, 2026-12-25; el
    // servidor tampoco le manda el nivel). La de Kimbá es un diálogo
    // en dos letreros seguidos: un contrario pregunta «¿Quién va?» y
    // el compañero del que piensa responde «Kimbá es una vieja loca»
    // (sin parejas responde otro jugador de la mesa). El aviso
    // «¿Sigues ahí?» de inactividad sigue como estaba, para quien
    // no juega.
    const thinkTxt = {
      ajedrez: tx('k0437'),
      marti: tx('k0438'),
      manana: tx('k0439'),
      yaquelin: tx('k0440'),
      espabila: tx('k0441'),
      rancho: tx('k0530'),
      chivoloco: tx('k0531'),
    }[m.thinkLevel] || tx('k0437');
    if (m.thinkLevel === 'kimba') {
      const phase = m.thinkPhase || 1;
      const speaker = phase === 1 ? m.thinkAskSeat : m.thinkAnswerSeat;
      const line = phase === 1 ? tx('k0532') : tx('k0533');
      sign.textContent = '😂 ' + seatName(speaker) + ': «' + line + '»';
    } else {
      sign.textContent = '😂 ' + seatName(m.thinkJokeSeat) + ': ' + thinkTxt;
    }
    sign.classList.add('joke');
    // Con número de secuencia (servidor nuevo) cada frase se anuncia una
    // sola vez; sin número (servidor anterior) se usa la clave clásica.
    // En Kimbá cada fase del diálogo se anuncia una vez (clave por fase).
    const thinkSeq = m.thinkSeq || 0;
    const thinkPhase = m.thinkLevel === 'kimba' ? (m.thinkPhase || 1) : 0;
    const thinkKey = thinkSeq ? 'think-' + thinkSeq + (thinkPhase ? '-' + thinkPhase : '') : 'think-' + m.thinkJokeSeat + '-' + m.thinkLevel;
    const thinkNew = thinkSeq
      ? (sign.dataset.seat !== thinkKey && (thinkSeq > (shownJokes.think || 0) || (thinkSeq === (shownJokes.think || 0) && thinkPhase > (shownJokes.thinkPhase || 0))))
      : (sign.dataset.seat !== thinkKey || sign.classList.contains('hidden'));
    if (thinkNew) {
      if (thinkSeq) { shownJokes.think = thinkSeq; shownJokes.thinkPhase = thinkPhase; }
      sign.dataset.seat = thinkKey;
      sign.classList.remove('hidden');
      sign.classList.remove('knock'); sign.classList.remove('jokeIn'); void sign.offsetWidth; sign.classList.add('jokeIn');
    } else if (sign.dataset.seat === thinkKey) {
      sign.classList.remove('hidden');
    }
  } else if (m.startJoke && m.startJoke.phase >= 1 && ((m.startSeq || 0) > (shownJokes.start || 0) || ((sign.dataset.seat || '').startsWith('start-' + (m.startSeq || 0))) || ((m.startSeq || 0) === (shownJokes.start || 0) && (m.startJoke.phase || 0) > (shownJokes.startPhase || 0)))) {
    // Bromas de arranque de Renier (2026-12-22), diálogo en dos
    // letreros con nombres: frase de inicio y respuesta de un rival
    // (grupos del 2026-12-25), visible para toda la mesa.
    const sj = m.startJoke;
    const buenaTxt = {
      fidel: tx('k0534'),
      coquito: tx('k0535'),
      yegua: tx('k0536'),
    }[sj.level] || tx('k0535');
    // Respuestas de Renier (2026-12-25) a las frases de inicio: un
    // rival contesta en la mesa. A general, B bajarle los humos al
    // que presume y C responder al que llora; las de siempre (suave,
    // oso, toro, victoria y ciego/mudo) quedan en su rotación.
    const respTxt = {
      respA0: tx('k0537'),
      respA1: tx('k0538'),
      respA2: tx('k0539'),
      respA3: tx('k0540'),
      respA4: tx('k0541'),
      respB0: tx('k0542'),
      respB1: tx('k0543'),
      respB2: tx('k0544'),
      respB3: tx('k0386'),
      respB4: tx('k0545'),
      respB5: tx('k0546'),
      respB6: tx('k0547'),
      respC0: tx('k0548'),
      respC1: tx('k0549'),
      respC2: tx('k0550'),
      respC3: tx('k0551'),
      respC4: tx('k0552'),
      suave: tx('k0553'),
      oso: tx('k0554'),
      toro: tx('k0555'),
      victoria: tx('k0556'),
      ciegomudo: tx('k0557'),
      mudo: tx('k0558'),
    }[sj.replyLevel] || tx('k0537');
    const extremaTxt = {
      africa: tx('k0559'),
      playaStart: tx('k0560'),
      enyerbao: tx('k0561'),
      buenadata: tx('k0562'),
      tanga: tx('k0563'),
    }[sj.level] || (sj.kind === 'africa' ? tx('k0559') : tx('k0560'));
    if (sj.phase === 1) {
      const line1 = sj.kind === 'buena' ? buenaTxt : extremaTxt;
      sign.textContent = '😂 ' + seatName(sj.seat) + ': «' + line1 + '»';
    } else {
      const line2 = respTxt;
      sign.textContent = '😂 ' + seatName(sj.responder) + ': «' + line2 + '»';
    }
    sign.classList.add('joke');
    const startKey = 'start-' + (m.startSeq || 0) + '-' + (sj.phase || 1);
    if (sign.dataset.seat !== startKey && ((m.startSeq || 0) > (shownJokes.start || 0) || (sj.phase || 0) > (shownJokes.startPhase || 0))) {
      shownJokes.start = m.startSeq || 0; shownJokes.startPhase = sj.phase || 1;
      sign.dataset.seat = startKey;
      sign.classList.remove('hidden');
      sign.classList.remove('knock'); sign.classList.remove('jokeIn'); void sign.offsetWidth; sign.classList.add('jokeIn');
    } else if (sign.dataset.seat === startKey) {
      sign.classList.remove('hidden');
    }
  } else if (m.pullaSieteSeat !== null && m.pullaSieteSeat !== undefined && m.pullaSietePhase === 1 && (!announcedJokes.has((m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|pullaSiete|' + (m.pullaSieteSeq || 0)) || sign.dataset.seat === (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|pullaSiete|' + (m.pullaSieteSeq || 0))) {
    // Broma de Renier: el 7/1 por el siete.
    sign.textContent = '😂 ' + seatName(m.pullaSieteSeat) + tx('k0564');
    sign.classList.add('joke');
    const pullaSieteKey = (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|pullaSiete|' + (m.pullaSieteSeq || 0);
    if (sign.dataset.seat !== pullaSieteKey && !announcedJokes.has(pullaSieteKey)) {
      announcedJokes.add(pullaSieteKey);
      shownJokes.pullaSiete = m.pullaSieteSeq;
      sign.dataset.seat = pullaSieteKey;
      sign.classList.remove('hidden');
      sign.classList.remove('knock'); sign.classList.remove('jokeIn'); void sign.offsetWidth; sign.classList.add('jokeIn');
    } else if (sign.dataset.seat === pullaSieteKey) {
      sign.classList.remove('hidden');
    }
  } else if (m.casinoSeat !== null && m.casinoSeat !== undefined && m.casinoPhase === 1 && (!announcedJokes.has((m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|casino|' + (m.casinoSeq || 0)) || sign.dataset.seat === (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|casino|' + (m.casinoSeq || 0))) {
    // Broma de Renier: salida con números bajitos (blanco, 1 o 2).
    const isMeCasino = mine && m.casinoSeat === mine.seat;
    sign.textContent = isMeCasino ? tx('k0565') : '🎰😂 ' + seatName(m.casinoSeat) + tx('k0566');
    sign.classList.add('joke');
    const casinoKey = (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|casino|' + (m.casinoSeq || 0);
    if (sign.dataset.seat !== casinoKey && !announcedJokes.has(casinoKey)) {
      announcedJokes.add(casinoKey);
      shownJokes.casino = m.casinoSeq;
      sign.dataset.seat = casinoKey;
      sign.classList.remove('hidden');
      sign.classList.remove('knock'); sign.classList.remove('jokeIn'); void sign.offsetWidth; sign.classList.add('jokeIn');
    } else if (sign.dataset.seat === casinoKey) {
      sign.classList.remove('hidden');
    }
  } else if (mine && m.doblaForSeat !== null && m.doblaForSeat !== undefined && m.doblaForSeat === mine.seat && m.doblaSeat !== null && m.doblaSeat !== undefined && m.doblaPhase === 1 && (!announcedJokes.has((m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|dobla|' + (m.doblaSeq || 0)) || sign.dataset.seat === (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|dobla|' + (m.doblaSeq || 0))) {
    // Broma de Renier: el que se va a doblar lo anuncia con su frase
    // de acostarse, en rotación sin repetirse seguida. Al doble ya
    // no le sigue el nombre del número, y al salir con doble no se
    // acuesta: anuncia su número (corrección del 2026-12-23).
    // Privada (2026-12-25): solo la ve el jugador al que le toca
    // jugar a continuación; el servidor ni la manda a los demás.
    const doblaTxt = {
      lager: tx('k0567'),
      dormir: tx('k0568'),
      te: tx('k0569'),
      tabaco: tx('k0570'),
      pueblo: tx('k0571'),
      jorobo: tx('k0572'),
      quedo: tx('k0573'),
    }[m.doblaLevel] || tx('k0567');
    const isMeDobla = mine && m.doblaSeat === mine.seat;
    sign.textContent = isMeDobla ? '😂 ' + doblaTxt : '😂 ' + seatName(m.doblaSeat) + ': «' + doblaTxt + '»';
    sign.classList.add('joke');
    const doblaKey = (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|dobla|' + (m.doblaSeq || 0);
    if (sign.dataset.seat !== doblaKey && !announcedJokes.has(doblaKey)) {
      announcedJokes.add(doblaKey);
      shownJokes.dobla = m.doblaSeq;
      sign.dataset.seat = doblaKey;
      sign.classList.remove('hidden');
      sign.classList.remove('knock'); sign.classList.remove('jokeIn'); void sign.offsetWidth; sign.classList.add('jokeIn');
    } else if (sign.dataset.seat === doblaKey) {
      sign.classList.remove('hidden');
    }
  } else if (m.agachaoSeat !== null && m.agachaoSeat !== undefined && m.agachaoPhase === 1 && (!announcedJokes.has((m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|agachao|' + (m.agachaoSeq || 0)) || sign.dataset.seat === (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|agachao|' + (m.agachaoSeq || 0))) {
    // Broma de Renier: el agachao en parejas, con trompetilla y tres
    // frases que rotan sin repetirse seguida.
    const agachaoTxt = {
      tremendo: tx('k0574'),
      cucarachas: tx('k0575'),
      feo: tx('k0576'),
      debajomesa: tx('k0577'),
      nogana: tx('k0578'),
    }[m.agachaoLevel] || tx('k0574');
    const isMeAgachao = mine && m.agachaoSeat === mine.seat;
    sign.textContent = isMeAgachao ? '😂 ' + agachaoTxt : '😂 ' + seatName(m.agachaoSeat) + ', ' + agachaoTxt.charAt(0).toLowerCase() + agachaoTxt.slice(1);
    sign.classList.add('joke');
    const agachaoKey = (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|agachao|' + (m.agachaoSeq || 0);
    if (sign.dataset.seat !== agachaoKey && !announcedJokes.has(agachaoKey)) {
      announcedJokes.add(agachaoKey);
      shownJokes.agachao = m.agachaoSeq;
      sign.dataset.seat = agachaoKey;
      sign.classList.remove('hidden');
      sign.classList.remove('knock'); sign.classList.remove('jokeIn'); void sign.offsetWidth; sign.classList.add('jokeIn');
    } else if (sign.dataset.seat === agachaoKey) {
      sign.classList.remove('hidden');
    }
  } else if (m.mataSeat !== null && m.mataSeat !== undefined && m.mataPhase === 1 && (!announcedJokes.has((m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|mata|' + (m.mataSeq || 0)) || sign.dataset.seat === (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|mata|' + (m.mataSeq || 0))) {
    // Broma de Renier: mata su salida o su ficha dura porque le han
    // repetido un número y ya no tiene más para responder; cuatro
    // frases que rotan sin repetirse seguida.
    const mataTxt = {
      pajaro: tx('k0579'),
      piedra: tx('k0580'),
      montolio: tx('k0581'),
      mojon: tx('k0582'),
    }[m.mataLevel] || tx('k0579');
    const isMeMata = mine && m.mataSeat === mine.seat;
    sign.textContent = isMeMata ? '😂 ' + mataTxt : '😂 ' + seatName(m.mataSeat) + ': «' + mataTxt + '»';
    sign.classList.add('joke');
    const mataKey = (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|mata|' + (m.mataSeq || 0);
    if (sign.dataset.seat !== mataKey && !announcedJokes.has(mataKey)) {
      announcedJokes.add(mataKey);
      shownJokes.mata = m.mataSeq;
      sign.dataset.seat = mataKey;
      sign.classList.remove('hidden');
      sign.classList.remove('knock'); sign.classList.remove('jokeIn'); void sign.offsetWidth; sign.classList.add('jokeIn');
    } else if (sign.dataset.seat === mataKey) {
      sign.classList.remove('hidden');
    }
  } else if (m.pajaritoSeat !== null && m.pajaritoSeat !== undefined && m.pajaritoPhase === 1 && (!announcedJokes.has((m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|pajarito|' + (m.pajaritoSeq || 0)) || sign.dataset.seat === (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|pajarito|' + (m.pajaritoSeq || 0))) {
    // Broma de Renier: lo apretaron y se vio obligado a jugar una
    // bajita (blanco-pulla o doble blanco) porque era su única ficha
    // jugable; dos frases que rotan sin repetirse seguida, con el
    // nombre del apretado para toda la mesa.
    const pajaritoTxt = {
      pajarito: tx('k0583'),
      laguna: tx('k0584'),
    }[m.pajaritoLevel] || tx('k0583');
    sign.textContent = '😂 ' + seatName(m.pajaritoSeat) + ': «' + pajaritoTxt + '»';
    sign.classList.add('joke');
    const pajaritoKey = (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|pajarito|' + (m.pajaritoSeq || 0);
    if (sign.dataset.seat !== pajaritoKey && !announcedJokes.has(pajaritoKey)) {
      announcedJokes.add(pajaritoKey);
      shownJokes.pajarito = m.pajaritoSeq;
      sign.dataset.seat = pajaritoKey;
      sign.classList.remove('hidden');
      sign.classList.remove('knock'); sign.classList.remove('jokeIn'); void sign.offsetWidth; sign.classList.add('jokeIn');
    } else if (sign.dataset.seat === pajaritoKey) {
      sign.classList.remove('hidden');
    }
  } else if (m.polloSeats && m.polloSeats.length && m.polloPhase === 1 && (!announcedJokes.has((m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|pollo|' + (m.polloSeq || 0)) || sign.dataset.seat === (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|pollo|' + (m.polloSeq || 0))) {
    // Broma de Renier: en la última data, con un bando a tiro de
    // cerrar y el contrario a cero, viene la pollona: dos frases
    // que rotan sin repetirse seguida.
    const polloTxt = m.polloLevel === 'amarra' ? tx('k0585') : tx('k0586');
    const isMePollo = mine && m.polloSeats.includes(mine.seat);
    sign.textContent = isMePollo ? '🐔😂 ' + polloTxt : '🐔😂 ' + m.polloSeats.map((seat) => seatName(seat)).join(' y ') + ': ' + polloTxt.charAt(0).toLowerCase() + polloTxt.slice(1);
    sign.classList.add('joke');
    const polloKey = (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|pollo|' + (m.polloSeq || 0);
    if (sign.dataset.seat !== polloKey && !announcedJokes.has(polloKey)) {
      announcedJokes.add(polloKey);
      shownJokes.pollo = m.polloSeq;
      sign.dataset.seat = polloKey;
      sign.classList.remove('hidden');
      sign.classList.remove('knock'); sign.classList.remove('jokeIn'); void sign.offsetWidth; sign.classList.add('jokeIn');
    } else if (sign.dataset.seat === polloKey) {
      sign.classList.remove('hidden');
    }
  } else if (m.pegueSeat !== null && m.pegueSeat !== undefined && m.peguePhase === 1 && (!announcedJokes.has((m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|pegue|' + (m.pegueSeq || 0)) || sign.dataset.seat === (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|pegue|' + (m.pegueSeq || 0))) {
    // Broma de Renier: al que le queda una ficha y la tiene puesta,
    // antes de jugar anuncia que se pega; cuatro frases en rotación.
    const pegueTxt = {
      mepegue: tx('k0587'),
      clases: tx('k0588'),
      noganaagua: tx('k0589'),
      maternidad: 'A llorar a maternidad',
    }[m.pegueLevel] || tx('k0587');
    sign.textContent = '😂 ' + seatName(m.pegueSeat) + ': «' + pegueTxt + '»';
    sign.classList.add('joke');
    const pegueKey = (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|pegue|' + (m.pegueSeq || 0);
    if (sign.dataset.seat !== pegueKey && !announcedJokes.has(pegueKey)) {
      announcedJokes.add(pegueKey);
      shownJokes.pegue = m.pegueSeq;
      sign.dataset.seat = pegueKey;
      sign.classList.remove('hidden');
      sign.classList.remove('knock'); sign.classList.remove('jokeIn'); void sign.offsetWidth; sign.classList.add('jokeIn');
    } else if (sign.dataset.seat === pegueKey) {
      sign.classList.remove('hidden');
    }
  } else if (m.unaSeat !== null && m.unaSeat !== undefined && m.unaPhase === 1 && (!announcedJokes.has((m.matchSeq || 1) + '|' + (m.handNumber || 0) + tx('k0590',{p0:((m.unaSeq || 0))})) || sign.dataset.seat === (m.matchSeq || 1) + '|' + (m.handNumber || 0) + tx('k0590',{p0:((m.unaSeq || 0))}))) {
    // Broma de Renier: al que le queda una sola ficha, el de arriba
    // le dice «Dame esa, que me pego» y variantes en rotación.
    const unaTxt = {
      dameesa: tx('k0591'),
      venconesta: tx('k0592'),
      dameesta: tx('k0593'),
      espaldaenjabonao: tx('k0594'),
    }[m.unaLevel] || tx('k0591');
    sign.textContent = '😂 ' + seatName(m.unaSpeaker) + ' a ' + seatName(m.unaSeat) + ': «' + unaTxt + '»';
    sign.classList.add('joke');
    const unaKey = (m.matchSeq || 1) + '|' + (m.handNumber || 0) + tx('k0590',{p0:((m.unaSeq || 0))});
    if (sign.dataset.seat !== unaKey && !announcedJokes.has(unaKey)) {
      announcedJokes.add(unaKey);
      shownJokes.una = m.unaSeq;
      sign.dataset.seat = unaKey;
      sign.classList.remove('hidden');
      sign.classList.remove('knock'); sign.classList.remove('jokeIn'); void sign.offsetWidth; sign.classList.add('jokeIn');
    } else if (sign.dataset.seat === unaKey) {
      sign.classList.remove('hidden');
    }
  } else if (m.botaSeat !== null && m.botaSeat !== undefined && (!announcedJokes.has((m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|bota|' + (m.botaSeq || 0)) || sign.dataset.seat === (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|bota|' + (m.botaSeq || 0))) {
    // Broma de Renier: siempre tirar fichas altas sin mirar es ser un bota gorda.
    const isMeB = mine && m.botaSeat === mine.seat;
    sign.textContent = isMeB ? tx('k0595') : '😂 ' + seatName(m.botaSeat) + tx('k0596');
    sign.classList.add('joke');
    const botaKey = (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|bota|' + (m.botaSeq || 0);
    if (sign.dataset.seat !== botaKey && !announcedJokes.has(botaKey)) {
      announcedJokes.add(botaKey);
      shownJokes.bota = m.botaSeq;
      sign.dataset.seat = botaKey;
      sign.classList.remove('hidden');
      sign.classList.remove('knock'); sign.classList.remove('jokeIn'); void sign.offsetWidth; sign.classList.add('jokeIn');
    } else if (sign.dataset.seat === botaKey) {
      sign.classList.remove('hidden');
    }
  } else if (m.drillSeat !== null && m.drillSeat !== undefined && (!announcedJokes.has((m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|drill|' + (m.drillSeq || 0)) || sign.dataset.seat === (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|drill|' + (m.drillSeq || 0))) {
    // Broma de Renier: 6 turnos seguidos jugando sin pasarse, con tres
    // frases que rotan: el taladro, la lata de pintura y la botica.
    const drillTxt = m.drillLevel === 'pintura' ? tx('k0597')
      : m.drillLevel === 'botica' ? tx('k0598')
      : tx('k0599');
    const isMe = mine && m.drillSeat === mine.seat;
    sign.textContent = isMe ? '😂 ' + drillTxt : '😂 ' + seatName(m.drillSeat) + ', ' + drillTxt.charAt(1).toLowerCase() + drillTxt.slice(2);
    sign.classList.add('joke');
    // Cada taladro se anuncia una sola vez: la secuencia del servidor
    // evita que el letrero se repita si otro letrero lo interrumpe o
    // si la cadena crece mientras está en pantalla.
    const drillKey = (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|drill|' + (m.drillSeq || 0);
    if (sign.dataset.seat !== drillKey && !announcedJokes.has(drillKey)) {
      announcedJokes.add(drillKey);
      shownJokes.drill = m.drillSeq;
      sign.dataset.seat = drillKey;
      sign.classList.remove('hidden');
      sign.classList.remove('knock'); sign.classList.remove('jokeIn'); void sign.offsetWidth; sign.classList.add('jokeIn');
    } else if (sign.dataset.seat === drillKey) {
      sign.classList.remove('hidden');
    }
  } else if (mine && m.numForSeat !== null && m.numForSeat !== undefined && m.numForSeat === mine.seat && m.numSeat !== null && m.numSeat !== undefined && m.numPhase === 1 && (!announcedJokes.has((m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|num|' + (m.numSeq || 0)) || sign.dataset.seat === (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|num|' + (m.numSeq || 0))) {
    // Corrección de Renier (2026-12-23): la frase de cada número sale
    // al jugar ese número en cualquier ficha (la cabeza nueva), ya
    // no solo al jugar su doble; al doble le queda solo la de
    // acostarse, salvo en la salida, donde anuncia su número. Va la
    // última en prioridad y el servidor la pone en
    // cola tras las demás bromas de la jugada, para no taparlas.
    // Privada (2026-12-25): solo la ve el jugador al que le toca
    // jugar a continuación, «para no colapsar la pagina»; el
    // servidor ni la manda a los demás.
    const NUM_TXT = {
      0: { emoji: '⚪😂', fallback: tx('k0600'), txt: {
      blanquizal: tx('k0600'),
      blanquita: tx('k0601'),
      pesa: tx('k0602'),
      carcel: tx('k0603'),
      nieve: tx('k0604'),
      hueso: tx('k0605'),
      coco: tx('k0606'),
      fantasma: tx('k0607'),
      pela: tx('k0608'),
      cajadeleche: tx('k0609'),
      blanquitasricas: tx('k0610'),
      whiteparaguay: tx('k0611'),
      bajita: tx('k0612'),
    } },
      1: { emoji: '😂', fallback: tx('k0613'), txt: {
      lunar: tx('k0614'),
      buey: tx('k0615'),
      una: tx('k0616'),
      pulla: tx('k0613'),
      chicharo: tx('k0617'),
      palito: tx('k0618'),
      fosforo: tx('k0619'),
      clavito: tx('k0620'),
      puntilla: tx('k0621'),
      caballo: tx('k0622'),
      puntapregunta: tx('k0623'),
      unarrascas: tx('k0624'),
      puntoandabuscando: tx('k0625'),
      unicoremedio: tx('k0626'),
    } },
      2: { emoji: '🍬😂', fallback: tx('k0627'), txt: {
      dulce: tx('k0627'),
      copelia: tx('k0628'),
      dulcinea: tx('k0629'),
      duque: tx('k0630'),
      patico: tx('k0631'),
      cisne: tx('k0632'),
      parejita: tx('k0633'),
      dueto: tx('k0634'),
      duquesne: tx('k0635'),
      pato: tx('k0636'),
      dulcecoco: tx('k0637'),
      maridoelda: tx('k0638'),
      dondesino: tx('k0639'),
      perramanolo: tx('k0640'),
      jimaguas: tx('k0641'),
      duquesaexpresa: tx('k0642'),
      duquebuckingham: tx('k0643'),
      duduloco: tx('k0644'),
    } },
      3: { emoji: '🔥😂', fallback: tx('k0645'), txt: {
      tribilin: tx('k0645'),
      tripita: tx('k0646'),
      trio: tx('k0647'),
      triquiti: tx('k0648'),
      teresa: tx('k0649'),
      cuello: tx('k0650'),
      tristeza: tx('k0651'),
      tridente: tx('k0652'),
      trespatines: tx('k0653'),
      triangulo: tx('k0654'),
      trilogia: tx('k0655'),
      teresamimujer: tx('k0656'),
      horalola: tx('k0657'),
      tristejosejose: tx('k0658'),
      trenzapelo: tx('k0659'),
      teresadulcera: tx('k0660'),
      trenmejor: tx('k0661'),
      trinosinsonte: tx('k0662'),
      tristecamino: tx('k0663'),
      trestristestigres: tx('k0664'),
      teresitaniurka: tx('k0665'),
      tripacorazon: tx('k0666'),
    } },
      4: { emoji: '😂', fallback: tx('k0667'), txt: {
      tula: tx('k0667'),
      cuatrero: tx('k0668'),
      bomberos: tx('k0669'),
      gato: tx('k0670'),
      murieron: tx('k0671'),
      escuelas: tx('k0672'),
      mesa: tx('k0673'),
      silla: tx('k0674'),
      cuarteto: tx('k0675'),
      cuatroesquinas: tx('k0676'),
      tulacandela: tx('k0677'),
      cuartelmoncada: tx('k0678'),
      cuacara: tx('k0679'),
      cuarticoigualito: tx('k0680'),
      corralpuerco: tx('k0681'),
      murieronpanduro: tx('k0682'),
      cuatraca: tx('k0683'),
      cuatropatasmesa: tx('k0684'),
    } },
      5: { emoji: '🍽️😂', fallback: tx('k0685'), txt: {
      comer: tx('k0685'),
      curvas: tx('k0686'),
      quintin: tx('k0687'),
      monja: tx('k0688'),
      murieron5: tx('k0689'),
      quincena: tx('k0690'),
      manita: tx('k0691'),
      quinteto: tx('k0692'),
      cincoesquinas: tx('k0693'),
      cincomentarios: tx('k0694'),
      sincolapatos: tx('k0695'),
      sinculorabuses: tx('k0696'),
      quinque: tx('k0697'),
      cincolatinos: tx('k0698'),
      sincolapez: tx('k0699'),
      mojatelospies: tx('k0700'),
      kikitomas: tx('k0701'),
    } },
      6: { emoji: '🤪😂', fallback: tx('k0702'), txt: {
      loco: tx('k0702'),
      sixto: tx('k0703'),
      ceiba: tx('k0704'),
      aceite: tx('k0705'),
      murieron6: tx('k0706'),
      mediadocena: tx('k0707'),
      sexteto: tx('k0708'),
      seisdeenero: tx('k0709'),
      septetopinero: tx('k0710'),
      sextolanina: tx('k0711'),
      sextetosantiaguero: tx('k0712'),
      ceibamocha: tx('k0713'),
      hombresierra: tx('k0714'),
      sehizopanoir: tx('k0715'),
      seisseismatematicas: tx('k0716'),
      aceiteagua: tx('k0717'),
      sevillaespana: tx('k0718'),
      serviliochofer: tx('k0719'),
    } },
      7: { emoji: '🎃😂', fallback: tx('k0720'), txt: {
      septiembre: tx('k0720'),
      sucio: tx('k0721'),
      nadie: tx('k0722'),
      murieron7: tx('k0723'),
      septeto: tx('k0724'),
      sietecolores: tx('k0725'),
      semana: tx('k0726'),
      suerte: tx('k0727'),
      septimoarte: tx('k0728'),
      apestoso: tx('k0729'),
      harryelsucio: tx('k0730'),
      quenoseda: tx('k0731'),
    } },
      8: { emoji: '😂', fallback: tx('k0732'), txt: {
      ochoa: tx('k0732'),
      octavio: tx('k0733'),
      oshun: tx('k0734'),
      octeto: tx('k0735'),
      ochocalles: tx('k0736'),
      infinito: tx('k0737'),
      gafas: tx('k0738'),
      octaviotabo: tx('k0739'),
      horchatafria: tx('k0740'),
    } },
      9: { emoji: '🐷😂', fallback: tx('k0741'), txt: {
      pesa9: tx('k0742'),
      puerca: tx('k0743'),
      gorda: tx('k0741'),
      novena: tx('k0744'),
      none: tx('k0745'),
      nuevecito: tx('k0746'),
      nuevitas: tx('k0747'),
      noventa: tx('k0748'),
      nuevevidas: tx('k0749'),
      nuevemeses: tx('k0750'),
      nueveesquinas: tx('k0751'),
      cajadelager: tx('k0752'),
      nuevoenbarrio: tx('k0753'),
      noviembre: tx('k0754'),
      lanegra: tx('k0755'),
      eltanque: tx('k0756'),
      gordamanteca: tx('k0757'),
      cajacerezas: tx('k0758'),
      novenasinfonia: tx('k0759'),
      novenoinning: tx('k0760'),
      nananina: tx('k0761'),
      novatropin: tx('k0762'),
    } },
    };
    const numInfo = NUM_TXT[m.numNumber] || NUM_TXT[9];
    const numTxt = numInfo.txt[m.numLevel] || numInfo.fallback;
    const isMeNum = mine && m.numSeat === mine.seat;
    sign.textContent = isMeNum ? numInfo.emoji + ' ' + numTxt : numInfo.emoji + ' ' + seatName(m.numSeat) + ': ' + numTxt;
    sign.classList.add('joke');
    const numKey = (m.matchSeq || 1) + '|' + (m.handNumber || 0) + '|num|' + (m.numSeq || 0);
    if (sign.dataset.seat !== numKey && !announcedJokes.has(numKey)) {
      announcedJokes.add(numKey);
      shownJokes.num = m.numSeq;
      sign.dataset.seat = numKey;
      sign.classList.remove('hidden');
      sign.classList.remove('knock'); sign.classList.remove('jokeIn'); void sign.offsetWidth; sign.classList.add('jokeIn');
    } else if (sign.dataset.seat === numKey) {
      sign.classList.remove('hidden');
    }
  } else {
    sign.classList.add('hidden');
    sign.dataset.seat = '';
  }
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
        b.textContent = seat === mine.seat ? 'Salgo yo' : tx('k0763',{p0:(seatName(seat))});
        b.onclick = () => send({ type: 'saleTu', seat });
        btns.appendChild(b);
      });
    } else btns.textContent = seatName(m.saleTu.chooserSeat) + tx('k0764');
  } else st.classList.add('hidden');
  // Resultado y resumen del partido
  const rb = $('resultBox');
  if (state.phase === 'matchEnd' && m.result) {
    rb.classList.remove('hidden');
    rb.innerHTML = resultHtml(m);
    const btns = document.createElement('div'); btns.className = 'resultBtns';
    const serie = (m.result && m.result.serie) || state.serie || null;
    const rem = document.createElement('button');
    rem.textContent = state.settings.campeones ? tx('k0765')
      : serie && serie.mode === 'mejor3' && serie.done
        ? tx('k1565')
        : serie && serie.mode === 'mejor3' && !serie.done
          ? tx('k0766',{p0:(Object.keys(m.result.sideScores || {}).map((sd) => (serie.wins || {})[sd] || 0).join('-'))})
          : tx('k0767');
    rem.className = 'rematchBtn';
    applyRematchBtn(rem, rem.textContent);
    const copy = document.createElement('button');
    copy.className = 'alt'; copy.textContent = tx('k0768');
    copy.onclick = () => copySummary(m, copy);
    let replayBtn = null;
    if (m.result && m.result.replay) {
      replayBtn = document.createElement('button');
      replayBtn.className = 'alt replayOpenBtn';
      replayBtn.textContent = tx('k0769');
      replayBtn.title = tx('k0770');
      const mineSeat = mine && mine.seat !== null && mine.seat !== undefined ? mine.seat
        : (mine && mine.freedSeat !== null && mine.freedSeat !== undefined ? mine.freedSeat : null);
      replayBtn.onclick = () => openReplay(m.result.replay, mineSeat);
    }
    const exit = document.createElement('button');
    exit.className = 'alt resultExitBtn'; exit.textContent = tx('k0771');
    exit.title = tx('k0772');
    exit.onclick = goSalaGeneral;
    if (!state.youWatching && (!serie || serie.canRematch !== false)) btns.appendChild(rem);
    // Ventana final tipo Chess.com (Renier, 2026-12-31): junto a la
    // revancha, «Nueva partida» con otro jugador. En Solo 1 no hay
    // revancha, pero Nueva partida sí; espectador, sin botón.
    if (!state.youWatching) {
      const nueva = document.createElement('button');
      nueva.className = 'big nuevaPartidaBtn'; nueva.textContent = tx('k1566');
      nueva.onclick = nuevaPartidaOtroJugador;
      btns.appendChild(nueva);
    }
    btns.append(copy, exit);
    if (replayBtn) btns.appendChild(replayBtn);
    // Agilizar (Renier, 2026-12-31): botones arriba del resumen,
    // sin bajar a buscar dónde se pide revancha.
    btns.classList.add('finalWindowBtns');
    rb.insertBefore(btns, rb.firstChild);
    const proposalLine = rematchProposalLineHtml();
    if (proposalLine) {
      const pl = document.createElement('div');
      pl.innerHTML = proposalLine;
      rb.insertBefore(pl.firstChild, rb.firstChild);
    }
    const reacHtml = reaccionesHtml(m.result);
    if (reacHtml) {
      const reacWrap = document.createElement('div');
      reacWrap.innerHTML = reacHtml;
      rb.appendChild(reacWrap.firstChild);
      wireReacciones(rb);
    }
  } else rb.classList.add('hidden');
}

function handEndText(m) {
  const e = m.lastEvent || {};
  if (e.longana && e.kind === 'longanaPegado') return tx('k0773',{p0:(seatName(e.winnerSeat)),p1:(e.points)});
  if (e.longana && e.kind === 'longanaTranque') return tx('k0774',{p0:(seatName(e.winnerSeat)),p1:(e.points)});
  if (e.quincena && e.kind === 'quincenaPegado') return tx('k0775',{p0:(seatName(e.winnerSeat))});
  if (e.quincena && e.kind === 'quincenaTranque') return tx('k0776',{p0:(seatName(e.winnerSeat))});
  if (e.type === 'tie') return tx('k0777');
  if (e.kind === 'domino') return tx('k0778',{p0:((e.capicua ? tx('k1126') : '')),p1:(sideLabel(e.winnerSeat)),p2:(e.points)});
  return tx('k0779',{p0:((e.tranque ? tx('k1127') : tx('k1128'))),p1:(sideLabel(e.winnerSeat)),p2:(e.points)});
}

// Conteo al terminar la mano: cada jugador vira sus fichas y se ve cuánto
// suma su mano, coherente con los tantos anotados (los perdedores pagan
// lo que les queda; capicúa y data doble multiplican).
function renderCount(m, counting) {
  const box = $('countBox');
  if (!counting) { box.classList.add('hidden'); box.innerHTML = ''; return; }
  const e = m.lastEvent || {};
  const hist = (m.handHistory || [])[m.handHistory.length - 1] || {};
  const seats = state.players.filter((p) => p.seat !== null && p.seat !== undefined).sort((a, b) => a.seat - b.seat);
  let h = tx('k0780',{p0:(m.handNumber)});
  seats.forEach((p) => {
    const hand = m.revealedHands[p.seat] || [];
    const pts = hand.reduce((s, t) => s + t[0] + t[1], 0);
    const faces = hand.map((t) => '<span class="tile mini">' + tileFacesHTML(t[0], t[1]) + '</span>').join('');
    h += '<div class="countRow"><b>' + escapeHtml(p.name) + '</b>' +
      '<span class="countTiles">' + (faces || tx('k0781')) + '</span>' +
      tx('k0782',{p0:(pts)});
  });
  // Broma de Renier: virarse con el doble blanco o muy pocos tantos es
  // estar «en la playa»; si repite en el partido, «y no escampa».
  (e.playa || []).forEach((pj) => {
    const name = seatName(pj.seat);
    h += '<div class="countNote">' + (pj.level === 'noescampa'
      ? tx('k0783',{p0:(escapeHtml(name))})
      : pj.level === 'palangana'
        ? tx('k0784',{p0:(escapeHtml(name))})
        : pj.level === 'bikini'
          ? tx('k0785',{p0:(escapeHtml(name))})
          : tx('k0786',{p0:(escapeHtml(name))})) + '</div>';
  });
  // Broma de Renier al terminar la data: a los perdedores les toca dar agua.
  if (e.mayoralSeats && e.mayoralSeats.length) {
    const mine2 = state.players.find((p) => p.id === state.you);
    const iLost = mine2 && e.mayoralSeats.includes(mine2.seat);
    const names = e.mayoralSeats.map((s) => escapeHtml(seatName(s))).join(' y ');
    const mayoralTxt = {
      mayoral: tx('k0787'),
      guaguero: tx('k0788'),
      brazo: tx('k0789'),
    }[e.mayoralLevel] || tx('k0787');
    h += '<div class="countNote">' + (iLost
      ? '😂 ¡' + mayoralTxt + '!'
      : '😂 ' + names + ': «' + mayoralTxt + '»') + '</div>';
  }
  // Broma de Renier: quedarse con muchas fichas al final de la data.
  if (e.guardaSeats && e.guardaSeats.length) {
    const namesG = e.guardaSeats.map((s) => escapeHtml(seatName(s))).join(' y ');
    h += '<div class="countNote">😂 ' + namesG + tx('k0790');
  }
  // Bromas de fin de data también en el conteo (capicúa, cierre/
  // tranque ganado bajito, tranque perdedor, lechona/puerca con el
  // 9, caja del muerto con el 6).
  (e.endJokes || []).forEach((ej) => {
    const namesE = (ej.seats || []).map((seat) => escapeHtml(seatName(seat))).join(' y ');
    const tranqueTxtE = {
      quintopiso: tx('k0489'),
      trenandando: tx('k0490'),
      rueda: tx('k0491'),
      potrero: tx('k0492'),
      pichon: tx('k0493'),
      gavilan: tx('k0494'),
    }[ej.level] || tx('k0489');
    const bajitoTxtE = fraseTranque(ej);
    h += '<div class="countNote">' + (ej.kind === 'gallinaDientes'
      ? '🐔😂 ' + namesE + tx('k0495')
      : ej.kind === 'conclusiones'
      ? '😂 ' + fraseTranque(ej)
      : ej.kind === 'capicua'
      ? tx('k0791',{p0:(namesE)})
      : ej.kind === 'bajito'
        ? '😂 ' + namesE + ': «' + bajitoTxtE + '»'
        : ej.kind === 'tranquePerdio'
        ? '😂 ' + namesE + ', ' + tranqueTxtE.charAt(0).toLowerCase() + tranqueTxtE.slice(1)
        : ej.kind === 'queda9'
          ? '🐷😂 ' + namesE + ': «' + (ej.level === 'puerca' ? tx('k0497') : tx('k0498')) + '»'
          : '😂 ' + namesE + tx('k0499')) + '</div>';
  });
  if (e.quincena && e.handScores) {
    h += tx('k0792',{p0:(e.handScores.map((v, seat) => escapeHtml(seatName(seat)) + ' +' + v).join(' · '))});
  } else if (e.type === 'tie') {
    h += tx('k0793');
  } else if (hist.points !== undefined) {
    const mult = (hist.capicua ? tx('k0794') : '') + (hist.dataDoble ? tx('k0795') : '');
    h += '<div class="countNote">' + sideLabel(hist.winnerSeat) + tx('k1438',{p0:(hist.points),p1:(tx('k0796',{p0:(mult)}))});
  }
  box.innerHTML = h;
  box.classList.remove('hidden');
}

// Historia del culillo desde el marcador acumulado mano a mano.
function culilloStory(m) {
  const r = m.result; if (!r.culillo) return '';
  const victim = r.culillo.victimSide;
  let snap = null;
  for (const x of m.handHistory) {
    if (!x.running) continue;
    const ahead = Object.keys(x.running).every((o) => o === victim || x.running[victim] > x.running[o]);
    if (ahead && m.target - x.running[victim] <= 10 && x.running[victim] < m.target) snap = x;
  }
  const marcador = snap ? tx('k0797',{p0:(Object.keys(snap.running).map((sd) => sideName(sd) + ' ' + snap.running[sd]).join(' · ')),p1:(snap.hand)}) : '';
  return tx('k1460', { p0: sideName(victim), p1: r.culillo.needed, p2: sideName(r.winnerSide) }) + tx('k0798',{p0:(marcador)});
}

function resultHtml(m) {
  if (m.result && m.result.tasajo) {
    const r = m.result;
    let h = tx('k0799');
    r.placements.forEach((seat, i) => { h += '<p>' + (i + 1) + '. ' + escapeHtml(seatName(seat)) + tx('k0800'); });
    h += '<p><b>' + escapeHtml(seatName(r.loserSeat)) + tx('k0801');
    if (r.abandonSeat !== null && r.abandonSeat !== undefined) h += '<p>🚪 ' + escapeHtml(seatName(r.abandonSeat)) + tx('k0802');
    return h;
  }
  const r = m.result;
  const s = r.summary || {};
  const mySide = mySideOf();
  const youWon = mySide === null ? undefined : mySide === String(r.winnerSide);
  // El resultado manda: tarjeta final protagonista primero, sin
  // buscarlo entre los datos.
  let h = finalCardHtml(r, youWon) ||
    (tx('k0803',{p0:(escapeHtml(sidePlayersName(r.winnerSide, r)))}));
  // Frase final del ganador también en el resumen (Renier,
  // 2026-12-26: en la celebración se iba a los 9 s y la que veía
  // repetida era la broma bajito del conteo, «Únete como Voltus
  // 5»). Justo tras la tarjeta final, solo si ganó, con el MISMO
  // marks.finalPhraseIndex de la celebración (sin sacar otra de
  // la baraja) y sin consumir la rotación local de respaldo al
  // repintar el resumen: si falta el índice del servidor, aquí
  // no sale frase. Al perdedor y al espectador, nunca.
  if (youWon) h += fraseFinalGanadorHtml(r, true);
  h += derrotaImgHtml(r, youWon);
  h += zapatoImgHtml(r);
  h += pollonaImgHtml(r, youWon);
  h += culilloImgHtml(r);
  if (r.serie && r.serie.mode === 'uno') {
    h += tx('k0804');
  } else if (r.serie && r.serie.mode === 'mejor3') {
    const sw = r.serie.wins || {};
    const serieTxt = Object.keys(r.sideScores || {}).map((sd) => sideName(sd) + ' ' + (sw[sd] || 0)).join(' · ');
    h += r.serie.done
      ? tx('k0805',{p0:((sw[r.serie.champion] || 2)),p1:(Math.max(0, ...Object.keys(sw).filter((sd) => String(sd) !== String(r.serie.champion)).map((sd) => sw[sd] || 0))),p2:(sideName(r.serie.champion)),p3:(serieTxt)})
      : tx('k0806',{p0:(serieTxt)});
  }
  if (r.abandon) h += tx('k0807',{p0:(escapeHtml(r.abandon.name)),p1:((r.abandon.reason === 'inactividad' ? tx('k1129')
        : r.abandon.voluntary ? tx('k1130')
        : r.abandon.continued ? tx('k1131')
        : tx('k1132')))});
  if (r.pollonaSides.length) h += tx('k0808',{p0:(r.pollonaSides.map(sideName).join(', '))});
  if (r.zapatoSides.length) h += tx('k0809',{p0:(r.zapatoSides.map(sideName).join(', '))});
  if (r.culillo) h += tx('k0810',{p0:(culilloStory(m))});
  h += tx('k0811');
  h += tx('k0812');
  m.handHistory.forEach((x) => {
    const nota = x.kind === 'longanaPegado' ? tx('k0813') : x.kind === 'longanaTranque' ? tx('k0814') : x.kind === 'quincenaPegado' ? tx('k0813') : x.kind === 'quincenaTranque' ? tx('k0814') : x.capicua ? tx('k0815') : x.tranque ? tx('k0816') : x.kind === 'blocked' ? tx('k0817') : x.kind === 'domino' ? tx('k0818') : x.dataDoble ? tx('k0819') : '';
    const acumulado = x.running
      ? Object.keys(x.running).map((sd) => escapeHtml(sidePlayersName(sd, r)) + ' ' + x.running[sd]).join(' · ') : '';
    h += '<tr class="' + (x.winSide === null ? 'tieRow' : 'winRow') + '"><td>' + x.hand + '</td><td>' +
      (x.winSide === null ? tx('k0138') : escapeHtml(sidePlayersName(x.winSide, r))) + '</td><td><b>' + x.points + '</b></td><td>' +
      (nota ? '<span class="handNote">' + nota + '</span>' : '') +
      (acumulado ? tx('k0820',{p0:(acumulado),p1:((x.passes || 0)),p2:((nota ? ' · ' + nota : ''))}) : '') +
      '</td><td>' + (x.passes || 0) + '</td></tr>';
  });
  h += '</table></div>';
  h += tx('k0821');
  h += tx('k0822',{p0:((s.handsPlayed ?? m.handHistory.length))});
  if (s.bestHand) h += tx('k0823',{p0:(s.bestHand.hand),p1:(s.bestHand.points),p2:(sideName(s.bestHand.winSide))});
  if (state.settings.mode !== 'quincena' && state.settings.mode !== 'longana') h += tx('k0824',{p0:((s.capicuas ?? 0))});
  h += tx('k0825',{p0:((s.totalPasses ?? 0)),p1:((s.passesBySeat ? ' (' + s.passesBySeat.map((v, seat) => seatName(seat) + ' ' + v).join(' · ') + ')' : ''))});
  h += '</ul>';
  return h;
}

function summaryText(m) {
  const r = m.result; const s = r.summary || {};
  const lines = [];
  lines.push(tx('k0826'));
  lines.push(tx('k0827',{p0:(sideName(r.winnerSide))}));
  lines.push(tx('k0828',{p0:(Object.keys(r.sideScores || {}).map((sd) => sideName(sd) + ' ' + r.sideScores[sd]).join(' · ')),p1:(m.target)}));
  if (r.pollonaSides.length) lines.push(tx('k0829',{p0:(r.pollonaSides.map(sideName).join(', '))}));
  if (r.zapatoSides.length) lines.push(tx('k0830',{p0:(r.zapatoSides.map(sideName).join(', '))}));
  if (r.culillo) lines.push(tx('k0831',{p0:(culilloStory(m))}));
  lines.push(tx('k0832'));
  m.handHistory.forEach((x) => {
    lines.push(tx('k0833',{p0:(x.hand),p1:((x.winSide === null ? 'empate' : sideName(x.winSide) + ' +' + x.points)),p2:((x.capicua ? tx('k1133') : x.tranque ? tx('k1134') : x.kind === 'blocked' ? tx('k1135') : x.dataDoble ? tx('k1136') : '')),p3:((x.passes || 0))}));
  });
  lines.push('Datos: ' + (s.handsPlayed ?? m.handHistory.length) + tx('k0834',{p0:((s.capicuas ?? 0)),p1:((s.totalPasses ?? 0)),p2:((s.bestHand ? tx('k1137',{p0:(s.bestHand.hand),p1:(s.bestHand.points)}) : ''))}));
  return lines.join('\n');
}

function copySummary(m, btn) {
  uiSound('copy');
  const text = summaryText(m);
  const done = () => { btn.textContent = tx('k0250'); setTimeout(() => { btn.textContent = tx('k0768'); }, 2000); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
  else fallbackCopy(text, done);
}
function fallbackCopy(text, done) {
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } catch (e) { /* sin portapapeles */ }
  ta.remove(); done();
}

function exitToHome() { uiLastJoinedCode = null;
  // Salir a la sala general por tu cuenta apaga la búsqueda de
  // Nueva partida (Nueva partida la vuelve a encender al salir).
  cancelarNuevaPartidaBusqueda();
  // Salida a propósito: no volver solo a esta sala al reconectar.
  wantRejoin = false; localStorage.removeItem('dominoRoom');
  tapeteSalaCodigo = null; tapetePersonalSala = null; roomTapete = null;
  try { sessionStorage.removeItem('dominoTapetePersonalSala'); } catch (e) { /* idem */ }
  paintTapete();
  send({ type: 'leave' });
  state = null;
  $('celebration').classList.add('hidden');
  $('table').classList.add('hidden');
  $('lobby').classList.add('hidden');
  $('chatBox').classList.add('hidden');
  $('home').classList.remove('hidden');
  sendHello(); // ranking al día en la sala general
  updateMusic(); // en la sala general vuelve la música de sala
}

// Botón «🏠 Sala general» (Renier, 2026-12-22): regresar a la sala
// general para volver a jugar otra mesa sin salir de la app. Si la
// partida sigue en curso y estás sentado, salir cuenta como abandono:
// tu asiento se guarda 20 s por si vuelves con el código de la sala y,
// si no vuelves, la victoria es de quien sigue sentado. Por eso se
// pregunta antes; si el partido ya terminó, se vuelve sin preguntar.
function goSalaGeneral() {
  const mine = me();
  // Antes de empezar: si cancela quien creó la sala, los demás reciben
  // aviso y vuelven a la sala general; si sale otro, libera su asiento.
  if (state && state.phase === 'lobby' && mine && mine.isHost) {
    if (!confirm(tx('k0835'))) return;
    send({ type: 'cancelRoom' });
    exitToHome();
    return;
  }
  const enPartida = state && ['picking', 'playing', 'salida', 'handEnd', 'saleTu'].includes(state.phase)
    && mine && mine.seat !== null && mine.seat !== undefined && !mine.abandoned
    && !(state.match && state.match.tasajo && state.match.tasajo.yourPlace);
  if (enPartida && !confirm(tx('k0836'))) return;
  exitToHome();
}
// «Nueva partida» de la ventana final (Renier, 2026-12-31):
// terminas, tocas Nueva partida y tu reto le sale aleatorio a
// otro jugador que esté libre; si no acepta, sigue saliendo a
// otros libres hasta que alguien acepte. Misma configuración de
// la partida que acabas de jugar. Sin nadie libre, la búsqueda
// espera en la sala general y el reto sale solo al entrar alguien.
function nuevaPartidaOtroJugador() {
  clearTimeout(celebrateTimer);
  const prev = (state && state.settings) || {};
  const settings = {
    mode: prev.mode || '1v1', target: prev.target || 150,
    pace: prev.pace || 'clasica', serie: prev.serie || 'libre',
    players: prev.players || 2,
  };
  exitToHome(); // manda leave + hello: presencia fresca del servidor
  nuevaPartidaBusqueda = { state: 'buscando', toName: '' };
  renderNuevaPartidaBusqueda();
  const n = myName();
  send({ type: 'randomChallenge', settings, ...identityPayload(), name: n });
  const box = $('nuevaPartidaBusqueda') || $('presenceBox');
  if (box) {
    box.classList.remove('presenceDestacado'); void box.offsetWidth;
    box.classList.add('presenceDestacado');
    setTimeout(() => box.classList.remove('presenceDestacado'), 2600);
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
if ($('nuevaPartidaBusquedaCancel')) $('nuevaPartidaBusquedaCancel').onclick = cancelarNuevaPartidaBusqueda;
$('salaGeneralBtn').onclick = goSalaGeneral;
$('salaGeneralLobbyBtn').onclick = goSalaGeneral;
$('abandonBtn').onclick = () => {
  const mode = state && state.settings ? state.settings.mode : '';
  const consecuencia = mode === 'parejas' ? tx('k0837')
    : mode === '1v1' ? tx('k0838')
    : tx('k0839');
  if (!confirm(tx('k0840',{p0:(consecuencia)}))) return;
  send({ type: 'abandon' });
};
$('cancelBtn').onclick = () => {
  if (!confirm(tx('k0841'))) return;
  send({ type: 'cancelRequest' });
};

// Organizar la mano con el dedo: arrastrar una ficha la mueve (las demás se
// apartan abriendo el hueco) y al soltar el orden queda fijo; un toque corto
// sigue jugando la ficha (o girándola en modo «Girar fichas»). Umbral de
// 10 px en horizontal para no jugar por accidente. En modo «mesa girada»
// (body.girado) el eje de la mano en pantalla es el vertical.
// Sonido 3 de Renier (2026-12-26): arrastrar fichas para
// seleccionarlas. Arrastre cortito y discreto, solo en su aparato al
// organizar su mano o al seleccionar una ficha que queda esperando
// elección de cabeza (si el toque juega al momento manda ficha.mp3,
// sin duplicar). Respeta el silencio 🎵; si no carga, silencio.
let lastArrastrarAt = 0;
function playArrastrar() {
  const now = Date.now();
  if (now - lastArrastrarAt < 350) return;
  lastArrastrarAt = now;
  playCelebrationAudio('assets/arrastrar.mp3', 0.45, 0, null);
}
let handDrag = null;
function attachHandDrag(d, id, t) {
  d.addEventListener('pointerdown', (e) => {
    const from = handOrder.indexOf(id);
    handDrag = { id, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, active: false, from, to: from, centers: null, step: 48 };
    try { d.setPointerCapture(e.pointerId); } catch (err) { /* sin captura */ }
  });
  d.addEventListener('pointermove', (e) => {
    const dr = handDrag;
    if (!dr || e.pointerId !== dr.pointerId || dr.id !== id) return;
    const girado = document.body.classList.contains('girado');
    const dx = girado ? (e.clientY - dr.startY) : (e.clientX - dr.startX);
    const dy = girado ? -(e.clientX - dr.startX) : (e.clientY - dr.startY);
    if (!dr.active) {
      const umbral = rotateMode ? 28 : 10;
      if (Math.abs(dx) < umbral || Math.abs(dx) < Math.abs(dy)) return;
      dr.active = true;
      playArrastrar();
      d.classList.add('dragging');
      const tiles = [...$('myHand').children];
      dr.centers = tiles.map((el) => { const r = el.getBoundingClientRect(); return girado ? r.top + r.height / 2 : r.left + r.width / 2; });
      dr.step = tiles.length > 1 ? Math.abs(dr.centers[1] - dr.centers[0]) : 48;
    }
    e.preventDefault();
    d.style.transform = 'translateX(' + dx + 'px)';
    const pos = girado ? e.clientY : e.clientX;
    let to = 0;
    dr.centers.forEach((c, i) => { if (i !== dr.from && pos > c) to++; });
    dr.to = to;
    [...$('myHand').children].forEach((el, i) => {
      if (i === dr.from) return;
      let shift = 0;
      if (dr.from < to && i > dr.from && i <= to) shift = -dr.step;
      if (dr.from > to && i < dr.from && i >= to) shift = dr.step;
      el.style.transform = shift ? 'translateX(' + shift + 'px)' : '';
    });
  });
  const finish = (e, cancelled) => {
    const dr = handDrag;
    if (!dr || e.pointerId !== dr.pointerId) return;
    handDrag = null;
    [...$('myHand').children].forEach((el) => { el.style.transform = ''; el.classList.remove('dragging'); });
    if (dr.active && !cancelled) {
      if (dr.to !== dr.from) handOrder.splice(dr.to, 0, handOrder.splice(dr.from, 1)[0]);
      renderHand();
    } else if (!cancelled) {
      onTileClick(id, t);
    }
  };
  d.addEventListener('pointerup', (e) => finish(e, false));
  d.addEventListener('pointercancel', (e) => finish(e, true));
}

function hideSideButtons() {
  $('endL').classList.add('hidden'); $('endR').classList.add('hidden');
  $('endN').classList.add('hidden'); $('endS').classList.add('hidden');
  const ac = $('armChoice'); if (ac) { ac.classList.add('hidden'); ac.innerHTML = ''; }
}
function showSideButtons() {
  hideSideButtons();
  if (!pendingSide) return;
  // La Longana: botones grandes con el nombre del dueño del brazo,
  // pa' tocar con el dedo sin adivinar qué cabeza es cuál.
  if (pendingSide.choices && pendingSide.choices.length) {
    const ac = $('armChoice'); if (!ac) return;
    ac.innerHTML = '';
    pendingSide.choices.forEach((ch) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'armChoiceBtn';
      b.textContent = ch.label;
      b.onclick = () => playSelected(ch.end);
      ac.appendChild(b);
    });
    ac.classList.remove('hidden');
    return;
  }
  const map = { L: 'endL', W: 'endL', R: 'endR', E: 'endR', N: 'endN', S: 'endS' };
  pendingSide.ends.forEach((e) => { const el = $(map[e]); if (el) el.classList.remove('hidden'); });
}
function renderHand() {
  const m = state.match; const mine = me();
  const wrap = $('myHand'); wrap.innerHTML = '';
  if (pendingSide) showSideButtons(); else hideSideButtons();
  if (!m || !m.yourHand) return;
  if (sortAlways) sortHandOrder();
  // Orden propio (arrastrar para organizar); se respeta entre renders.
  const ids = m.yourHand.map((t) => t[0] + '-' + t[1]);
  handOrder = handOrder.filter((id) => ids.includes(id));
  ids.forEach((id) => { if (!handOrder.includes(id)) handOrder.push(id); });
  handOrder.forEach((id) => {
    const t = m.yourHand.find((x) => x[0] + '-' + x[1] === id);
    const d = document.createElement('div');
    d.className = 'tile' + (selectedTile === id ? ' selected' : '');
    d.dataset.id = id;
    const a = flipped[id] ? t[1] : t[0], b = flipped[id] ? t[0] : t[1];
    d.setAttribute('aria-label', tx('k0285',{p0:(a),p1:(b)}));
    d.innerHTML = tileFacesHTML(a, b) + (rotateMode ? '<span class="flipBadge">↻</span>' : '');
    attachHandDrag(d, id, t);
    wrap.appendChild(d);
  });
}

function onTileClick(id, t) {
  if (rotateMode) { flipped[id] = !flipped[id]; renderHand(); return; }
  const m = state.match; const mine = me();
  if (!mine || m.turn !== mine.seat || state.phase !== 'playing') return;
  selectedTile = id;
  renderHand();
  if (state.settings.mode === 'longana') {
    const board = m.longana && m.longana.board;
    if (!board) { playSelected('C'); return; }
    const fits = [];
    for (const arm of board.arms) {
      if (arm.owner !== mine.seat && !arm.abierto) continue;
      for (const head of longanaHeads(board, arm)) {
        if (t[0] === head || t[1] === head) {
          const outer = t[0] === head ? t[1] : t[0];
          fits.push({
            end: 'A' + arm.owner + ':' + head,
            label: (arm.owner === mine.seat ? tx('k0842') : tx('k0843',{p0:(seatName(arm.owner))})) + tx('k0844',{p0:(outer)}),
          });
        }
      }
    }
    if (fits.length === 1) playSelected(fits[0].end);
    else if (fits.length > 1) {
      pendingSide = { tileId: id, ends: fits.map((f) => f.end), choices: fits };
      playArrastrar();
      showSideButtons();
      $('turnInfo').textContent = tx('k0479');
    } else { $('turnInfo').textContent = tx('k0845'); playArrastrar(); selectedTile = null; pendingSide = null; renderHand(); }
    return;
  }
  if (state.settings.mode === 'quincena') {
    const board = m.quincena && m.quincena.board;
    if (!board) { playSelected('E'); return; }
    const fits = board.arms.filter((a) => t[0] === a.open || t[1] === a.open).map((a) => a.dir);
    if (fits.length === 1) playSelected(fits[0]);
    else if (fits.length > 1) {
      // Casa por varias cabezas: elige en la mesa por dónde va.
      pendingSide = { tileId: id, ends: fits };
      playArrastrar();
      showSideButtons();
      $('turnInfo').textContent = tx('k0480');
    } else { $('turnInfo').textContent = tx('k0846'); playArrastrar(); selectedTile = null; pendingSide = null; renderHand(); }
    return;
  }
  if (!m.ends) { playSelected('L'); return; }
  const fitsL = t[0] === m.ends[0] || t[1] === m.ends[0];
  const fitsR = t[0] === m.ends[1] || t[1] === m.ends[1];
  if (fitsL && fitsR) {
    // La elección de lado se indica en las fichas de la mesa, con
    // botones grandes «aquí» a cada cabeza, siempre visibles.
    pendingSide = { tileId: id, ends: ['L', 'R'] };
    playArrastrar();
    showSideButtons();
    $('turnInfo').textContent = tx('k0481');
  } else if (fitsL) playSelected('L');
  else if (fitsR) playSelected('R');
  else { $('turnInfo').textContent = tx('k0846'); playArrastrar(); selectedTile = null; pendingSide = null; renderHand(); }
}
function playSelected(end) {
  if (!selectedTile) return;
  send({ type: 'play', tileId: selectedTile, end });
  selectedTile = null;
  pendingSide = null;
  hideSideButtons();
}

// ---------- Sonidos (WebAudio) ----------
function ac() { if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); return audioCtx; }
// Bus maestro con compresor: sube la presencia de los golpes (toc toc bien
// audible en el altavoz del móvil) sin que distorsionen al sumar capas.
function masterBus() {
  const ctx = ac();
  if (!ctx._master) {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 8;
    comp.attack.value = 0.002; comp.release.value = 0.12;
    const g = ctx.createGain(); g.gain.value = 1.5;
    comp.connect(g).connect(ctx.destination);
    ctx._master = comp;
  }
  return ctx._master;
}
// Silencio de la partida (tester, 2026-12-31): el botón 🔊 Sonido
// de la barra de la mesa calla TODO el sonido (ficha, toc toc, dar
// agua, celebraciones, interfaz y música de sala), no solo la
// música. Misma preferencia guardada que el botón de la sala: si
// silencia en la partida, al volver a la sala sigue en silencio
// hasta que lo encienda. La vibración y los efectos visuales
// (onda del tranque) quedan como están.
function sonidoSilenciado() { return typeof MUSIC !== 'undefined' && !MUSIC.enabled; }
const sonidosEnCurso = new Set();
function registrarSonido(a) {
  sonidosEnCurso.add(a);
  try { a.addEventListener('ended', () => sonidosEnCurso.delete(a)); } catch (e) {}
  return a;
}
function pararSonidosEnCurso() {
  sonidosEnCurso.forEach((a) => { try { a.pause(); } catch (e) {} });
  sonidosEnCurso.clear();
  try { const k = $('kikiriki'); if (k) k.pause(); } catch (e) {}
}
// Desbloquea el audio con el primer toque: así se oyen también los pases
// del rival y arranca la música de sala (los navegadores no dejan sonar
// nada antes de un gesto del jugador).
window.addEventListener('pointerdown', () => {
  try { const c = ac(); if (c.state === 'suspended') c.resume().then(updateMusic); else updateMusic(); } catch (e) {}
}, { once: false });
function toneOn(ctx, dest, freq, t0, dur, type = 'sine', vol = 0.15) {
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g).connect(dest); o.start(t0); o.stop(t0 + dur);
}
function tone(freq, t0, dur, type = 'sine', vol = 0.15) { toneOn(ac(), masterBus(), freq, t0, dur, type, vol); }
function noiseOn(ctx, dest, t0, dur, freq, vol) {
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate); const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.1;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(dest); src.start(t0);
}
function noiseHit(t0, dur, freq, vol) { noiseOn(ac(), masterBus(), t0, dur, freq, vol); }
// Golpe de nudillo sobre madera: resonancia grave que cae de tono, como el
// «toc» seco de la mesa de verdad.
function woodKnock(t0, vol = 1) {
  const ctx = ac();
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(240, t0);
  o.frequency.exponentialRampToValueAtTime(128, t0 + 0.07);
  g.gain.setValueAtTime(0.55 * vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
  o.connect(g).connect(masterBus()); o.start(t0); o.stop(t0 + 0.12);
  noiseHit(t0, 0.055, 950, 0.95 * vol); // ataque seco del nudillo
  tone(520, t0, 0.035, 'triangle', 0.16 * vol); // brillo breve de la madera
  noiseHit(t0, 0.025, 2700, 0.22 * vol); // clic agudo
}
// Dar agua: el sonido original de las fichas de Renier, grabado por él
// lavándolas en su mesa (2026-12-20). Si el archivo no carga, cae al
// sonido sintetizado de reserva.
let darAguaAudio = null;
let tocTocAudio = null;
function darAguaSound() {
  if (sonidoSilenciado()) return;
  try {
    if (!darAguaAudio) { darAguaAudio = registrarSonido(new Audio('assets/dar-agua.mp3')); darAguaAudio.preload = 'auto'; }
    darAguaAudio.currentTime = 0;
    darAguaAudio.volume = 0.9;
    const p = darAguaAudio.play();
    if (p && p.catch) p.catch(() => darAguaSynth());
  } catch (e) { darAguaSynth(); }
}
function darAguaSynth() {
  try {
    const ctx = ac(); if (ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.02;
    noiseHit(t, 1.1, 520, 0.045); // roce de las fichas sobre el tapete
    noiseHit(t + 0.35, 0.7, 640, 0.03);
    let dt = 0.02;
    for (let i = 0; i < 16; i++) {
      const vol = 0.10 + Math.random() * 0.10;
      noiseHit(t + dt, 0.035, 2200 + Math.random() * 1200, vol); // clac de resina
      tone(1050 + Math.random() * 550, t + dt, 0.03, 'triangle', vol * 0.45); // cuerpo de la ficha
      dt += 0.035 + Math.random() * 0.05 + i * 0.006; // se espacian al asentarse
    }
  } catch (e) { /* sin audio: la animación sigue */ }
}
// Golpe de tranque en la mesa (Renier, 2026-12-27): «Cuando se
// tire la ficha de tranque que los vasitos, la botella se muevan
// y las fichas den un pequeño salto». Animación corta, una sola
// vez, con el mismo disparo que el sonido tranque.mp3 (el servidor
// lo difunde a toda la mesa): temblor de vasitos y botella y
// oscilación de las fichas desde la última del tranque, que
// termina en su sitio sin
// desordenarse. La clase vive en #board, así sobrevive al
// redibujo de la cadena que llega justo después. Con reducir
// movimiento no hay salto ni temblor.
let tranqueGolpeTimer = null;
// Última ficha puesta en la mesa: la que no estaba en el redibujo
// anterior. De ella nace la oscilación del tranque (Renier,
// 2026-12-27: «que las fichas se muevan de la oscilacion de la
// ultima ficha del tranque en la mesa»).
let ultimaFichaKey = null;
let clavesCadenaPrevias = new Set();
function registrarUltimaFicha(claves) {
  if (!claves.length) { clavesCadenaPrevias = new Set(); ultimaFichaKey = null; fichasDescolocadas.clear(); return; }
  const nuevas = claves.filter((k) => !clavesCadenaPrevias.has(k));
  // Siguiente data (salida sola o cadena sin solape con la
  // anterior): las fichas vuelven a su sitio.
  if (claves.length === 1 || (clavesCadenaPrevias.size && nuevas.length === claves.length)) fichasDescolocadas.clear();
  if (nuevas.length && nuevas.length < claves.length) ultimaFichaKey = nuevas[nuevas.length - 1];
  else if (claves.length === 1) ultimaFichaKey = claves[0];
  clavesCadenaPrevias = new Set(claves);
}
// El sonido de tranque llega antes que el estado con la ficha ya
// puesta: la onda queda pendiente un instante y se aplica sobre
// las fichas recién redibujadas, con la última ficha como origen.
let ondaTranqueHasta = 0;
function aplicarOndaPendiente() {
  if (Date.now() > ondaTranqueHasta) return;
  const chain = $('chain'); if (!chain) return;
  const fichas = [...chain.querySelectorAll('.tile')];
  if (!fichas.length) return;
  const origen = fichas.find((t) => t.dataset.key === ultimaFichaKey) || fichas[fichas.length - 1];
  const ox = origen.offsetLeft + origen.offsetWidth / 2;
  const oy = origen.offsetTop + origen.offsetHeight / 2;
  for (const t of fichas) {
    const dx = t.offsetLeft + t.offsetWidth / 2 - ox;
    const dy = t.offsetTop + t.offsetHeight / 2 - oy;
    const dist = Math.hypot(dx, dy);
    // Más fuerte en el origen y bajando con la distancia; el
    // retardo hace viajar la onda por la cadena.
    const amp = Math.max(1.2, 8 * Math.exp(-dist / 260));
    // Descolocación que queda tras la onda: aleatoria por ficha
    // (semilla por ficha y golpe, estable entre redibujos del
    // mismo tranque), mayor cerca del origen y mínima lejos, sin
    // tapar números ni romper la lectura de la cadena.
    let semilla = descolocacionSello;
    for (const ch of String(t.dataset.key)) semilla = (semilla * 31 + ch.charCodeAt(0)) >>> 0;
    const azar = () => { semilla = (semilla * 1664525 + 1013904223) >>> 0; return semilla / 4294967296; };
    const cerca = Math.exp(-dist / 260);
    const conSigno = (max) => ((azar() < 0.5 ? -1 : 1) * max * (0.4 + 0.6 * azar())).toFixed(2);
    const desc = { dx: conSigno(0.6 + 2.2 * cerca), dy: conSigno(0.4 + 1.4 * cerca), giro: conSigno(0.5 + 2 * cerca) };
    fichasDescolocadas.set(t.dataset.key, desc);
    t.style.setProperty('--descX', desc.dx + 'px');
    t.style.setProperty('--descY', desc.dy + 'px');
    t.style.setProperty('--descGiro', desc.giro + 'deg');
    aplicarDescolocacion(t);
    t.style.setProperty('--ondaAmp', amp.toFixed(1) + 'px');
    t.style.setProperty('--ondaGiro', (amp * 0.45).toFixed(2) + 'deg');
    t.style.setProperty('--ondaDelay', Math.min(420, Math.round(dist * 0.55)) + 'ms');
    t.classList.remove('ondaTranque');
    void t.offsetWidth;
    t.classList.add('ondaTranque');
  }
}
function efectoTranqueMesa() {
  try {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const board = $('board'); if (!board) return;
    board.classList.remove('tranqueGolpe');
    void board.offsetWidth; // reinicia la animación si se repite
    board.classList.add('tranqueGolpe');
    descolocacionSello = (Date.now() % 100000) + 1;
    ondaTranqueHasta = Date.now() + 900;
    aplicarOndaPendiente();
    clearTimeout(tranqueGolpeTimer);
    tranqueGolpeTimer = setTimeout(() => { board.classList.remove('tranqueGolpe'); ondaTranqueHasta = 0; }, 1900);
    vibrar(50);
  } catch (e) { /* sin efecto: el juego sigue */ }
}
function playSound(kind) {
  if (sonidoSilenciado()) {
    // Silencio manda en el sonido; la mesa se sigue viendo y
    // sintiendo: onda del tranque y vibración del toc toc quedan.
    if (kind === 'fichaTranque' || kind === 'cierre' || kind === 'tranque') efectoTranqueMesa();
    if (kind === 'toctoc') { vibrar(45); setTimeout(() => vibrar(45), 270); }
    return;
  }
  try {
    const ctx = ac(); const t = ctx.currentTime + 0.02;
    if (kind === 'toc') { noiseHit(t, 0.07, 900, 0.8); tone(185, t, 0.09, 'sine', 0.4); noiseHit(t, 0.03, 2600, 0.25); }
    // Golpes reales de Renier (2026-12-26): ficha jugada normal y
    // ficha que tranca/cierra, esta última más fuerte y en vez de la
    // normal, sin duplicar. Respeta el silencio 🎵 (playCelebrationAudio
    // no suena silenciado ni oculto); si el archivo no carga, reserva
    // sintetizada. El toc toc del pase y dar agua quedan como están.
    if (kind === 'ficha') playCelebrationAudio('assets/ficha.mp3', 0.4, 0, 'toc');
    if (kind === 'fichaTranque' || kind === 'cierre' || kind === 'tranque') { efectoTranqueMesa(); playCelebrationAudio('assets/tranque.mp3', 1, 0, 'tranqueSynth'); }
    if (kind === 'toctoc') {
      // «Toc toc» original de Renier: sus dos toques en su mesa, grabados
      // por él (2026-12-20). Si el archivo no carga, cae a los golpes
      // sintetizados de reserva.
      vibrar(45); setTimeout(() => vibrar(45), 270); // el toc toc también se siente en la mano
      try {
        if (!tocTocAudio) { tocTocAudio = registrarSonido(new Audio('assets/toc-toc.mp3')); tocTocAudio.preload = 'auto'; }
        tocTocAudio.currentTime = 0;
        tocTocAudio.volume = 1;
        const p = tocTocAudio.play();
        if (p && p.catch) p.catch(() => { woodKnock(t, 1); woodKnock(t + 0.19, 1.05); });
      } catch (e) { woodKnock(t, 1); woodKnock(t + 0.19, 1.05); }
    }
    if (kind === 'trompetilla') {
      // Trompetilla de burla para el agachao: tres notas descendentes
      // con vibrato, como la trompetilla de la mesa.
      [740, 622, 494].forEach((f, i) => {
        tone(f, t + i * 0.16, 0.22, 'sawtooth', 0.07);
        tone(f * 1.01, t + i * 0.16 + 0.05, 0.12, 'sawtooth', 0.05);
      });
      vibrar(60);
    }
    if (kind === 'capicua') { [523, 659, 784, 1046].forEach((f, i) => tone(f, t + i * 0.1, 0.25, 'triangle', 0.2)); }
    if (kind === 'taconeo') {
      // Zapato de Renier: «tantarstantan tan tan» — cuatro golpes rápidos,
      // pausa, tan TAN final con redoble de cierre. Ritmo acelerado ×0,78
      // según su oído en la prueba de un toque (2026-12-20), y más alto.
      const golpe = (dt, f, vol, dur) => { tone(f, t + dt, dur || 0.16, 'sine', vol); noiseHit(t + dt, 0.07, 750, vol * 0.85); };
      [0, .125, .25, .375].forEach((dt) => golpe(dt, 120, 0.85));
      golpe(.66, 110, 0.9);
      golpe(.9, 85, 1.15, 0.32);
      vibrar(70); setTimeout(() => vibrar(90), 900);
      for (let i = 0; i < 6; i++) golpe(1.17 + i * 0.07, 140, 0.38, 0.08); // redoble de cierre
    }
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



// Audios de celebración que mandó Renier (2026-12-26): «Para zapato»
// recortado a 7,5 s del principio (el original dura 70 s) con fundido
// de salida, «Pollona» de 2,4 s, «Culillo» recortado a 7,9 s (el
// original dura 10 s) y «Sonido derrota» de 4,8 s sin el silencio del
// principio, con fundido de salida. Ligeros en assets/, volumen parejo
// con las demás celebraciones. Respetan el silencio 🎵: si el jugador
// silenció, no suenan. Candidatos a su oído.
const celebrationAudioLog = [];
function playCelebrationAudio(src, volume, delayMs, fallbackKind) {
  const entry = { src, played: false, at: Date.now() };
  celebrationAudioLog.push(entry);
  if (celebrationAudioLog.length > 40) celebrationAudioLog.shift();
  const fallback = () => {
    if (!fallbackKind) return;
    // El trombón del perdedor vive en los sonidos de interfaz.
    if (fallbackKind === 'wahwah') uiSound('wahwah');
    else if (fallbackKind === 'tranqueSynth') {
      try { const ctx = ac(); const t = ctx.currentTime + 0.02; tone(392, t, 0.2, 'triangle', 0.2); tone(330, t + 0.15, 0.3, 'triangle', 0.2); } catch (e) {}
    }
    else playSound(fallbackKind);
  };
  const start = () => {
    try {
      if (typeof MUSIC !== 'undefined' && !MUSIC.enabled) return; // silencio manda
      if (document.hidden) return;
      const a = registrarSonido(new Audio(src));
      a.volume = volume;
      const pr = a.play();
      entry.played = true;
      if (pr && pr.catch) pr.catch(() => { entry.played = false; fallback(); });
    } catch (e) { fallback(); }
  };
  if (delayMs) setTimeout(start, delayMs); else start();
  return entry;
}
window.__dominoCelebrationAudio = { log: celebrationAudioLog, play: playCelebrationAudio };

// ---------- Sonidos de interfaz (Renier, 2026-12-26) ----------
// Propuesta de sonidos cortos y discretos para compartir, copiar,
// botones, sala, chat y conexión. Todo sintetizado con WebAudio en
// el cliente: sin archivos externos ni enlaces de terceros. Volumen
// bajo para no tapar toc toc, dar agua, kikirikí ni celebraciones,
// y sin duplicar los sonidos de juego de playSound().
// Respeta el botón 🎵 Música: si el jugador silenció, estos tampoco
// suenan (salvo el clic de encender/apagar, que suena en el estado
// con sonido). Nada suena antes de la primera interacción.
let uiSoundUnlocked = false;
const uiSoundLog = [];
window.addEventListener('pointerdown', () => { uiSoundUnlocked = true; }, true);
window.addEventListener('keydown', () => { uiSoundUnlocked = true; }, true);
function noteConnectionDown() {
  if (uiConnectionDown) return; // una sola vez por caída
  uiConnectionDown = true;
  if (uiHadConnected) uiSound('error');
}
function uiTone(ctx, freq, dt, dur, type, vol, freqEnd) {
  const t0 = ctx.currentTime + 0.01 + dt;
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t0);
  if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}
function uiClick(ctx, dt, freq, vol) {
  noiseOn(ctx, ctx.destination, ctx.currentTime + 0.01 + dt, 0.03, freq || 2400, vol || 0.05);
  uiTone(ctx, freq ? freq / 2 : 950, dt, 0.04, 'triangle', 0.035);
}
function uiTrombone(ctx, freq, dt, dur) {
  const t0 = ctx.currentTime + 0.01 + dt;
  const o = ctx.createOscillator(); const f = ctx.createBiquadFilter(); const g = ctx.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(freq, t0);
  o.frequency.exponentialRampToValueAtTime(freq * 0.92, t0 + dur);
  f.type = 'lowpass'; f.Q.value = 2.5;
  f.frequency.setValueAtTime(500, t0);
  f.frequency.exponentialRampToValueAtTime(1300, t0 + dur * 0.45);
  f.frequency.exponentialRampToValueAtTime(450, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.075, t0 + 0.06);
  g.gain.setValueAtTime(0.075, t0 + dur - 0.08);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(f).connect(g).connect(ctx.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}
function uiSoundSchedule(kind) {
  const ctx = ac();
  if (kind === 'share') { uiTone(ctx, 660, 0, 0.12, 'sine', 0.055); uiTone(ctx, 880, 0.09, 0.16, 'sine', 0.055); }
  else if (kind === 'copy') { uiClick(ctx, 0, 2600, 0.06); uiClick(ctx, 0.09, 2600, 0.06); }
  else if (kind === 'whatsapp') { uiTone(ctx, 740, 0, 0.12, 'sine', 0.045); uiTone(ctx, 988, 0.1, 0.18, 'sine', 0.045); }
  else if (kind === 'button') { uiClick(ctx, 0, 2100, 0.045); }
  else if (kind === 'openRoom') { [523, 659, 784].forEach((f, i) => uiTone(ctx, f, i * 0.08, 0.18, 'triangle', 0.05)); }
  else if (kind === 'playerIn') { uiTone(ctx, 1318, 0, 0.28, 'sine', 0.05); uiTone(ctx, 1975, 0, 0.2, 'sine', 0.025); }
  else if (kind === 'playerOut') { uiTone(ctx, 659, 0, 0.14, 'sine', 0.045); uiTone(ctx, 440, 0.11, 0.2, 'sine', 0.045); }
  else if (kind === 'msgIn') { // Pop más alto (Renier, 2026-12-27), sin tapar toc toc ni ficha.
    uiTone(ctx, 880, 0, 0.12, 'sine', 0.13, 520);
    uiTone(ctx, 1320, 0.07, 0.14, 'sine', 0.09, 880);
  }
  else if (kind === 'msgOut') { uiClick(ctx, 0, 1800, 0.035); }
  else if (kind === 'error') { uiTone(ctx, 165, 0, 0.26, 'sine', 0.07, 130); }
  else if (kind === 'reconnected') { uiTone(ctx, 587, 0, 0.13, 'sine', 0.055); uiTone(ctx, 880, 0.1, 0.19, 'sine', 0.055); }
  else if (kind === 'soundOn') { uiTone(ctx, 880, 0, 0.1, 'triangle', 0.05); uiTone(ctx, 1174, 0.08, 0.14, 'triangle', 0.05); }
  else if (kind === 'wahwah') {
    // Trombón cómico «Wah Wah Wah» descendente + fichas cayendo,
    // solo pantalla del perdedor de tantos (Renier, 2026-12-26).
    uiTrombone(ctx, 392, 0, 0.42);
    uiTrombone(ctx, 370, 0.48, 0.42);
    uiTrombone(ctx, 349, 0.96, 0.95);
    [1.55, 1.72, 1.86, 2.02, 2.2].forEach((dt, i) => {
      noiseOn(ctx, ctx.destination, ctx.currentTime + 0.01 + dt, 0.04, 2200 - i * 250, 0.07);
      uiTone(ctx, 900 - i * 110, dt, 0.05, 'triangle', 0.04);
    });
  }
  else if (kind === 'pullaCoins') {
    // Tintineo de monedas bajito: golpecitos metálicos agudos.
    [2093, 2637, 3136, 2637, 3520].forEach((f, i) => { uiTone(ctx, f, i * 0.09, 0.22, 'sine', 0.045); uiTone(ctx, f * 1.5, i * 0.09, 0.12, 'sine', 0.018); });
  }
  else if (kind === 'pullaLevel') {
    // Nuevo rango: arpegio dorado ascendente con brillo final.
    [784, 988, 1175, 1568].forEach((f, i) => uiTone(ctx, f, i * 0.13, 0.34, 'triangle', 0.06));
    [2093, 2637, 3136].forEach((f, i) => uiTone(ctx, f, 0.55 + i * 0.1, 0.3, 'sine', 0.04));
  }
  else if (kind === 'soundOff') { uiTone(ctx, 587, 0, 0.11, 'triangle', 0.05); uiTone(ctx, 392, 0.09, 0.16, 'triangle', 0.05); }
  else return false;
  return true;
}
function uiSound(kind) {
  const entry = { kind, played: false, at: Date.now() };
  uiSoundLog.push(entry);
  if (uiSoundLog.length > 80) uiSoundLog.shift();
  try {
    if (!uiSoundUnlocked) return false; // autoplay: nada antes del primer gesto
    if (typeof MUSIC !== 'undefined' && !MUSIC.enabled) return false; // silencio manda
    if (document.hidden) return false;
    const ctx = ac();
    if (ctx.state === 'suspended') {
      ctx.resume().then(() => { entry.played = uiSoundSchedule(kind); }).catch(() => {});
      return true;
    }
    entry.played = uiSoundSchedule(kind);
    return entry.played;
  } catch (e) { return false; }
}
// Botones principales: clic corto solo en interfaz (crear/entrar,
// comenzar, accesos, tapetes, Pulla, chat minimizar, salir, sentarse
// y botones grandes del resumen). Nunca en fichas ni en cada toque:
// los que ya tienen sonido propio quedan fuera para no duplicar.
document.addEventListener('click', (ev) => {
  const el = ev.target && ev.target.closest
    ? ev.target.closest('#createBtn, #joinBtn, #startBtn, .quickBtn, .tapeteBtn, #pullaChip, #pullaClose, #pullaClaimBtn, #recoverBtn, #normasAccept, #normasCancel, #chatToggle, #salaGeneralBtn, #salaGeneralLobbyBtn, .seatBtn, .rackBtn, #avatarBtn, #giradoBtn, .rematchBtn, .nuevaPartidaBtn, .resultExitBtn, #seguirJugandoBtn, #quedarmeBtn, #celeSalaBtn')
    : null;
  if (el && !el.disabled) uiSound('button');
});
// Espía para las comprobaciones: qué sonido pidió cada disparador.
window.__dominoUiSounds = {
  play: uiSound,
  log: uiSoundLog,
  state: () => ({ unlocked: uiSoundUnlocked, muted: typeof MUSIC !== 'undefined' ? !MUSIC.enabled : null, hadConnected: uiHadConnected, connectionDown: uiConnectionDown }),
};

// ---------- Música de sala: salsa aprobada por Renier ----------
// Principio de salsa libre de derechos que Renier trajo y aprobó de
// oído (2026-12-22, «la musica esta perfecta»): assets/musica-sala.mp3,
// bucle de ~40 s con enlace suave, bajito de fondo mientras se
// configura la mesa (pantalla inicial y sala general). En la
// partida no suena: Renier, 2026-12-30, «definitivamente quitar la
// musica de la partida, y a la de la sala general bajarle un poco
// el volumen». Si el archivo no carga,
// cae a la timba sintetizada de
// abajo (bucle original de 2 compases a 122 bpm con WebAudio).
const MUSIC_BPM = 122;
const MUSIC_STEP_DUR = 60 / MUSIC_BPM / 2; // una corchea
const MUSIC_STEPS = 16; // 2 compases de 8 corcheas
const MUSIC_CHORDS = [
  { root: 110.00, fifth: 164.81, tones: [220.00, 261.63, 329.63] }, // Am
  { root: 98.00, fifth: 146.83, tones: [196.00, 246.94, 293.66] },  // G
];
const MUSIC_CLAVE = [0, 3, 6, 10, 12]; // clave de son 3-2
const MUSIC_CASCARA = [0, 2, 3, 5, 6, 8, 10, 11, 13, 14];
// Campana: el patrón que manda en el coro, con su acento en el 4&.
const MUSIC_CAMPANA = [0, 2, 4, 6, 7, 8, 10, 12, 14, 15];
// Conga: slap en el 2 y el 4, tonos abiertos en el tumbao.
const MUSIC_CONGA_SLAP = [2, 6, 10, 14];
const MUSIC_CONGA_OPEN = [3, 7, 11, 15];
// Timba: bombo en el 1 y el 3 del primer compás; en el segundo
// («presión») marca los cuatro tiempos y la caja repica en el 2 y 4.
const MUSIC_BOMBO = [0, 4, 8, 10, 12, 14];
const MUSIC_CAJA = [4, 12];
const MUSIC_MONTO = [2, 1, 0, 1, 2, 1, 0, 1]; // guajeo: tono por corchea
const MUSIC = { timer: null, step: 0, nextTime: 0, gainNode: null, scheduled: 0, enabled: true, file: null, fileOk: true, fadeTimer: null, pageHidden: false };
try { MUSIC.enabled = localStorage.getItem('dominoMusica') !== 'off'; } catch (e) {}
const MUSIC_FILE_VOLUME = 0.25; // sala general, un poco más baja que el 0.35 de antes (Renier, 2026-12-30)
const MUSIC_SYNTH_GAIN = 0.514; // timba de respaldo en sala, proporcional (0.72 × 0.25/0.35)
function musicFile() {
  if (!MUSIC.file) {
    const a = new Audio('assets/musica-sala.mp3');
    a.loop = true; a.preload = 'auto'; a.volume = 0;
    a.addEventListener('error', () => { MUSIC.fileOk = false; updateMusic(); });
    MUSIC.file = a;
  }
  return MUSIC.file;
}
function musicFileFade(target, done) {
  const a = musicFile();
  if (MUSIC.fadeTimer) { clearInterval(MUSIC.fadeTimer); MUSIC.fadeTimer = null; }
  const from = a.volume, steps = 12; let i = 0;
  MUSIC.fadeTimer = setInterval(() => {
    i++;
    a.volume = Math.max(0, Math.min(1, from + (target - from) * (i / steps)));
    if (i >= steps) { clearInterval(MUSIC.fadeTimer); MUSIC.fadeTimer = null; if (done) done(); }
  }, 60);
}

function musicBassOn(ctx, dest, freq, t) {
  toneOn(ctx, dest, freq, t, 0.30, 'sine', 0.34);
  toneOn(ctx, dest, freq * 2, t, 0.18, 'triangle', 0.10);
}
// Programa una corchea del bucle en el contexto y destino dados (sirve
// igual para el directo y para renderizar la muestra de audio).
function musicScheduleStep(ctx, dest, step, t) {
  const bar = Math.floor(step / 8), pos = step % 8;
  const ch = MUSIC_CHORDS[bar], next = MUSIC_CHORDS[(bar + 1) % 2];
  // Maracas: corcheas con acento en los tiempos.
  noiseOn(ctx, dest, t, 0.045, 6500, pos % 2 === 0 ? 0.10 : 0.06);
  // Güiro: raspado en los tiempos 1 y 3, con su coletilla.
  if (pos === 0 || pos === 4) { noiseOn(ctx, dest, t, 0.09, 4200, 0.07); noiseOn(ctx, dest, t + 0.05, 0.05, 4200, 0.045); }
  // Clave 3-2: golpe de madera con cuerpo.
  if (MUSIC_CLAVE.includes(step)) { noiseOn(ctx, dest, t, 0.05, 2400, 0.32); toneOn(ctx, dest, 880, t, 0.05, 'triangle', 0.13); }
  // Bombo de timba: golpe grave que empuja; en el segundo compás
  // («presión») marca los cuatro tiempos.
  if (MUSIC_BOMBO.includes(step)) { toneOn(ctx, dest, 58, t, 0.22, 'sine', 0.5); toneOn(ctx, dest, 116, t, 0.08, 'sine', 0.18); }
  // Caja: repique seco en el 2 y el 4.
  if (MUSIC_CAJA.includes(step)) { noiseOn(ctx, dest, t, 0.07, 1900, 0.22); toneOn(ctx, dest, 210, t, 0.05, 'triangle', 0.08); }
  // Campana: metal brillante marcando el patrón del coro.
  if (MUSIC_CAMPANA.includes(step)) { toneOn(ctx, dest, 1568, t, 0.09, 'square', 0.055); toneOn(ctx, dest, 2093, t, 0.05, 'square', 0.03); }
  // Conga: slap seco y tonos abiertos que empujan el tumbao.
  if (MUSIC_CONGA_SLAP.includes(step)) { noiseOn(ctx, dest, t, 0.05, 900, 0.20); toneOn(ctx, dest, 240, t, 0.06, 'sine', 0.10); }
  if (MUSIC_CONGA_OPEN.includes(step)) toneOn(ctx, dest, 196, t, 0.14, 'sine', 0.16);
  // Cáscara de timbal y abanico al cerrar el segundo compás.
  if (MUSIC_CASCARA.includes(step)) noiseOn(ctx, dest, t, 0.04, 1700, 0.13);
  if (pos === 6) toneOn(ctx, dest, 392, t, 0.16, 'sine', 0.10);
  if (step === 15) { noiseOn(ctx, dest, t, 0.06, 1700, 0.16); noiseOn(ctx, dest, t + 0.07, 0.06, 1700, 0.13); }
  // Bajo tumbao timbero: el 2& (pos 3), el 4 con la quinta (pos 6),
  // la anticipación en el 4& (pos 7) y un empuje extra en el 1& de
  // la presión.
  if (pos === 3) musicBassOn(ctx, dest, ch.root, t);
  if (pos === 6) musicBassOn(ctx, dest, ch.fifth, t);
  if (pos === 7) musicBassOn(ctx, dest, next.root, t);
  if (step === 9) musicBassOn(ctx, dest, ch.root, t);
  // Montuno de piano timbero: agresivo, con la octava arriba,
  // acentos en las contras y un repique a contratiempo en la presión.
  const sincopa = (pos === 1 || pos === 3 || pos === 7) ? 1.4 : 1;
  const note = ch.tones[MUSIC_MONTO[pos]] * (pos === 4 ? 2 : 1);
  toneOn(ctx, dest, note, t, 0.18, 'triangle', 0.12 * sincopa);
  toneOn(ctx, dest, note * 2, t, 0.08, 'triangle', 0.04 * sincopa);
  if (pos === 0 || pos === 4) toneOn(ctx, dest, ch.tones[0] / 2, t, 0.24, 'sine', 0.06);
  if (bar === 1 && (pos === 2 || pos === 5)) toneOn(ctx, dest, note * 1.5, t + MUSIC_STEP_DUR / 2, 0.08, 'triangle', 0.07);
}
function musicBus() {
  const ctx = ac();
  if (!MUSIC.gainNode) {
    MUSIC.gainNode = ctx.createGain();
    MUSIC.gainNode.gain.value = 0;
    MUSIC.gainNode.connect(masterBus());
  }
  return MUSIC.gainNode;
}
// Suena solo en la pantalla inicial y en la sala general; en la
// partida, silencio de música (Renier, 2026-12-30). Solo con la
// app a la vista: al minimizar, cambiar de
// pestaña o bloquear la pantalla se calla (fallo cazado por Renier
// el 2026-12-22: «al minimizar la app, sigue sonando la musica»).
function musicInTable() {
  return !!(state && state.phase && state.phase !== 'lobby');
}
function musicTargetVolume() {
  return MUSIC_FILE_VOLUME;
}
function musicTargetGain() {
  return MUSIC_SYNTH_GAIN;
}
function musicShouldPlay() {
  return MUSIC.enabled && !MUSIC.pageHidden && !document.hidden && !musicInTable();
}
// Pausa inmediata, sin fundido: el mp3 se para en seco y la timba
// sintetizada de respaldo corta su bucle y su ganancia a cero, para
// que no quede sonando nada con la app minimizada.
function musicPauseNow() {
  MUSIC.pageHidden = true;
  try {
    if (MUSIC.fadeTimer) { clearInterval(MUSIC.fadeTimer); MUSIC.fadeTimer = null; }
    if (MUSIC.file && !MUSIC.file.paused) MUSIC.file.pause();
    if (MUSIC.timer) { clearInterval(MUSIC.timer); MUSIC.timer = null; }
    if (MUSIC.gainNode && audioCtx) {
      const now = audioCtx.currentTime;
      MUSIC.gainNode.gain.cancelScheduledValues(now);
      MUSIC.gainNode.gain.setValueAtTime(0, now);
    }
  } catch (e) { /* sin audio: el juego sigue */ }
}
// Al volver a la vista reanuda solo si la preferencia sigue
// activada (eso lo decide updateMusic, con el volumen de cada sitio).
function musicResumeIfVisible() {
  if (document.hidden) return;
  MUSIC.pageHidden = false;
  try {
    const c = ac();
    if (c.state === 'suspended') c.resume().then(updateMusic).catch(() => {});
    else updateMusic();
  } catch (e) { /* sin audio: el juego sigue */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) musicPauseNow(); else musicResumeIfVisible();
});
window.addEventListener('pagehide', musicPauseNow);
window.addEventListener('pageshow', musicResumeIfVisible);
function musicSynthStop(ctx, bus) {
  if (!MUSIC.timer) return;
  clearInterval(MUSIC.timer); MUSIC.timer = null;
  const now = ctx.currentTime;
  bus.gain.cancelScheduledValues(now);
  bus.gain.setValueAtTime(bus.gain.value, now);
  bus.gain.linearRampToValueAtTime(0, now + 0.4); // sale suave
}
function updateMusic() {
  try {
    // Con la app oculta no se despierta el audio ni suena nada,
    // aunque lleguen estados del servidor estando minimizada.
    if (MUSIC.pageHidden || document.hidden) { musicPauseNow(); updateMusicBtn(); return; }
    const ctx = ac();
    if (ctx.state !== 'running') return; // aún sin gesto del jugador
    const bus = musicBus();
    const now = ctx.currentTime;
    if (musicShouldPlay() && MUSIC.fileOk) {
      // Salsa de Renier en bucle bajito en la sala general; la
      // timba sintetizada calla. Al empezar la partida,
      // musicShouldPlay() pasa a falso y sale con fundido.
      musicSynthStop(ctx, bus);
      const a = musicFile();
      if (a.paused) {
        const p = a.play();
        if (p && p.catch) p.catch(() => { /* sin gesto aún: reintenta al próximo toque */ });
        musicFileFade(musicTargetVolume());
      } else if (Math.abs(a.volume - musicTargetVolume()) > 0.01 && !MUSIC.fadeTimer) {
        musicFileFade(musicTargetVolume());
      }
    } else if (musicShouldPlay() && !MUSIC.timer) {
      // El archivo no cargó: timba sintetizada de respaldo.
      if (MUSIC.file && !MUSIC.file.paused) MUSIC.file.pause();
      MUSIC.step = 0; MUSIC.nextTime = now + 0.08;
      bus.gain.cancelScheduledValues(now);
      bus.gain.setValueAtTime(bus.gain.value, now);
      bus.gain.linearRampToValueAtTime(musicTargetGain(), now + 1.2); // entra suave
      MUSIC.timer = setInterval(() => {
        while (MUSIC.nextTime < ctx.currentTime + 0.35) {
          musicScheduleStep(ctx, bus, MUSIC.step % MUSIC_STEPS, MUSIC.nextTime);
          MUSIC.scheduled++; MUSIC.step++; MUSIC.nextTime += MUSIC_STEP_DUR;
        }
      }, 100);
    } else if (musicShouldPlay() && MUSIC.timer) {
      // La timba ya suena: solo ajustar su volumen al de la sala.
      if (Math.abs(bus.gain.value - musicTargetGain()) > 0.01) {
        bus.gain.cancelScheduledValues(now);
        bus.gain.setValueAtTime(bus.gain.value, now);
        bus.gain.linearRampToValueAtTime(musicTargetGain(), now + 0.6);
      }
    } else if (!musicShouldPlay()) {
      musicSynthStop(ctx, bus);
      if (MUSIC.file && !MUSIC.file.paused) musicFileFade(0, () => MUSIC.file.pause());
    }
    updateMusicBtn();
  } catch (e) { /* sin audio: el juego sigue */ }
}
function updateMusicBtn() {
  // Dos botones, una sola preferencia: 🎵 Música en la sala
  // general y 🔊 Sonido en la barra de la mesa (tester,
  // 2026-12-31), pa' silenciar durante la partida sin salir.
  const etiquetas = { musicBtn: ['k0847', 'k0848'], soundBtnTable: ['k1577', 'k1578'] };
  for (const id of Object.keys(etiquetas)) {
    const b = $(id); if (!b) continue;
    b.textContent = tx(etiquetas[id][MUSIC.enabled ? 0 : 1]);
    b.setAttribute('aria-pressed', MUSIC.enabled ? 'true' : 'false');
  }
}
function toggleMusic() {
  // Clic distinto por estado: al apagar suena antes de silenciar y
  // al encender, ya con el sonido activado.
  if (MUSIC.enabled && typeof uiSound === 'function') uiSound('soundOff');
  MUSIC.enabled = !MUSIC.enabled;
  if (!MUSIC.enabled && typeof pararSonidosEnCurso === 'function') pararSonidosEnCurso(); // lo que ya sonaba, se calla al momento
  if (MUSIC.enabled && typeof uiSound === 'function') uiSound('soundOn');
  try { localStorage.setItem('dominoMusica', MUSIC.enabled ? 'on' : 'off'); } catch (e) {}
  updateMusic();
}
$('musicBtn').onclick = toggleMusic;
if ($('soundBtnTable')) $('soundBtnTable').onclick = toggleMusic;
updateMusicBtn();
// Acceso para las comprobaciones automáticas y la muestra de audio.
window.__dominoMusic = {
  scheduleStep: musicScheduleStep, stepDur: MUSIC_STEP_DUR, steps: MUSIC_STEPS, update: updateMusic,
  state: () => ({
    enabled: MUSIC.enabled, playing: !!MUSIC.timer || !!(MUSIC.file && !MUSIC.file.paused),
    fileOk: MUSIC.fileOk, filePlaying: !!(MUSIC.file && !MUSIC.file.paused),
    fileVolume: MUSIC.file ? MUSIC.file.volume : 0,
    scheduled: MUSIC.scheduled,
    gain: MUSIC.gainNode ? MUSIC.gainNode.gain.value : 0, phase: state ? state.phase : null,
    inTable: musicInTable(), targetVolume: musicTargetVolume(), targetGain: musicTargetGain(),
    pageHidden: MUSIC.pageHidden,
  }),
};

// ---------- Pantallas finales por jugador ----------
// La victoria solo le sale al ganador. A cada perdedor: «Perdiste» con su
// marcador y su marca (gallina si quedó a cero, bota si es zapato, culillo
// si le remontaron), sin celebración de victoria. Después, el resumen
// completo se muestra a todos.
let celebrateTimer = null;
// Frase final del ganador (Renier, 2026-12-23, tres el 2026-12-25
// y 19 la noche del 2026-12-25/26): rotan sin repetirse seguidas en
// la pantalla del que gana (modos de tantos: victoria, pollona,
// Culillo y zapato). Las nuevas van primero en cada rotación y las
// anteriores quedan al final sin perderse. Categoría según cómo se
// ganó el partido (marks.finalKind, del servidor): pollona primero,
// después capicúa, después tranque/cierre y después la general. La
// frase la elige el servidor con baraja sin reposición por
// categoría (marks.finalPhraseIndex, 2026-12-26: antes rotaba en
// el localStorage de cada aparato y se repetían las mismas); el
// localStorage queda solo de respaldo si faltara el dato. En
// Carga Tasajo no sale y al
// perdedor nunca: quien pierde a cero ve solo su gallina.
const FRASES_FINAL_GANADOR = [
  tx('k1439'),
  tx('k0849'),
  tx('k0850'),
  tx('k0851'),
  tx('k0852'),
  tx('k0853'),
  tx('k0854'),
  tx('k0855'),
  tx('k0856'),
  tx('k0857'),
  tx('k0858'),
  tx('k0859'),
  tx('k0860'),
  tx('k0861'),
  tx('k0862'),
  tx('k0863'),
];
const FRASES_FINAL_POLLONA = [
  tx('k1440'),
  tx('k0864'),
  tx('k0865'),
  tx('k0866'),
];
const FRASES_FINAL_CAPICUA = [
  tx('k1441'),
  tx('k0867'),
  tx('k0868'),
];
const FRASES_FINAL_TRANQUE = FRASES_CIERRE;
function fraseFinalGanadorHtml(marks, soloServidor) {
  // Prioridad: pollona > capicúa > tranque > general. La pollona se
  // mira también en marks por si la pantalla es Culillo con pollona.
  let lista = FRASES_FINAL_GANADOR;
  let clave = 'dominoFraseFinalGanador2';
  const kind = marks && marks.pollonaSides && marks.pollonaSides.length
    ? 'pollona' : (marks && marks.finalKind) || 'general';
  if (kind === 'pollona') { lista = FRASES_FINAL_POLLONA; clave = 'dominoFraseFinalPollona'; }
  else if (kind === 'capicua') { lista = FRASES_FINAL_CAPICUA; clave = 'dominoFraseFinalCapicua'; }
  else if (kind === 'tranque') { lista = FRASES_FINAL_TRANQUE; clave = 'dominoFraseFinalTranque'; }
  // Índice del servidor: la misma frase para todos los ganadores
  // del partido, sin repetir hasta agotar la lista de su categoría.
  const srv = marks && marks.finalPhraseIndex;
  if (Number.isInteger(srv) && srv >= 0 && srv < lista.length) {
    return '<p class="fraseFinalGanador">' + lista[srv] + '</p>';
  }
  // En el resumen (soloServidor) no se consume la rotación local:
  // el resumen se repinta con cada estado y avanzaría la frase
  // sin parar. Sin índice del servidor, ahí no sale frase.
  if (soloServidor) return '';
  // Respaldo (servidor viejo o dato ausente): rotación local.
  let last = -1;
  try { last = parseInt(localStorage.getItem(clave) || '-1', 10); } catch (e) { last = -1; }
  if (!Number.isInteger(last) || last < -1 || last >= lista.length) last = -1;
  const next = (last + 1) % lista.length;
  try { localStorage.setItem(clave, String(next)); } catch (e) {}
  return '<p class="fraseFinalGanador">' + lista[next] + '</p>';
}
function celebrate(kind, marks, youWon, msg) {
  const c = $('celebration');
  clearTimeout(celebrateTimer);
  const mine = me();
  if (youWon === undefined && marks && mine && mine.seat !== null && mine.seat !== undefined) {
    youWon = marks.winnerSide === String(state.settings.mode === 'parejas' ? mine.seat % 2 : mine.seat);
  }
  // Carga Tasajo (Renier): al ganar tu puesto quedas libre al momento.
  const libre = !!(msg && msg.free);
  const libreText = libre ? tx('k0869') : '';
  const scoreLine = '';
  const winnerLine = marks && marks.tasajo && marks.loserSeat !== null && marks.loserSeat !== undefined
    ? '<p>' + escapeHtml((marks.names && marks.names[marks.loserSeat]) || seatName(marks.loserSeat)) + tx('k0870')
    : '';
  // Tarjeta final protagonista primero; la celebración de cada
  // asiento (frase, gallina, bota, culillo) va debajo, como aprobada.
  // El servidor manda al ganador de la pollona como 'victoriaPollona'
  // (nunca 'pollona', que es solo del perdedor a cero): el titular
  // tiene que decirlo igual, «¡Ganaste! ¡Pollona!» (2026-12-27).
  const finalHeadline = (kind === 'pollona' || kind === 'victoriaPollona') && youWon ? tx('k0871')
    : kind === 'culillo' && youWon ? tx('k0872')
    : youWon && marks && marks.zapatoSides && marks.zapatoSides.length ? tx('k0873') : null;
  const finalCard = finalCardHtml(marks, youWon, finalHeadline);
  c.dataset.final = finalCard ? '1' : '';
  c.dataset.libre = libre ? '1' : '';
  c.dataset.kind = kind;
  // Quien dio la pollona celebra VICTORIA (orquesta), nunca la gallina:
  // la gallina bailando es solo para quien quedó a cero.
  if (kind === 'pollona' && youWon) kind = 'victoriaPollona';
  let html = '';
  if (kind === 'victoriaPollona') {
    const zeros = marks && marks.pollonaSides ? marks.pollonaSides.map(sideName) : [];
    const zeroText = zeros.length
      ? zeros.join(', ') + (zeros.length > 1 ? ' quedaron' : tx('k0874')) + tx('k0875')
      : tx('k0876');
    html = finalCard + fraseFinalGanadorHtml(marks) + celeStickerHtml('victoria', tx('k0275')) + '<div class="confetti">🎺🥁🪇🔵⚪🔴</div>' +
      tx('k0877',{p0:(zeroText),p1:(scoreLine)});
    playSound('victoria');
  } else if (kind === 'pollona') {
    // Audio «Pollona» de Renier solo frente a quien pierde a cero,
    // con su gallina; después el kikirikí de siempre, más bajito.
    // Quien da la pollona no lo oye: celebra victoria con orquesta.
    playCelebrationAudio('assets/pollona.mp3', 0.9, 0, null);
    setTimeout(() => {
      if (typeof MUSIC !== 'undefined' && !MUSIC.enabled) return;
      const a = $('kikiriki'); a.currentTime = 0; a.volume = 0.6; a.play().catch(() => {});
    }, 2500);
    html = finalCard + pollonaImgHtml(marks, youWon) + celeStickerHtml('pollona', tx('k0272')) +
      tx('k0878',{p0:(scoreLine)});
  } else if (kind === 'zapato') {
    html = finalCard + (youWon ? fraseFinalGanadorHtml(marks) : '') + zapatoImgHtml(marks) + celeStickerHtml('zapato', tx('k0273')) + (youWon
      ? tx('k0879')
      : tx('k0880')) + scoreLine;
    playCelebrationAudio('assets/zapato.mp3', 0.9, 500, 'taconeo');
  } else if (kind === 'culillo') {
    const needed = marks && marks.culillo ? marks.culillo.needed : '?';
    html = finalCard + (youWon ? fraseFinalGanadorHtml(marks) : '') + culilloImgHtml(marks) + celeStickerHtml('culillo', tx('k0274')) + (youWon ? '' : tx('k0881')) +
      (youWon
        ? tx('k0882',{p0:(needed),p1:((marks && marks.pollonaSides && marks.pollonaSides.length ? tx('k1138') : ''))})
        : tx('k0883',{p0:(needed)})) + scoreLine;
    // Audio «Culillo» de Renier en las dos pantallas del Culillo
    // (quien remonta y quien lo recibe), en vez de la orquesta/tonos.
    playCelebrationAudio('assets/culillo.mp3', 0.9, 300, youWon ? 'victoria' : null);
  } else if (kind === 'victoria') {
    html = finalCard + fraseFinalGanadorHtml(marks) + celeStickerHtml('victoria', tx('k0275')) + '<div class="confetti">🎺🥁🪇🔵⚪🔴</div>' + tx('k0884');
    playSound('victoria');
  } else if (kind === 'tasajoWin') {
    html = tx('k0885',{p0:(libreText)});
    playSound('victoria');
  } else if (kind === 'tasajoSegundo') {
    html = tx('k0886',{p0:(libreText)});
    playSound('victoria');
  } else if (kind === 'tasajoTercero') {
    html = tx('k0887',{p0:(libreText)});
    playSound('victoria');
  } else if (kind === 'tasajoLose') {
    html = tx('k0888');
    // Música de derrota: tonos tristes descendentes (con silencio, nada).
    if (!sonidoSilenciado()) {
      tone(392, ac().currentTime + 0.05, 0.4, 'triangle', 0.18);
      tone(330, ac().currentTime + 0.5, 0.4, 'triangle', 0.18);
      tone(262, ac().currentTime + 0.95, 0.7, 'triangle', 0.18);
    }
  } else if (kind === 'derrota') {
    html = finalCard + derrotaImgHtml(marks, youWon) + celeStickerHtml('derrota', tx('k0276')) + winnerLine +
      (marks.serie && marks.serie.done
        ? (marks.serie.mode === 'uno' ? tx('k0889')
          : tx('k0890',{p0:(sideName(marks.serie.champion))}))
        : tx('k0891')) +
      tx('k0892');
    // Audio «Sonido derrota» de Renier como sonido principal del
    // perdedor; si no carga, reserva el trombón sintetizado wahwah.
    playCelebrationAudio('assets/derrota.mp3', 0.9, 0, 'wahwah');
  } else { // 'fin': espectador, pantalla neutra
    html = finalCard || tx('k0893',{p0:(winnerLine)});
  }
  // Pullas ganadas en este partido (Renier, 2026-12-22): la moneda
  // cae sobre la celebración y el titular dice cuántas fueron.
  const pullaAward = marks && marks.pullaAward ? marks.pullaAward : 0;
  // Boceto de Renier (2026-12-31): las pullas van a la izquierda,
  // bajo los resultados, no bajo la celebración.
  let pullaHtml = '';
  if (youWon && pullaAward) {
    // La lluvia vieja de monedas se sustituye por la animación de la
    // Pulla (moneda girando tras esta celebración, sin duplicar).
    pullaHtml = tx('k0894',{p0:(pullaAward)});
  }
  if (libre) html = html + pullaHtml;
  if (libre) {
    // Libre al momento: seguir jugando en otra mesa ya, o quedarse
    // mirando esta sin obligación. La pantalla espera tu elección.
    c.innerHTML = html + '<div class="resultBtns">' +
      tx('k0895');
    $('seguirJugandoBtn').onclick = () => { c.classList.add('hidden'); goSalaGeneral(); };
    $('quedarmeBtn').onclick = () => c.classList.add('hidden');
  } else {
    // Renier, 2026-12-30: jugando serie al mejor de 3 no veía la
    // opción de revancha: vivía en el resumen, tapada por esta
    // celebración. Botón visible aquí mismo pa' quien jugó:
    // «Siguiente partido» mientras la serie sigue, «Nueva serie»
    // al cerrarse, revancha normal en libre. Partido único y
    // espectador, sin botón.
    const serieCele = marks && marks.serie ? marks.serie : null;
    const celeRemLabel = state.settings.campeones ? tx('k0765')
      : serieCele && serieCele.mode === 'mejor3' && serieCele.done ? tx('k1565')
      : serieCele && serieCele.mode === 'mejor3'
        ? tx('k0766',{p0:(Object.keys(marks.sideScores || {}).map((sd) => (serieCele.wins || {})[sd] || 0).join('-'))})
        : tx('k0767');
    const celeRemBtn = (youWon !== null && youWon !== undefined && (!serieCele || serieCele.canRematch !== false))
      ? '<button id="celeRematchBtn" class="big rematchBtn">' + escapeHtml(celeRemLabel) + '</button>' : '';
    // Ventana final tipo Chess.com (Renier, 2026-12-31): resultado
    // arriba y dos botones grandes, Revancha y Nueva partida con
    // otro jugador. Solo 1: sin revancha, con Nueva partida.
    const celeNuevaBtn = (youWon !== null && youWon !== undefined)
      ? '<button id="celeNuevaBtn" class="big nuevaPartidaBtn">' + escapeHtml(tx('k1566')) + '</button>' : '';
    // Renier, 2027-01-01: izquierda Resultados, Pedir revancha,
    // Nueva partida y de tercero las Pullas ganadas; derecha
    // Celebración arriba y los 3 botones abajo del todo, con el
    // borde final a la altura del borde de las Pullas.
    // derecha Celebración y debajo Reacciones, Sala general y
    // Ver el resumen. Sala general y Ver el resumen en pareja,
    // mitad y mitad en una fila (boceto de Renier, 2027-01-01).
    // como las cintas del boceto. Sin tarjeta final (Tasajo),
    // la celebración va sola a la derecha como hasta ahora.
    if (finalCard && html.startsWith(finalCard)) {
      const celePart = html.slice(finalCard.length);
      c.innerHTML = '<div class="finalCols">' +
        '<div class="finalCol finalColLeft">' + finalCard +
        '<div id="celeRematchProposal" class="rematchProposalLine hidden"></div>' +
        '<div class="resultBtns finalWindowBtns finalBtnsStack">' + celeRemBtn + celeNuevaBtn + '</div>' + pullaHtml + '</div>' +
        '<div class="finalCol finalColRight">' + celePart +
        (youWon !== null && youWon !== undefined ? reaccionesHtml(marks) : '') +
        '<div class="resultBtns finalWindowBtns finalBtnsStack finalBtnsPair">' + tx('k0896') + '</div></div>';
    } else {
      // Sin tarjeta final (Carga Tasajo): como hasta ahora.
      c.innerHTML = html + pullaHtml + '<div id="celeRematchProposal" class="rematchProposalLine hidden"></div>' +
        '<div class="resultBtns finalWindowBtns">' +
        celeRemBtn + celeNuevaBtn + tx('k0896') +
        (youWon !== null && youWon !== undefined ? reaccionesHtml(marks) : '');
    }
    wireReacciones(c);
    if ($('celeRematchBtn')) {
      // Proponer/aceptar sin esconder la ventana: quien propone ve
      // «Esperando que … acepte» y quien recibe, «Aceptar revancha».
      $('celeRematchBtn').dataset.normalLabel = celeRemLabel;
      applyRematchBtn($('celeRematchBtn'), celeRemLabel);
      renderRematchProposal();
    }
    if ($('celeNuevaBtn')) $('celeNuevaBtn').onclick = nuevaPartidaOtroJugador;
    $('celeSalaBtn').onclick = () => { clearTimeout(celebrateTimer); c.classList.add('hidden'); goSalaGeneral(); };
    // Quien jugó: la ventana final NO se va sola (antes 9-12 s y
    // había que buscar la revancha en el resumen). Se queda hasta
    // tocar Revancha, Nueva partida, Sala general o Ver el resumen.
    // Espectador: pantalla neutra que se va sola como siempre.
    if (youWon === null || youWon === undefined) {
      celebrateTimer = setTimeout(() => c.classList.add('hidden'), 9000);
    }
  }
  c.scrollTop = 0;
  c.classList.remove('hidden');
}

function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// Cambio de idioma en caliente (Renier, 2026-12-29): repinta todo
// sin recargar ni perder la partida; la mesa queda igual.
window.addEventListener('domino-langchange', () => {
  try { paintTapete(); } catch (e) {}
  try { updateMusicBtn(); } catch (e) {}
  try { renderNickChips(); } catch (e) {}
  try { buildStickerPanel(); } catch (e) {}
  try { renderNuevaPartidaBusqueda(); if (presenceData && (presenceData.connected.length || presenceData.challenges.length || presenceData.liveMatches.length || presenceData.friends)) renderPresence(presenceData); } catch (e) {}
  document.querySelectorAll('[data-chat-key]').forEach((el) => { el.textContent = el.dataset.chatName + ': ' + tx(el.dataset.chatKey); });
  document.querySelectorAll('[data-i18n-btn]').forEach((el) => { el.textContent = tx(el.dataset.i18nBtn); });
  try { if (pulla) renderPulla(); } catch (e) {}
  try { if (state) render(); } catch (e) {}
  try { refreshStartBtnFromChecks(); } catch (e) {}
});
