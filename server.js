// Servidor autoritativo del dominó cubano multijugador.
// Los clientes solo envían intenciones; el servidor valida y manda el estado.
const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const G = require('./game');

const app = express();
// HTML/JS/CSS siempre revalidados (Renier, 2026-12-23: su móvil mezcló
// index nuevo con client.js viejo de caché y el círculo de la foto de
// perfil no se pintaba). Las imágenes y sonidos sí se pueden cachear.
app.use(express.static(path.join(__dirname, 'public'), {
  dotfiles: 'allow',
  setHeaders(res, filePath) {
    if (/\.(html|js|css)$/.test(filePath)) res.setHeader('Cache-Control', 'no-cache');
  },
}));
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const PORT = process.env.PORT || 3000;
// Versión del cliente: si una pestaña abierta tiene una versión anterior,
// se recarga sola al recibir el estado para no jugar con código viejo.
const BUILD = '2027-01-02-91';
// Idiomas (Renier, 2026-12-29): ningún texto visible viaja ya
// redactado; viaja clave+parámetros y cada cliente lo lee en su
// idioma (es/en/it/fr/pt/de/ar). Diccionarios en public/i18n.js.
const i18nMsg = (k, params) => ({ __i18n: k, params: params || {} });
const i18nCat = (a, b) => ({ __i18n: '__cat', params: { p0: a, p1: b } });
const QUICK_CHAT_KEYS = ['k1298','k1299','k1300','k0387','k1301','k1302'];
// Stickers del chat (Renier, 2026-12-26): lista blanca cerrada, nada de
// URLs ni imágenes libres de jugadores.
const STICKERS = {
  'dale-cana': i18nMsg('k0259'), jugada: i18nMsg('k0260'), vamos: i18nMsg('k0261'), animo: i18nMsg('k0262'),
  pensando: i18nMsg('k0263'), 'buenos-dias': i18nMsg('k0264'),
  'dios-siempre': i18nMsg('k0265'), 'tu-puedes': i18nMsg('k0266'),
  'buena-partida': i18nMsg('k0267'), relajate: i18nMsg('k0268'), perfecto: i18nMsg('k0269'),
  ganador: i18nMsg('k0270'), perdedor: i18nMsg('k0271'),
  pollona: i18nMsg('k0272'), zapato: i18nMsg('k0273'), culillo: i18nMsg('k0274'),
  'la-gorda': i18nMsg('k1483'), capicua: i18nMsg('k1484'),
  agua: i18nMsg('k1507'), tranque: i18nMsg('k1508'), 'tremendo-pase': i18nMsg('k1509'),
  'dale-que-te-toca': i18nMsg('k1513'), 'bota-gorda': i18nMsg('k1514'),
  victoria: i18nMsg('k0275'), derrota: i18nMsg('k0276'),
  // Pollito (Renier, 2027-01-02): 31 stickers nuevos de sus láminas.
  'pollito-buenos-dias': i18nMsg('k1588'),
  'dios-te-bendiga': i18nMsg('k1589'),
  'vamos-por-mas': i18nMsg('k1590'),
  'domino-cubano-logo': i18nMsg('k1591'),
  'juega': i18nMsg('k1592'),
  'comparte-la-pasion': i18nMsg('k1593'),
  'disfruta-el-domino': i18nMsg('k1594'),
  'felicidades': i18nMsg('k1595'),
  'cuba-corazon': i18nMsg('k1596'),
  'gracias': i18nMsg('k1597'),
  'una-gran-familia': i18nMsg('k1598'),
  'alabao': i18nMsg('k1599'),
  'no-hay-casualidad': i18nMsg('k1600'),
  'sufree': i18nMsg('k1601'),
  'yo-juego-mucho-palito': i18nMsg('k1602'),
  'al-saber-le-llaman-suerte': i18nMsg('k1603'),
  'a-llorar-al-parque': i18nMsg('k1604'),
  'a-llorar-a-maternidad': i18nMsg('k1605'),
  'aqui-hay-gandinga': i18nMsg('k1606'),
  'te-deje-ganar': i18nMsg('k1607'),
  'tiralas-pa-arriba': i18nMsg('k1608'),
  'cumpleanos-bendiga': i18nMsg('k1609'),
  'cumpleanos-fiesta': i18nMsg('k1610'),
  'cumplas-muchos-mas': i18nMsg('k1611'),
  'cumpleanos-corazon': i18nMsg('k1612'),
  'cumpleanos-tarta': i18nMsg('k1613'),
  'muchas-felicidades': i18nMsg('k1614'),
  'disfruta-tu-dia': i18nMsg('k1615'),
  'cumpleanos-suerte': i18nMsg('k1616'),
  'suenos-realidad': i18nMsg('k1617'),
  'cumpleanos-celebracion': i18nMsg('k1618'),
};
// Stickers de la Tienda (Renier, 2026-12-30: «y ahora como los meto
// dentro de la tienda bro», «no los pongas repetidos», «hay 2 de
// cada»): los 5 nuevos sin su cara —La Gorda, Zapato, Pollona,
// Culillo y Capicúa 9-1— a 100 Pullas cada uno, compra una vez.
// Zapato/Pollona/Culillo ya existían como especiales con su cara:
// los nuevos ocupan su mismo id y su sitio en el panel, uno solo
// de cada, sin entradas ni ids duplicados. La Gorda y Capicúa son
// los únicos ids nuevos del panel. Renier, 2026-12-30: tres más
// traídos por él (¡Agua!, ¡Tranque! y ¡Tremendo pase!), también a
// 100 P y uno solo de cada. Y dos más traídos por él (¡Dale que te
// toca! y ¡Bota gorda!): los 5 juntos en un solo paquete (25 en
// total, 15 incluidos, 10 de Tienda).
const STICKERS_TIENDA = [
  { id: 'la-gorda', name: i18nMsg('k1483'), price: 100, desc: i18nMsg('k1485') },
  { id: 'zapato', name: i18nMsg('k0273'), price: 100, desc: i18nMsg('k1486') },
  { id: 'pollona', name: i18nMsg('k0272'), price: 100, desc: i18nMsg('k1487') },
  { id: 'culillo', name: i18nMsg('k0274'), price: 100, desc: i18nMsg('k1488') },
  { id: 'capicua', name: i18nMsg('k1484'), price: 100, desc: i18nMsg('k1489') },
  { id: 'agua', name: i18nMsg('k1507'), price: 100, desc: i18nMsg('k1510') },
  { id: 'tranque', name: i18nMsg('k1508'), price: 100, desc: i18nMsg('k1511') },
  { id: 'tremendo-pase', name: i18nMsg('k1509'), price: 100, desc: i18nMsg('k1512') },
  { id: 'dale-que-te-toca', name: i18nMsg('k1513'), price: 100, desc: i18nMsg('k1515') },
  { id: 'bota-gorda', name: i18nMsg('k1514'), price: 100, desc: i18nMsg('k1516') },
  { id: 'pollito-buenos-dias', name: i18nMsg('k1588'), price: 100, desc: i18nMsg('k1619') },
  { id: 'dios-te-bendiga', name: i18nMsg('k1589'), price: 100, desc: i18nMsg('k1619') },
  { id: 'vamos-por-mas', name: i18nMsg('k1590'), price: 100, desc: i18nMsg('k1619') },
  { id: 'domino-cubano-logo', name: i18nMsg('k1591'), price: 100, desc: i18nMsg('k1619') },
  { id: 'juega', name: i18nMsg('k1592'), price: 100, desc: i18nMsg('k1619') },
  { id: 'comparte-la-pasion', name: i18nMsg('k1593'), price: 100, desc: i18nMsg('k1619') },
  { id: 'disfruta-el-domino', name: i18nMsg('k1594'), price: 100, desc: i18nMsg('k1619') },
  { id: 'felicidades', name: i18nMsg('k1595'), price: 100, desc: i18nMsg('k1619') },
  { id: 'cuba-corazon', name: i18nMsg('k1596'), price: 100, desc: i18nMsg('k1619') },
  { id: 'gracias', name: i18nMsg('k1597'), price: 100, desc: i18nMsg('k1619') },
  { id: 'una-gran-familia', name: i18nMsg('k1598'), price: 100, desc: i18nMsg('k1619') },
  { id: 'alabao', name: i18nMsg('k1599'), price: 100, desc: i18nMsg('k1619') },
  { id: 'no-hay-casualidad', name: i18nMsg('k1600'), price: 100, desc: i18nMsg('k1619') },
  { id: 'sufree', name: i18nMsg('k1601'), price: 100, desc: i18nMsg('k1619') },
  { id: 'yo-juego-mucho-palito', name: i18nMsg('k1602'), price: 100, desc: i18nMsg('k1619') },
  { id: 'al-saber-le-llaman-suerte', name: i18nMsg('k1603'), price: 100, desc: i18nMsg('k1619') },
  { id: 'a-llorar-al-parque', name: i18nMsg('k1604'), price: 100, desc: i18nMsg('k1619') },
  { id: 'a-llorar-a-maternidad', name: i18nMsg('k1605'), price: 100, desc: i18nMsg('k1619') },
  { id: 'aqui-hay-gandinga', name: i18nMsg('k1606'), price: 100, desc: i18nMsg('k1619') },
  { id: 'te-deje-ganar', name: i18nMsg('k1607'), price: 100, desc: i18nMsg('k1619') },
  { id: 'tiralas-pa-arriba', name: i18nMsg('k1608'), price: 100, desc: i18nMsg('k1619') },
  { id: 'cumpleanos-bendiga', name: i18nMsg('k1609'), price: 100, desc: i18nMsg('k1619') },
  { id: 'cumpleanos-fiesta', name: i18nMsg('k1610'), price: 100, desc: i18nMsg('k1619') },
  { id: 'cumplas-muchos-mas', name: i18nMsg('k1611'), price: 100, desc: i18nMsg('k1619') },
  { id: 'cumpleanos-corazon', name: i18nMsg('k1612'), price: 100, desc: i18nMsg('k1619') },
  { id: 'cumpleanos-tarta', name: i18nMsg('k1613'), price: 100, desc: i18nMsg('k1619') },
  { id: 'muchas-felicidades', name: i18nMsg('k1614'), price: 100, desc: i18nMsg('k1619') },
  { id: 'disfruta-tu-dia', name: i18nMsg('k1615'), price: 100, desc: i18nMsg('k1619') },
  { id: 'cumpleanos-suerte', name: i18nMsg('k1616'), price: 100, desc: i18nMsg('k1619') },
  { id: 'suenos-realidad', name: i18nMsg('k1617'), price: 100, desc: i18nMsg('k1619') },
  { id: 'cumpleanos-celebracion', name: i18nMsg('k1618'), price: 100, desc: i18nMsg('k1619') },
];
function stickersOwned(w) {
  if (!w) return [];
  if (!Array.isArray(w.stickersOwned)) w.stickersOwned = [];
  const valid = new Set(STICKERS_TIENDA.map((t) => t.id));
  w.stickersOwned = [...new Set(w.stickersOwned.filter((id) => valid.has(id)))];
  return w.stickersOwned;
}
function stickersEfectivos(w) { return esFundador(w) ? STICKERS_TIENDA.map((t) => t.id) : stickersOwned(w).slice(); }
// Reacciones/quejas del perdedor (Renier, 2026-12-26): pestaña
// para desahogarse al terminar el partido. Lista blanca de ids
// como los stickers; el servidor comprueba que quien manda perdió
// de verdad y que la frase aplica a su caso (pollona solo a la
// pareja que quedó a cero en Dos Pa' Dos; pelito solo perdiendo
// por 15 tantos o menos).
const REACCIONES_PERDEDOR = {
  suerte: i18nMsg('k0348'),
  'pollona-pareja': i18nMsg('k0349'),
  pelito: i18nMsg('k0350'),
  revancha: i18nMsg('k0351'),
  'dale-agua': i18nMsg('k0352'),
};
const PELITO_MAX = 15;
// Reacciones al terminar la partida (Renier, 2026-12-27, capturas):
// ganador/perdedor según asiento; picar/deportividad/cubano para ambos
// al final. Rápidas de la captura: «¡Soy el duro!» (ganador) y
// «¡Quiero revancha!» (perdedor); las demás rápidas ya estaban en
// deportividad/cubano/perdedor y no se duplican. Desbloqueables con
// Pullas: 6 premium a 150 (FRASES_PREMIUM abajo).
const REACCIONES_FINAL = {
  'fin-ganador-1': { cat: 'ganador', text: i18nMsg('k0355') },
  'fin-ganador-2': { cat: 'ganador', text: i18nMsg('k0356') },
  'fin-ganador-3': { cat: 'ganador', text: i18nMsg('k0357') },
  'fin-ganador-4': { cat: 'ganador', text: i18nMsg('k0358') },
  'fin-ganador-5': { cat: 'ganador', text: i18nMsg('k0359') },
  'fin-ganador-6': { cat: 'ganador', text: i18nMsg('k0360') },
  'fin-ganador-7': { cat: 'ganador', text: i18nMsg('k0361') },
  'fin-ganador-8': { cat: 'ganador', text: i18nMsg('k0362') },
  'fin-ganador-9': { cat: 'ganador', text: i18nMsg('k0363') },
  'fin-ganador-10': { cat: 'ganador', text: i18nMsg('k0364') },
  'fin-ganador-11': { cat: 'ganador', text: i18nMsg('k0365') },
  'fin-perdedor2-1': { cat: 'perdedor2', text: i18nMsg('k0367') },
  'fin-perdedor2-2': { cat: 'perdedor2', text: i18nMsg('k0368') },
  'fin-perdedor2-3': { cat: 'perdedor2', text: i18nMsg('k0369') },
  'fin-perdedor2-4': { cat: 'perdedor2', text: i18nMsg('k0370') },
  'fin-perdedor2-5': { cat: 'perdedor2', text: i18nMsg('k0371') },
  'fin-perdedor2-6': { cat: 'perdedor2', text: i18nMsg('k0372') },
  'fin-perdedor2-7': { cat: 'perdedor2', text: i18nMsg('k0373') },
  'fin-perdedor2-8': { cat: 'perdedor2', text: i18nMsg('k0374') },
  'fin-perdedor2-9': { cat: 'perdedor2', text: i18nMsg('k0375') },
  'fin-perdedor2-10': { cat: 'perdedor2', text: i18nMsg('k0376') },
  'fin-perdedor2-11': { cat: 'perdedor2', text: i18nMsg('k0377') },
  'fin-picar-1': { cat: 'picar', text: i18nMsg('k0379') },
  'fin-picar-2': { cat: 'picar', text: i18nMsg('k0380') },
  'fin-picar-3': { cat: 'picar', text: i18nMsg('k0381') },
  'fin-picar-4': { cat: 'picar', text: i18nMsg('k0382') },
  'fin-picar-5': { cat: 'picar', text: i18nMsg('k0383') },
  'fin-picar-6': { cat: 'picar', text: i18nMsg('k0384') },
  'fin-picar-7': { cat: 'picar', text: i18nMsg('k0385') },
  'fin-picar-8': { cat: 'picar', text: i18nMsg('k0386') },
  'fin-deportividad-1': { cat: 'deportividad', text: i18nMsg('k0387') },
  'fin-deportividad-2': { cat: 'deportividad', text: i18nMsg('k0388') },
  'fin-deportividad-3': { cat: 'deportividad', text: i18nMsg('k0389') },
  'fin-deportividad-4': { cat: 'deportividad', text: i18nMsg('k0390') },
  'fin-deportividad-5': { cat: 'deportividad', text: i18nMsg('k0391') },
  'fin-deportividad-6': { cat: 'deportividad', text: i18nMsg('k0392') },
  'fin-deportividad-7': { cat: 'deportividad', text: i18nMsg('k0393') },
  'fin-cubano-1': { cat: 'cubano', text: i18nMsg('k0395') },
  'fin-cubano-2': { cat: 'cubano', text: i18nMsg('k0396') },
  'fin-cubano-3': { cat: 'cubano', text: i18nMsg('k0397') },
  'fin-cubano-4': { cat: 'cubano', text: i18nMsg('k0398') },
  'fin-cubano-5': { cat: 'cubano', text: i18nMsg('k0399') },
  'fin-cubano-6': { cat: 'cubano', text: i18nMsg('k0400') },
  'fin-cubano-7': { cat: 'cubano', text: i18nMsg('k0401') },
  'fin-cubano-8': { cat: 'cubano', text: i18nMsg('k0402') },
};
// Frases premium por Pullas (Renier, 2026-12-27: «Y algunas frases
// por pullas»): 6 de las nuevas, 150 pullas cada una, compra una vez
// y quedan en la cartera (y en el respaldo del aparato/código).
const FRASES_PREMIUM = { 'fin-ganador-7': 150, 'fin-ganador-10': 150, 'fin-ganador-11': 150, 'fin-picar-1': 150, 'fin-cubano-3': 150, 'fin-cubano-7': 150 };
function frasesPremiumOwned(w) {
  if (!w) return [];
  if (!Array.isArray(w.phrasesOwned)) w.phrasesOwned = [];
  w.phrasesOwned = [...new Set(w.phrasesOwned.filter((id) => id in FRASES_PREMIUM))];
  return w.phrasesOwned;
}
function reaccionesFinal(room, seat) {
  if (!room || room.phase !== 'matchEnd' || !room.match || !room.match.result) return [];
  if (seat === null || seat === undefined) return [];
  const mySide = String(G.sideOf(seat, room.settings.mode));
  const gane = mySide === String(room.match.result.winnerSide);
  return Object.keys(REACCIONES_FINAL).filter((id) => {
    const cat = REACCIONES_FINAL[id].cat;
    if (cat === 'ganador') return gane;
    if (cat === 'perdedor2') return !gane;
    return true;
  });
}
// Reacciones/quejas en la mesa durante la data (Renier, 2026-12-26):
// «frases para cuando te trancan o se pegan en tu cara» y «al principio
// cuando tu mano viene malisima». Misma lista blanca y antispam que la
// pestaña del perdedor. Ventanas declaradas: mano malísima solo con la
// cadena en sus primeras 4 fichas; «¡Me quedé con la gorda!» solo tras
// terminar la data (handEnd/saleTu) si en la mano le quedó el doble 9
// o una ficha alta (14 tantos o más en una sola ficha); «¡Me mataron
// la salida!» solo en Dos Pa' Dos; las demás quejas durante la data y
// en la ventana breve tras ella. En Carga Tasajo no salen (no hay
// tranque ni data de tantos); en La Quincena sí.
const REACCIONES_MESA = {
  gorda: i18nMsg('k0406'),
  agachao: i18nMsg('k0407'),
  embarque: i18nMsg('k0408'),
  'mata-salida': i18nMsg('k0409'),
  'tenia-juego': i18nMsg('k0410'),
  'ni-pies': i18nMsg('k0412'),
  'pura-letra': i18nMsg('k0413'),
  'ni-doble': i18nMsg('k0414'),
  'data-sola': i18nMsg('k0415'),
};
const MANO_MALISIMA_MAX_CADENA = 4;
const GORDA_MIN_TANTOS = 14;
function reaccionesMesa(room, seat) {
  if (!room || !room.match || seat === null || seat === undefined) return [];
  if (room.settings.mode === 'tasajo') return [];
  const m = room.match;
  const ids = [];
  if (room.phase === 'matchEnd') return reaccionesFinal(room, seat);
  if (room.phase === 'playing') {
    ids.push('agachao', 'embarque');
    if (room.settings.mode === 'parejas') ids.push('mata-salida');
    ids.push('tenia-juego');
    if ((m.chain || []).length <= MANO_MALISIMA_MAX_CADENA) {
      ids.push('ni-pies', 'pura-letra', 'ni-doble', 'data-sola');
    }
  } else if (room.phase === 'handEnd' || room.phase === 'saleTu') {
    const mano = (m.hands && m.hands[seat]) || [];
    if (mano.some((t) => (t[0] === 9 && t[1] === 9) || t[0] + t[1] >= GORDA_MIN_TANTOS)) ids.push('gorda');
    ids.push('agachao', 'embarque');
    if (room.settings.mode === 'parejas') ids.push('mata-salida');
    ids.push('tenia-juego');
  }
  return ids;
}
function reaccionesPerdedor(room, seat) {
  if (!room || room.phase !== 'matchEnd' || !room.match || !room.match.result) return [];
  const marks = room.match.result;
  if (marks.tasajo || seat === null || seat === undefined) return [];
  const mySide = String(G.sideOf(seat, room.settings.mode));
  if (mySide === String(marks.winnerSide)) return []; // el ganador no se queja
  const ids = ['suerte'];
  if (room.settings.mode === 'parejas' && (marks.pollonaSides || []).map(String).includes(mySide)) ids.push('pollona-pareja');
  const diff = (Number((marks.sideScores || {})[marks.winnerSide]) || 0) - (Number((marks.sideScores || {})[mySide]) || 0);
  if (diff > 0 && diff <= PELITO_MAX) ids.push('pelito');
  ids.push('revancha', 'dale-agua');
  return ids;
}
// Duración visible de los letreros de la mesa (Renier, 2026-12-25:
// «un pelín menos de tiempo»). Un solo sitio para ajustar: broma/frase
// normal, letrero largo (capicúa, gallina dientes, aviso de pollona),
// broma de fin de data y frase de número. Las colas encadenadas usan
// estas mismas constantes para no taparse entre sí.
const SIGN_MS = 2200;
const SIGN_LONG_MS = 2800;
const END_SIGN_MS = 2600;
const NUMBER_SIGN_MS = 1800;
// Baraja de frases sin reposición en el SERVIDOR (Renier,
// 2026-12-26: «Haz lo mismo con todas las frases, para que no se
// repitan tenemos un repertorio»). Antes casi todo rotaba
// secuencial por partido ((count-1) % N), así que cada partido
// arrancaba por la primera frase y se oían siempre las mismas.
// Ahora cada categoría (y sublista: por número, por grupo de
// respuesta) tiene su baraja GLOBAL en el servidor: se baraja la
// lista y sale una a una sin repetirse ninguna hasta agotarla; al
// rebarajar, la primera no puede ser la última que salió. Global y
// no por sala ni por aparato: no se reinicia al cambiar de móvil,
// de navegador o de partida. Las frases privadas (pase, número,
// acostarse) se barajan igual aquí, pero el letrero solo viaja a
// su destinatario, como siempre. Los contadores m.*Count se quedan
// como secuencia para que el cliente no repita letreros; solo
// cambia quién elige la frase.
// Persistencia de las barajas (Renier, 2026-12-26: «sigue el
// problema con las frases para fin del partido, solo esta
// repitiendo la misma: Unete como voltus cinco»). La que él veía
// repetida es la broma bajito de fin de data (cierre/tranque
// ganado bajito, lista de 3 con Voltus), no la frase final del
// ganador: su baraja vivía solo en memoria y se reiniciaba cada
// vez que Render dormía o redesplegaba, así que con 3 frases
// Voltus volvía enseguida. Ahora TODAS las barajas (finales
// general/pollona/capicúa/tranque, bajito y el resto) se guardan
// en disco junto a las pullas (data/frases.json; DOMINO_FRASES_FILE
// solo para pruebas), se cargan al arrancar y se guardan al sacar
// frase con la misma espera corta que las carteras. Límite
// honesto: en Render Free el disco es efímero al REDESPLEGAR (ahí
// la baraja vuelve a empezar), pero ya no se reinicia al dormir,
// reconectar ni entre partidos seguidos.
const FRASES_FILE = process.env.DOMINO_FRASES_FILE || path.join(__dirname, 'data', 'frases.json');
const phraseDecks = {};
function sanitizePhraseDeck(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const last = Number.isInteger(raw.last) && raw.last >= -1 && raw.last < 1000 ? raw.last : -1;
  const bag = [];
  for (const v of Array.isArray(raw.bag) ? raw.bag : []) {
    if (Number.isInteger(v) && v >= 0 && v < 1000 && v !== last && !bag.includes(v)) bag.push(v);
    if (bag.length >= 200) break;
  }
  return { bag, last };
}
function loadPhraseDecks() {
  try {
    const data = JSON.parse(fs.readFileSync(FRASES_FILE, 'utf8'));
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;
    for (const [k, v] of Object.entries(data)) {
      const key = String(k).slice(0, 64);
      const deck = sanitizePhraseDeck(v);
      if (key && deck) phraseDecks[key] = deck;
    }
  } catch (e) { /* sin archivo todavía: se empieza de cero */ }
}
// Guardado INMEDIATO y síncrono al sacar frase (2026-12-27: con la
// espera de 400 ms, si Render dormía/moría justo tras el cierre la
// baraja volvía atrás y la frase se repetía). Es un archivo
// pequeño; el coste es despreciable frente a una data.
function savePhraseDecksSoon() {
  try {
    fs.mkdirSync(path.dirname(FRASES_FILE), { recursive: true });
    const tmp = FRASES_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(phraseDecks));
    fs.renameSync(tmp, FRASES_FILE);
  } catch (e) { /* disco no disponible: la baraja sigue en memoria */ }
}
loadPhraseDecks();
function drawPhraseIndex(key, n) {
  if (!n || n < 1) return 0;
  let deck = phraseDecks[key];
  if (!deck) deck = phraseDecks[key] = { bag: [], last: -1 };
  // Lo cargado de disco se sanea contra el tamaño actual de la
  // lista (por si una lista cambió de tamaño entre versiones).
  deck.bag = deck.bag.filter((i, pos, arr) => Number.isInteger(i) && i >= 0 && i < n && arr.indexOf(i) === pos);
  if (!Number.isInteger(deck.last) || deck.last >= n) deck.last = -1;
  if (!deck.bag.length) {
    deck.bag = Array.from({ length: n }, (_, i) => i);
    for (let i = deck.bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck.bag[i], deck.bag[j]] = [deck.bag[j], deck.bag[i]];
    }
    if (n > 1 && deck.bag[0] === deck.last) {
      const j = 1 + Math.floor(Math.random() * (n - 1));
      [deck.bag[0], deck.bag[j]] = [deck.bag[j], deck.bag[0]];
    }
  }
  const idx = deck.bag.shift();
  deck.last = idx;
  savePhraseDecksSoon();
  return idx;
}
function drawPhrase(key, levels) {
  return levels[drawPhraseIndex(key, levels.length)];
}
// Baraja ÚNICA de cierre/tranque (Renier, 2026-12-27: «se siguen
// repitiendo las frases de cierre»). Causa reproducida: cada
// superficie tenía su lista corta (conclusiones 10, bajito 3 con
// Voltus, final de tranque 3) y cada data de cierre consume dos,
// así que Voltus volvía cada 2-3 datas (en la reproducción salió
// en las datas 3, 5 y 7). Ahora las tres superficies (anuncio de
// cierre, broma bajito del ganador y frase final si el partido se
// gana por tranque) sacan de UNA sola baraja de 16: las 10 de
// tranque/cierre + las 3 bajito + las 3 finales de tranque, todas
// dictadas por Renier, sin inventar ninguna. Ninguna frase de
// cierre se repite hasta agotar las 16 (8 datas de cierre), y al
// rebarajar la primera no es la última. La lista vive en el
// cliente como FRASES_CIERRE; este tamaño debe coincidir.
const CIERRE_PHRASE_COUNT = 16;
function drawCierrePhraseIndex() {
  return drawPhraseIndex('cierre', CIERRE_PHRASE_COUNT);
}
function resetPhraseDecks() {
  for (const k of Object.keys(phraseDecks)) delete phraseDecks[k];
  savePhraseDecksSoon();
}
// Renier (2026-12-21): si un jugador abandona, se le dan 20 segundos
// para regresar a su asiento; si no vuelve, la victoria es de quien
// sigue sentado en la mesa. (DOMINO_ABANDON_MS solo acorta la espera
// en las pruebas automáticas.)
const ABANDON_MS = Number(process.env.DOMINO_ABANDON_MS) > 0 ? Number(process.env.DOMINO_ABANDON_MS) : 20000;
const ACTIVE_PHASES = ['picking', 'playing', 'salida', 'handEnd', 'saleTu'];
// Detector de inactividad aprobado por Renier (2026-12-24): en Clásica,
// 60 s de turno sin acción -> aviso «¿Sigues ahí?» y 30 s más de gracia;
// si no mueve, abandona. Las variables solo acortan tiempos en pruebas.
const IDLE_WARN_MS = Number(process.env.DOMINO_IDLE_WARN_MS) > 0 ? Number(process.env.DOMINO_IDLE_WARN_MS) : 60000;
const IDLE_GRACE_MS = Number(process.env.DOMINO_IDLE_GRACE_MS) > 0 ? Number(process.env.DOMINO_IDLE_GRACE_MS) : 30000;
const CANCEL_VOTE_MS = Number(process.env.DOMINO_CANCEL_VOTE_MS) > 0 ? Number(process.env.DOMINO_CANCEL_VOTE_MS) : 30000;
// Reto directo a un conectado libre (Renier, 2026-12-25): tiempo
// para aceptar o rechazar antes de que caduque limpio.
const CHALLENGE_MS = Number(process.env.DOMINO_CHALLENGE_MS) > 0 ? Number(process.env.DOMINO_CHALLENGE_MS) : 30000;
// Elegir compañero en Dos Pa' Dos (Renier, 2026-12-28: «Puedes
// elegir pareja, y si no tienes aleatorio»): tiempo para aceptar
// o rechazar la invitación de compañero antes de que caduque y
// el asiento de enfrente vuelva a quedar libre pa' quien entre.
const PARTNER_MS = Number(process.env.DOMINO_PARTNER_MS) > 0 ? Number(process.env.DOMINO_PARTNER_MS) : 30000;
// Nombres cubanos de las máquinas (Renier, 2026-12-22): en cada
// partida se eligen al azar sin repetir en la mesa, para que no sea
// siempre Jorge el que se sienta.
const BOT_NAMES = ['Jorge', 'Marta', 'Osmany', 'Dayán', 'Yusbel', 'Yamila', 'Reinier', 'Lianet',
  'Yuniel', 'Yordanis', 'Maikel', 'Yoel', 'Yosvani', 'Duniel', 'Ernesto', 'Fidelito',
  'Maritza', 'Yamilé', 'Damaris', 'Niurka', 'Yanelis', 'Idalmis', 'Yudith', 'Mireya',
  'Cándido', 'Eusebio', 'Rogelio', 'Amaury', 'Bárbaro', 'Cecilio', 'Domingo', 'Evelio',
  'Fermín', 'Gervasio', 'Hermenegildo', 'Ignacio', 'Jacinto', 'Leovigildo'];
// Solo para las pruebas automáticas: acorta esperas y fija el lavado.
const TEST_FAST = process.env.DOMINO_TEST_FAST === '1';
const fastMs = (ms, fast) => (TEST_FAST ? fast : ms);
// Solo para pruebas: acorta el reloj de la broma de pensar (20 s en real).
const THINK_MS = Number(process.env.DOMINO_TEST_THINK_MS) > 0 ? Number(process.env.DOMINO_TEST_THINK_MS) : 20000;
const THINK_PHASE_MS = Number(process.env.DOMINO_TEST_THINK_MS) > 0 ? 200 : 1800;
// Vigilante de máquinas (Renier, 2026-12-22: «pasó el tiempo y Damaris
// no ha jugado»): si un turno de máquina (o una fase que depende de
// ella) se queda colgado unos segundos, el sistema lo resuelve —
// juega una válida o se pasa — para que la mesa nunca se pare.
// DOMINO_BOT_STUCK_MS solo acorta la espera en las pruebas.
const BOT_STUCK_MS = Number(process.env.DOMINO_BOT_STUCK_MS) > 0 ? Number(process.env.DOMINO_BOT_STUCK_MS) : (TEST_FAST ? 1200 : 4000);
function testRnd(handNumber, matchSeq) {
  const seed = Number(process.env.DOMINO_TEST_SEED);
  if (!Number.isFinite(seed) || !process.env.DOMINO_TEST_SEED) return null;
  let a = (seed + handNumber * 1000 + (matchSeq || 1)) >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const PROFANITY = ['puta','puto','mierda','coño','cono','pinga','carajo','joder','cabron','cabrón','maricon','maricón','negro de mierda','mono','sudaca','gilipollas','hijo de puta','hdp','verga','culo','pajero','singao','singa','comemierda','imbecil','imbécil','idiota','estupido','estúpido','maldito','perra','zorra','bastardo','chinga','pendejo','culero','nazi','kkk'];

function censor(text) { return censorText(text, 300); }
function censorText(text, max) {
  let out = String(text || '').slice(0, max || 300);
  for (const w of PROFANITY) {
    const re = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    out = out.replace(re, (m) => '*'.repeat(Math.max(3, m.length)));
  }
  return out;
}

const rooms = new Map();
let nextPlayerId = 1;

// ---------- Conectados, retos libres y reto directo ----------
// Renier (2026-12-25): ver quién está conectado (número y nombres),
// ver los retos libres esperando jugar y retar directo a un
// conectado libre. Solo viaja el nombre de jugador y su estado:
// nunca pid, token, foto ni dato personal. Las salas con código
// siguen privadas: solo se lista una sala si su anfitrión la
// publica como reto libre, y se entra por un identificador opaco,
// sin exponer el código de la sala.
const presence = new Map(); // identidad interna -> presencia
const pendingChallenges = new Map();
// Nueva partida aleatoria (Renier, 2026-12-31, corrigiendo el
// panel del -80): «Terminas, tocas nueva partida y tu reto le
// sale aleatorio a otro jugador que esté libre; y si este jugador
// no acepta, tu reto seguirá saliendo a otros jugadores libres
// hasta que alguien acepte». Búsqueda en cadena por jugador:
// un reto cada vez, sin repetir a quien ya dijo que no (o no
// respondió), y si ahora no hay nadie libre la búsqueda espera
// y sale sola en cuanto entre alguien libre.
const randomChallengeSearches = new Map(); // clave -> búsqueda
let wakingRandomChallenges = false;
const pendingPartnerInvites = new Map();
let lastPresenceSignature = '';
function presenceKeyFor(msg, player, ws) {
  const pid = sanitizePid(msg && msg.pid) || (player && player.pid) || null;
  if (pid) return 'pid:' + pid;
  const token = (msg && msg.token) || (player && player.token) || null;
  if (token) return 'tok:' + String(token).slice(0, 80);
  if (!ws._presenceKey) ws._presenceKey = 'ws:' + Math.random().toString(36).slice(2, 12);
  return ws._presenceKey;
}
function registerPresence(ws, msg, player, room) {
  if (!ws) return null;
  const key = presenceKeyFor(msg || {}, player, ws);
  let entry = presence.get(key);
  if (!entry) {
    entry = { key, id: 'u' + Math.random().toString(36).slice(2, 12), name: '', pid: null, token: null, avatar: null, pullaBackup: null, ws: null, roomCode: null, playerId: null, home: true };
    presence.set(key, entry);
  }
  const rawName = (player && player.name) || (msg && msg.name) || entry.name || '';
  entry.name = censor(rawName).trim().slice(0, 20);
  entry.pid = sanitizePid(msg && msg.pid) || (player && player.pid) || entry.pid;
  entry.token = (msg && msg.token) || (player && player.token) || entry.token;
  if (msg && msg.avatar !== undefined) entry.avatar = validAvatar(msg.avatar);
  else if (player && player.avatar !== undefined) entry.avatar = validAvatar(player.avatar);
  if (msg && msg.pullaBackup) entry.pullaBackup = msg.pullaBackup;
  entry.ws = ws;
  ws._presenceKey = key;
  if (room && player) { entry.roomCode = room.code; entry.playerId = player.id; entry.home = false; }
  else if (msg && msg.type === 'hello') { entry.roomCode = null; entry.playerId = null; entry.home = true; }
  return entry;
}
function presenceEntryForWs(ws) {
  return ws && ws._presenceKey ? presence.get(ws._presenceKey) || null : null;
}
function clearPresenceRoom(ws) {
  const entry = presenceEntryForWs(ws);
  if (entry && entry.ws === ws) { entry.roomCode = null; entry.playerId = null; entry.home = true; }
  return entry;
}
function identityKeyOfPlayer(p) {
  if (p.pid) return 'pid:' + p.pid;
  if (p.token) return 'tok:' + String(p.token).slice(0, 80);
  return 'player:' + p.id;
}
function connectedSnapshot() {
  const byKey = new Map();
  const busy = new Set();
  for (const ch of pendingChallenges.values()) { busy.add(ch.fromKey); busy.add(ch.toKey); }
  for (const inv of pendingPartnerInvites.values()) { busy.add(inv.fromKey); busy.add(inv.toKey); }
  for (const entry of presence.values()) {
    if (!entry.name || !entry.ws || entry.ws.readyState !== 1) continue;
    byKey.set(entry.key, { key: entry.key, id: entry.id, name: entry.name, pid: entry.pid || null, status: 'libre', busy: busy.has(entry.key), retable: true, entry, player: null, room: null });
  }
  // Quien está sentado en una sala manda sobre su presencia en la
  // sala general (otra pestaña, reconexión): no sale «libre» si
  // está en sala o en partida, y no se le puede retar.
  for (const room of rooms.values()) {
    for (const p of room.players.values()) {
      if (p.bot || !p.connected || !p.ws || p.ws.readyState !== 1 || !p.name) continue;
      const key = identityKeyOfPlayer(p);
      const prev = byKey.get(key);
      const entry = prev ? prev.entry : (presence.get(key) || null);
      byKey.set(key, {
        key,
        id: entry ? entry.id : (p.presenceId || (p.presenceId = 'u' + Math.random().toString(36).slice(2, 12))),
        name: p.name, pid: p.pid || (entry && entry.pid) || null,
        status: p.watching && (p.seat === null || p.seat === undefined) ? 'mirando'
          : ACTIVE_PHASES.includes(room.phase) && !p.tasajoFree ? 'partida' : 'sala',
        // Retar siempre (Renier, 2026-12-30): jugaron una partida
        // por reto, quisieron otra y no salía la opción, porque
        // quien se quedaba en la mesa terminada (o en la sala de
        // espera) salía «en sala» y sin botón. En espera o con la
        // partida terminada se puede retar: el aviso le llega ahí
        // mismo y, si acepta, sale de la sala vieja a la nueva.
        // En partida en curso o mirando, no.
        retable: !(p.watching && (p.seat === null || p.seat === undefined))
          && (!ACTIVE_PHASES.includes(room.phase) || !!p.tasajoFree),
        busy: busy.has(key), entry, player: p, room,
      });
    }
  }
  const order = { libre: 0, sala: 1, mirando: 2, partida: 3 };
  return [...byKey.values()].sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));
}
function openChallengesSnapshot() {
  const out = [];
  for (const room of rooms.values()) {
    if (!room.settings.publicChallenge || room.phase !== 'lobby') continue;
    const capacity = seatCapacity(room);
    const seated = seatedPlayers(room);
    const freeSeats = capacity - seated.length - [...pendingPartnerInvites.values()].filter((inv) => inv.roomCode === room.code).length;
    const seatedHumans = seated.filter((p) => !p.bot && p.connected && p.ws && p.ws.readyState === 1);
    if (freeSeats <= 0 || !seatedHumans.length) continue;
    const host = room.players.get(room.hostId);
    if (!host || host.bot || !host.connected || !host.ws || host.ws.readyState !== 1) continue;
    const creator = host.name;
    out.push({
      id: room.publicId, creator, mode: room.settings.mode,
      target: room.settings.mode === 'tasajo' ? null : room.settings.target,
      pace: room.settings.pace, campeones: !!room.settings.campeones,
      players: room.settings.players, seated: seatedHumans.length,
      capacity, freeSeats, createdAt: room.createdAt,
    });
  }
  return out.sort((a, b) => a.createdAt - b.createdAt);
}
// Espectadores (Renier, 2026-12-28: «Que uno pueda entrar a ver una
// partida que se este jugando» y «Recuerda que ésto es también para
// la mesa de los campeones»): en la sala general se listan las
// partidas en curso de las salas que nacieron como reto libre
// público y también las de la Mesa de los Campeones aunque no sean
// reto libre, con botón «👁️ Ver partida». Las demás salas por código
// siguen privadas y no se listan: quien tenga el código ya podía
// entrar a la grada como siempre. Solo viajan nombres, modalidad,
// marcador y cuántos miran: nunca el código ni manos de nadie.
const SPECTATOR_MAX = 30;
function spectatorsOf(room) {
  return [...room.players.values()].filter((p) => !p.bot && p.watching
    && (p.seat === null || p.seat === undefined) && p.connected && p.ws && p.ws.readyState === 1);
}
function isMatchParticipant(room, p) {
  if (!p || p.bot) return false;
  if (p.seat !== null && p.seat !== undefined) return true;
  if (p.freedSeat !== null && p.freedSeat !== undefined) return true;
  const m = room && room.match;
  return !!(m && Array.isArray(m.participants) && m.participants.some((x) => x && x.id === p.id));
}
function liveMatchesSnapshot() {
  const out = [];
  for (const room of rooms.values()) {
    if (!(room.settings.publicChallenge || room.settings.campeones) || !ACTIVE_PHASES.includes(room.phase)) continue;
    const seated = seatedPlayers(room);
    const seatedHumans = seated.filter((p) => !p.bot && p.connected && p.ws && p.ws.readyState === 1);
    if (!seated.length || !seatedHumans.length) continue;
    const host = room.players.get(room.hostId);
    out.push({
      id: room.publicId, creator: host && !host.bot ? host.name : seatedHumans[0].name,
      mode: room.settings.mode,
      target: room.settings.mode === 'tasajo' ? null : room.settings.target,
      pace: room.settings.pace, campeones: !!room.settings.campeones,
      phase: room.phase,
      players: seated.map((p) => p.name),
      spectators: spectatorsOf(room).length,
      campeonesThrone: room.settings.campeones && room.campeonesState && room.campeonesState.throne
        ? { names: room.campeonesState.throne.names.slice(), streak: room.campeonesState.throne.streak } : null,
      campeonesQueue: room.settings.campeones ? campeonesQueue(room).length : 0,
      createdAt: room.createdAt,
    });
  }
  return out.sort((a, b) => a.createdAt - b.createdAt);
}
// Mesa de los Campeones completa (Renier, 2026-12-28, ideas que
// trajo en foto): racha de victorias del que defiende el trono,
// Reyes de la mesa (la pareja que más aguantó), marcador de
// campeones (historial de parejas que han dominado), cola de
// retadores esperando entrar y espectadores en directo con
// reacciones y aplausos. Frase de la mesa: «Aquí no basta con
// ganar una partida… ¡hay que defender el trono! 👑»
// El trono y la cola viven en la sala; el historial y los Reyes
// se guardan en disco (data/campeones.json) como las barajas de
// frases. Límite honesto: en Render Free el disco es efímero al
// redesplegar y el historial vuelve a empezar. Las máquinas no
// entran al marcador ni a Reyes (como el ranking); la racha de
// la mesa sí se muestra aunque defienda una máquina.
const CAMPEONES_FRASE = i18nMsg('k0903');
const CAMPEONES_REACCIONES = {
  aplauso: i18nMsg('k0904'),
  fuego: i18nMsg('k0905'),
  asombro: i18nMsg('k0906'),
  fiesta: i18nMsg('k0907'),
  trono: i18nMsg('k0297'),
};
const CAMPEONES_FILE = process.env.DOMINO_CAMPEONES_FILE || path.join(__dirname, 'data', 'campeones.json');
let campeonesHistory = [];
let campeonesArchive = [];
function sanitizeCampeonesEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const names = (Array.isArray(raw.names) ? raw.names : []).map((n) => String(n || '').slice(0, 20)).filter(Boolean).slice(0, 2);
  const streak = Math.max(0, Math.min(9999, Math.floor(Number(raw.streak) || 0)));
  if (!names.length || streak < 1) return null;
  return { names, streak, at: Number(raw.at) || null };
}
function sanitizeCampeonesArchiveEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
  const names = (v) => (Array.isArray(v) ? v : []).map((n) => String(n || '').slice(0, 20)).filter(Boolean).slice(0, 4);
  const players = names(raw.players);
  if (!id || !players.length) return null;
  const num = (v, max) => Math.min(max || 1000000, Math.max(0, Math.floor(Number(v) || 0)));
  const scores = {};
  if (raw.scores && typeof raw.scores === 'object') {
    for (const [k, v] of Object.entries(raw.scores).slice(0, 4)) if (/^\d+$/.test(k)) scores[k] = num(v);
  }
  return {
    id, at: Number(raw.at) || null, mode: ['parejas', '1v1', 'solo'].includes(raw.mode) ? raw.mode : 'parejas',
    players, winnerNames: names(raw.winnerNames), scores,
    durationMs: num(raw.durationMs, 86400000), hands: num(raw.hands, 1000),
    streak: num(raw.streak, 9999), legendaryScore: num(raw.legendaryScore, 1000),
    reasons: (Array.isArray(raw.reasons) ? raw.reasons : []).map((r) => (r && typeof r === 'object' && /^k\d+$/.test(r.__i18n || '') ? { __i18n: r.__i18n, params: r.params && typeof r.params === 'object' ? r.params : {} } : String(r).slice(0, 60))).slice(0, 5),
    jugada: raw.jugada && typeof raw.jugada === 'object'
      ? { name: String(raw.jugada.name || '').slice(0, 20), points: num(raw.jugada.points), hand: num(raw.jugada.hand, 1000), capicua: !!raw.jugada.capicua }
      : null,
    replay: sanitizeReplay(raw.replay),
  };
}
function loadCampeonesHistory() {
  try {
    const data = JSON.parse(fs.readFileSync(CAMPEONES_FILE, 'utf8'));
    const hist = Array.isArray(data) ? data : data.history;
    campeonesHistory = (Array.isArray(hist) ? hist : []).map(sanitizeCampeonesEntry).filter(Boolean).slice(-50);
    campeonesArchive = (Array.isArray(data && data.archive) ? data.archive : [])
      .map(sanitizeCampeonesArchiveEntry).filter(Boolean).slice(-30);
  } catch (e) { campeonesHistory = []; campeonesArchive = []; }
}
function saveCampeonesHistory() {
  try {
    fs.mkdirSync(path.dirname(CAMPEONES_FILE), { recursive: true });
    const tmp = CAMPEONES_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ history: campeonesHistory.slice(-50), archive: campeonesArchive.slice(-30) }));
    fs.renameSync(tmp, CAMPEONES_FILE);
  } catch (e) { /* disco no disponible: el historial sigue en memoria */ }
}
loadCampeonesHistory();
function campeonesState(room) {
  if (!room.campeonesState) room.campeonesState = { throne: null, queue: [] };
  return room.campeonesState;
}
// Cola de retadores: solo humanos conectados sin asiento, en el
// orden en que se apuntaron; quien se sienta, se desconecta o sale
// de la sala deja de estar en la cola sin tocar nada.
function campeonesQueue(room) {
  const st = campeonesState(room);
  const seen = new Set();
  st.queue = st.queue.filter((id) => {
    if (seen.has(id)) return false;
    seen.add(id);
    const p = room.players.get(id);
    return !!(p && !p.bot && (p.seat === null || p.seat === undefined) && p.connected && p.ws && p.ws.readyState === 1);
  });
  return st.queue.map((id) => room.players.get(id));
}
function campeonesReyes() {
  let best = null;
  for (const h of campeonesHistory) if (!best || h.streak > best.streak) best = h;
  for (const room of rooms.values()) {
    const t = room.campeonesState && room.campeonesState.throne;
    if (t && t.human && (!best || t.streak > best.streak)) best = { names: t.names, streak: t.streak, at: t.since };
  }
  return best ? { names: best.names.slice(), streak: best.streak } : null;
}
function campeonesArchiveMeta(e) {
  const { replay, ...rest } = e;
  return { ...rest, hasReplay: !!replay };
}
function campeonesJugadaDelDia() {
  const conJugada = campeonesArchive.filter((e) => e.jugada && e.jugada.points > 0);
  if (!conJugada.length) return null;
  const hoy = canaryDateStr(Date.now());
  const deHoy = conJugada.filter((e) => e.at && canaryDateStr(e.at) === hoy);
  const pool = deHoy.length ? deHoy : conJugada.slice(-10);
  const best = pool.reduce((b, e) => (e.jugada.points > (b ? b.jugada.points : -1) ? e : b), null);
  return best ? { ...best.jugada, matchId: best.id, winnerNames: best.winnerNames.slice(), deHoy: !!deHoy.length } : null;
}
function campeonesArchivoPayload(forPlayer) {
  const w = forPlayer && !forPlayer.bot ? walletOf(forPlayer) : null;
  return {
    legendarias: campeonesArchive.filter((e) => e.legendaryScore > 0)
      .slice().sort((a, b) => b.legendaryScore - a.legendaryScore || (b.at || 0) - (a.at || 0))
      .slice(0, 5).map(campeonesArchiveMeta),
    ultimas: campeonesArchive.slice(-5).reverse().map(campeonesArchiveMeta),
    jugadaDelDia: campeonesJugadaDelDia(),
    favoritas: w ? ensureCampeonesFavoritas(w).slice() : [],
  };
}
function campeonesPayload(room, forPlayer) {
  const st = campeonesState(room);
  const queue = campeonesQueue(room);
  return {
    archivo: campeonesArchivoPayload(forPlayer),
    frase: CAMPEONES_FRASE,
    throne: st.throne ? { names: st.throne.names.slice(), streak: st.throne.streak } : null,
    reyes: campeonesReyes(),
    history: campeonesHistory.slice(-10).reverse().map((h) => ({ names: h.names.slice(), streak: h.streak })),
    queue: queue.map((p) => ({ id: p.id, name: p.name })),
    youQueued: !!(forPlayer && queue.some((p) => p.id === forPlayer.id)),
    youSeated: !!(forPlayer && forPlayer.seat !== null && forPlayer.seat !== undefined),
  };
}
// Al terminar un partido de Campeones: si defiende el mismo bando,
// la racha sube; si cae, su reinado pasa al marcador y el nuevo
// campeón empieza su racha en 1. Una sola vez por partido.
function recordCampeonesWin(room, marks) {
  if (!room.settings.campeones || !room.match || room.match.campeonesCounted) return null;
  room.match.campeonesCounted = true;
  const sides = G.sidesOf(room.settings.mode, seatCountFor(room.settings.mode));
  const winSeats = sides[marks.winnerSide] || [];
  const names = winSeats.map((s) => (marks.names && marks.names[s]) || i18nMsg('k0009'));
  const human = winSeats.some((s) => { const p = participantAtSeat(room, s); return p && !p.bot; });
  const key = names.slice().sort().join(' + ');
  const st = campeonesState(room);
  if (st.throne && st.throne.key === key) {
    st.throne.streak += 1;
    st.throne.human = st.throne.human || human;
  } else {
    if (st.throne && st.throne.human && st.throne.streak >= 1) {
      campeonesHistory.push({ names: st.throne.names.slice(), streak: st.throne.streak, at: Date.now() });
      campeonesHistory = campeonesHistory.slice(-50);
      saveCampeonesHistory();
    }
    st.throne = { key, names, streak: 1, human, since: Date.now() };
  }
  marks.campeones = { throne: { names: st.throne.names.slice(), streak: st.throne.streak }, frase: CAMPEONES_FRASE };
  archiveCampeonesMatch(room, marks, st.throne);
  return st.throne;
}
// Archivo de Partidas de Campeones (Renier, 2026-12-28): cada
// partido terminado queda guardado con quién ganó, puntuación,
// duración y jugadores, y su grabación pa' reproducirlo. Las
// legendarias se marcan solas por lo que pasó en la mesa:
// pollona, zapato, Culillo, defender el trono 3+ veces o ganar
// por 10 tantos o menos. La jugada del día sale de la mano con
// más tantos de hoy (si hoy no hubo, de las últimas partidas).
function archiveCampeonesMatch(room, marks, throne) {
  const sides = G.sidesOf(room.settings.mode, seatCountFor(room.settings.mode));
  const scores = marks.sideScores || {};
  const winScore = Number(scores[marks.winnerSide]) || 0;
  const otherScores = Object.entries(scores).filter(([k]) => String(k) !== String(marks.winnerSide)).map(([, v]) => Number(v) || 0);
  const diff = winScore - Math.max(0, ...otherScores);
  let legendaryScore = 0;
  const reasons = [];
  if (marks.pollonaSides && marks.pollonaSides.length) { legendaryScore += 50; reasons.push(i18nMsg('k0909')); }
  if (marks.zapatoSides && marks.zapatoSides.length) { legendaryScore += 40; reasons.push(i18nMsg('k0910')); }
  if (marks.culillo) { legendaryScore += 45; reasons.push(i18nMsg('k0911')); }
  if (throne && throne.streak >= 3) { legendaryScore += 10 * throne.streak; reasons.push(i18nMsg('k0912',{p0:(throne.streak)})); }
  if (diff >= 0 && diff <= 10 && !marks.abandon) { legendaryScore += 25; reasons.push(i18nMsg('k0913',{p0:(diff)})); }
  const best = marks.summary && marks.summary.bestHand;
  const entry = sanitizeCampeonesArchiveEntry({
    id: marks.matchId || ('camp-' + Date.now()),
    at: Date.now(), mode: room.settings.mode,
    players: (marks.names || []).slice(),
    winnerNames: (sides[marks.winnerSide] || []).map((seat) => (marks.names || [])[seat] || i18nMsg('k0009')),
    scores,
    durationMs: room.match && room.match.startedAt ? Date.now() - room.match.startedAt : 0,
    hands: marks.summary ? marks.summary.handsPlayed : 0,
    streak: throne ? throne.streak : 0,
    legendaryScore, reasons,
    jugada: best ? {
      name: (marks.names || [])[best.winnerSeat] || i18nMsg('k0009'),
      points: best.points, hand: best.hand,
      capicua: !!(room.match && room.match.handHistory && room.match.handHistory.some((h) => h.hand === best.hand && h.capicua)),
    } : null,
    replay: marks.replay || null,
  });
  if (!entry) return null;
  campeonesArchive = campeonesArchive.filter((e) => e.id !== entry.id);
  campeonesArchive.push(entry);
  campeonesArchive = campeonesArchive.slice(-30);
  saveCampeonesHistory();
  return entry;
}
// Partida favorita: cada jugador guarda las suyas en su cartera
// (respaldo, código y unificar, como el resto de su jugador).
function ensureCampeonesFavoritas(w) {
  if (!w) return [];
  const seen = new Set();
  w.campeonesFavoritas = (Array.isArray(w.campeonesFavoritas) ? w.campeonesFavoritas : [])
    .map((id) => String(id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80))
    .filter((id) => id && !seen.has(id) && seen.add(id)).slice(0, 30);
  return w.campeonesFavoritas;
}
// Sentar retadores de la cola en los asientos libres (en orden,
// sin robar asientos reservados pa' un compañero invitado). Si un
// asiento de perdedor lo ocupa una máquina y hay retador esperando,
// la máquina le deja el sitio: la cola es pa' la gente.
function seatCampeonesChallengers(room) {
  if (!room.settings.campeones || room.phase !== 'lobby') return 0;
  let seated = 0;
  for (const p of campeonesQueue(room)) {
    const n = seatCapacity(room);
    let seat = -1;
    for (let s = 0; s < n; s++) {
      if (!playerAtSeat(room, s) && !pendingPartnerForSeat(room.code, s)) { seat = s; break; }
    }
    if (seat < 0) {
      for (let s = 0; s < n; s++) {
        const occ = playerAtSeat(room, s);
        if (occ && occ.bot && !pendingPartnerForSeat(room.code, s)) { room.players.delete(occ.id); seat = s; break; }
      }
    }
    if (seat < 0) break;
    p.seat = seat; p.watching = false; seated += 1;
  }
  if (seated) campeonesQueue(room);
  return seated;
}
function sendToPresence(entry, obj) {
  if (entry && entry.ws && entry.ws.readyState === 1) {
    try { entry.ws.send(JSON.stringify(obj)); } catch (e) { /* socket cerrado */ }
  }
}
function pendingChallengeFor(key) {
  for (const ch of pendingChallenges.values()) if (ch.fromKey === key || ch.toKey === key) return ch;
  return null;
}
// Retable: libre en la sala general, o sentado en una sala de
// espera / con la partida ya terminada. Nunca en partida en curso
// ni mirando. Así retar a un amigo sale siempre, también pa' la
// otra partida tras jugar una por reto (Renier, 2026-12-30).
function challengeable(x) {
  return !!(x && (x.status === 'libre' || x.retable));
}
// Al aceptar un reto, quien estaba en una sala vieja (espera o
// partida terminada) sale de ella: si no, la sala vieja le seguiría
// mandando su estado encima de la nueva y saldría «en sala» pa'
// siempre. La partida en curso no se toca (ahí no se puede retar).
function sacarDeSalasViejas(entry) {
  if (!entry) return;
  for (const room of [...rooms.values()]) {
    let changed = false;
    for (const p of [...room.players.values()]) {
      if (p.bot) continue;
      const mine = (entry.pid && p.pid === entry.pid) || (entry.ws && p.ws === entry.ws);
      if (!mine) continue;
      const enCurso = ACTIVE_PHASES.includes(room.phase) && p.seat !== null && p.seat !== undefined && !p.tasajoFree;
      if (enCurso && p.connected) continue;
      room.players.delete(p.id);
      changed = true;
      if (room.hostId === p.id) {
        const next = [...room.players.values()].find((x) => !x.bot && !x.watching);
        if (next) room.hostId = next.id;
      }
    }
    if (!changed) continue;
    if (![...room.players.values()].some((p) => !p.bot && !p.watching)) deleteRoom(room);
    else pushState(room);
  }
}
function finishChallenge(ch, notice) {
  if (!pendingChallenges.has(ch.id)) return;
  clearTimeout(ch.timer);
  pendingChallenges.delete(ch.id);
  // Cadena de Nueva partida: si este reto era de una búsqueda
  // aleatoria y no se aceptó, el reto sigue a otro jugador libre.
  // También la búsqueda del que lo recibió (si él también tocó
  // Nueva partida) sigue a otro, sin volver a quien rechazó.
  for (const key of [ch.fromKey, ch.toKey]) {
    const search = randomChallengeSearches.get(key);
    if (search && search.currentId === ch.id) {
      search.currentId = null;
      search.tried.add(key === ch.fromKey ? ch.toKey : ch.fromKey);
      const t = setTimeout(() => { advanceRandomChallenge(search); broadcastPresence(true); }, 10);
      if (t.unref) t.unref();
    }
  }
  const from = presence.get(ch.fromKey);
  const to = presence.get(ch.toKey);
  if (notice && notice.from) sendToPresence(from, { type: 'challengeNotice', id: ch.id, text: notice.from });
  if (notice && notice.to) sendToPresence(to, { type: 'challengeNotice', id: ch.id, text: notice.to });
  sendToPresence(from, { type: 'challengeDone', id: ch.id });
  sendToPresence(to, { type: 'challengeDone', id: ch.id });
}
function expireInvalidChallenges() {
  if (!pendingChallenges.size) return;
  const snap = new Map(connectedSnapshot().map((x) => [x.key, x]));
  for (const ch of [...pendingChallenges.values()]) {
    const from = snap.get(ch.fromKey);
    const to = snap.get(ch.toKey);
    if (!challengeable(from) || !challengeable(to)) {
      finishChallenge(ch, {
        from: i18nMsg('k0914',{p0:(ch.toName)}),
        to: i18nMsg('k0915',{p0:(ch.fromName)}),
      });
    }
  }
}
function broadcastPresence(force) {
  // Una búsqueda de Nueva partida esperando gente libre despierta
  // con cualquier cambio de presencia (alguien entra, termina su
  // partida, se libera…): el reto le sale solo, sin recargar.
  wakeRandomChallenges();
  // Solo la sala general pinta conectados/retos: si nadie está
  // ahí y no hay reto esperando, no se gasta mesa en calcularlo.
  // Excepción (elegir compañero, 2026-12-28): quien está sentado
  // en una sala Dos Pa' Dos en espera también recibe la lista de
  // conectados libres pa' invitar a su compañero de enfrente.
  const recipients = [...presence.values()].filter((e) => {
    if (!e.ws || e.ws.readyState !== 1) return false;
    if (e.home) return true;
    const r = e.roomCode ? rooms.get(e.roomCode) : null;
    const pl = r && e.playerId ? r.players.get(e.playerId) : null;
    return !!(r && r.phase === 'lobby' && r.settings.mode === 'parejas' && pl && !pl.bot && pl.seat !== null && pl.seat !== undefined);
  });
  if (!recipients.length && !pendingChallenges.size && !pendingPartnerInvites.size) return;
  expireInvalidChallenges();
  expireInvalidPartnerInvites();
  if (!recipients.length) return;
  const connected = connectedSnapshot();
  const challenges = openChallengesSnapshot();
  const liveMatches = liveMatchesSnapshot();
  const signature = JSON.stringify([
    connected.map((x) => {const ow=x.pid?wallets.get(x.pid):null;return [x.id,x.name,x.status,x.busy,!!x.retable,esSocioFundador(x.name),ow?cosmeticoEquipado(ow,'insignia'):null,ow?cosmeticoEquipado(ow,'placa'):null];}),
    challenges.map((x) => [x.id, x.creator, x.mode, x.target, x.pace, x.campeones, x.players, x.seated, x.capacity, x.freeSeats]),
    liveMatches.map((x) => [x.id, x.creator, x.mode, x.target, x.pace, x.campeones, x.phase, x.players, x.spectators, x.campeonesThrone, x.campeonesQueue]),
  ]);
  if (!force && signature === lastPresenceSignature) return;
  lastPresenceSignature = signature;
  for (const entry of recipients) {
    const mine = connected.find((x) => x.key === entry.key);
    const iAmFree = !!(challengeable(mine) && entry.name);
    const myWallet = entry.pid ? wallets.get(entry.pid) || null : null;
    // Elegir compañero: puedo invitar si estoy sentado en Dos Pa'
    // Dos en espera, mi asiento de enfrente está libre y no tengo
    // ya una invitación esperando respuesta.
    const myRoom = entry.roomCode ? rooms.get(entry.roomCode) : null;
    const myPlayer = myRoom && entry.playerId ? myRoom.players.get(entry.playerId) : null;
    const iCanInvitePartner = !!(myRoom && myRoom.phase === 'lobby' && myRoom.settings.mode === 'parejas'
      && myPlayer && !myPlayer.bot && myPlayer.seat !== null && myPlayer.seat !== undefined
      && !(playerAtSeat(myRoom, partnerSeatOf(myPlayer.seat)) && !playerAtSeat(myRoom, partnerSeatOf(myPlayer.seat)).bot) && !pendingPartnerFor(entry.key));
    sendToPresence(entry, {
      type: 'presence', build: BUILD,
      connected: connected.map((x) => {
        const otherWallet = x.pid ? wallets.get(x.pid) || null : null;
        return {
          id: x.id, name: x.name, status: x.status, busy: !!x.busy,
          // Insignia Socio Fundador en conectados de la sala general.
          socioFundador: esSocioFundador(x.name), badge: otherWallet?cosmeticoEquipado(otherWallet,'insignia'):null, plate: otherWallet?cosmeticoEquipado(otherWallet,'placa'):null,
          me: x.key === entry.key,
          canChallenge: iAmFree && x.key !== entry.key && challengeable(x) && !x.busy && !pendingChallengeFor(entry.key),
          // Compañero elegible: conectado libre, sin invitación ni
          // reto esperando, y sin bloqueo en ningún sentido. Las
          // máquinas nunca salen en conectados, así que nunca se
          // pueden elegir de compañero por esta vía.
          canPartner: iCanInvitePartner && x.key !== entry.key && x.status === 'libre' && !x.busy
            && !partnerBlockedBetween(entry.pid, x.pid),
          // Amistades: solo el id público opaco y mi estado con esa
          // persona; nunca su pid, su token ni su foto.
          friendId: otherWallet ? ensurePublicId(otherWallet) : null,
          friendState: x.key === entry.key ? 'yo' : friendStateFor(myWallet, x.pid, otherWallet ? ensurePublicId(otherWallet) : null, x.name),
        };
      }),
      challenges,
      liveMatches,
      friends: myWallet ? friendsPayload(myWallet, connected) : { list: [], requests: [], sent: [], blocked: [] },
    });
  }
}
// Reto a un amigo con sala configurada (Renier, 2026-12-29):
// «Cuando Retas a un Amigo que te de la opción de configurar la
// sala, a 1 contra 1, tantos, expréss o demás, libre o a 1
// partida o de 3 a ganar 2». El que reta elige modalidad, tantos,
// ritmo, serie (y jugadores en Quincena/Longana) antes de enviar;
// el invitado ve esa configuración en la invitación y, si acepta,
// la sala nace ya así. Mismas reglas fijas de cada modalidad que
// en la sala de espera: Tasajo Exprés sin tantos ni serie,
// Quincena 1 minuto a 150/200 sin serie, Longana a 100.
function normalizeChallengeSettings(input) {
  const src = (input && typeof input === 'object') ? input : {};
  const mode = ['parejas', '1v1', 'solo', 'tasajo', 'quincena', 'longana'].includes(src.mode) ? src.mode : '1v1';
  const target = mode === 'longana' ? 100
    : mode === 'quincena' ? ([150, 200].includes(Number(src.target)) ? Number(src.target) : 150)
    : ([100, 150, 200].includes(Number(src.target)) ? Number(src.target) : 150);
  const pace = mode === 'tasajo' ? 'expres' : mode === 'quincena' ? 'minuto' : (src.pace === 'expres' ? 'expres' : 'clasica');
  const serie = ['uno', 'mejor3'].includes(src.serie) && mode !== 'tasajo' && mode !== 'quincena' ? src.serie : 'libre';
  const players = (mode === 'quincena' || mode === 'longana')
    ? ([2, 3, 4].includes(Number(src.players)) ? Number(src.players) : 2) : 2;
  return { mode, target, pace, serie, players };
}
function sendRandomChallengeStatus(search) {
  const entry = presence.get(search.key);
  if (!entry) return;
  const statusKey = (search.currentId ? 'sent' : 'waiting') + ':' + (search.currentToName || '');
  if (search.lastStatusKey === statusKey) return;
  search.lastStatusKey = statusKey;
  sendToPresence(entry, {
    type: 'randomChallengeStatus', active: true,
    state: search.currentId ? 'sent' : 'waiting',
    toName: search.currentToName || '', settings: search.settings,
  });
}
function cancelRandomChallenge(key, notify) {
  const search = randomChallengeSearches.get(key);
  if (!search) return false;
  randomChallengeSearches.delete(key);
  if (search.currentId) {
    const ch = pendingChallenges.get(search.currentId);
    // Solo se retira el reto si lo propuso esta búsqueda; si era
    // el reto entrante de otro buscador, ese otro sigue su cadena
    // por finishChallenge al resolverse.
    if (ch && ch.fromKey === key) finishChallenge(ch, null);
  }
  if (notify) {
    const entry = presence.get(key);
    if (entry) sendToPresence(entry, { type: 'randomChallengeStatus', active: false, state: 'off', toName: '', settings: search.settings });
  }
  return true;
}
function advanceRandomChallenge(search) {
  if (!search || randomChallengeSearches.get(search.key) !== search) return;
  if (search.currentId && pendingChallenges.has(search.currentId)) return;
  search.currentId = null; search.currentToName = '';
  const entry = presence.get(search.key);
  const snap = connectedSnapshot();
  const from = snap.find((x) => x.key === search.key);
  // Quien busca ya no está libre (entró en partida, se fue o se
  // desconectó): la búsqueda se apaga sola.
  if (!entry || !entry.ws || entry.ws.readyState !== 1 || !challengeable(from)) {
    cancelRandomChallenge(search.key, true);
    return;
  }
  // Con otro reto esperando respuesta (manual o entrante) no se
  // manda el aleatorio encima: al resolverse, la cadena sigue.
  if (pendingChallengeFor(search.key) || pendingPartnerFor(search.key)) {
    sendRandomChallengeStatus(search);
    return;
  }
  const candidates = snap.filter((x) => x.key !== search.key
    && challengeable(x) && !x.busy
    && !pendingChallengeFor(x.key) && !pendingPartnerFor(x.key)
    && !search.tried.has(x.key)
    && !partnerBlockedBetween(from.pid, x.pid)
    && x.entry && x.entry.ws && x.entry.ws.readyState === 1);
  if (!candidates.length) {
    // Nadie libre ahora (o ya dijeron que no todos los de ahora):
    // la búsqueda queda esperando y despierta al entrar alguien.
    sendRandomChallengeStatus(search);
    return;
  }
  const target = candidates[Math.floor(Math.random() * candidates.length)];
  const ch = {
    id: 'r' + Math.random().toString(36).slice(2, 12),
    fromKey: search.key, toKey: target.key,
    fromName: entry.name, toName: target.name,
    settings: normalizeChallengeSettings(search.settings),
    expiresAt: Date.now() + CHALLENGE_MS, timer: null,
    randomSearchKey: search.key,
  };
  ch.timer = setTimeout(() => {
    finishChallenge(ch, {
      from: i18nCat(ch.toName, i18nMsg('k0920')),
      to: i18nMsg('k0921', { p0: ch.fromName }),
    });
    broadcastPresence(true);
  }, CHALLENGE_MS);
  if (ch.timer.unref) ch.timer.unref();
  pendingChallenges.set(ch.id, ch);
  search.currentId = ch.id;
  search.currentToName = target.name;
  // Si el elegido también buscaba partida, este reto es el suyo:
  // si lo rechaza, su cadena sigue a otro sin volver a este.
  const targetSearch = randomChallengeSearches.get(target.key);
  if (targetSearch && !targetSearch.currentId) {
    targetSearch.currentId = ch.id;
    targetSearch.currentToName = entry.name;
  }
  sendRandomChallengeStatus(search);
  sendToPresence(target.entry, { type: 'challengeInvite', id: ch.id, fromName: ch.fromName, settings: ch.settings, expiresAt: ch.expiresAt, random: true });
}
function wakeRandomChallenges() {
  if (wakingRandomChallenges || !randomChallengeSearches.size) return;
  wakingRandomChallenges = true;
  try {
    for (const search of [...randomChallengeSearches.values()]) {
      if (!search.currentId) advanceRandomChallenge(search);
    }
  } finally { wakingRandomChallenges = false; }
}
function startRandomChallenge(entry, settingsInput) {
  if (!entry || !entry.name) return;
  expireInvalidChallenges();
  const snap = connectedSnapshot();
  const from = snap.find((x) => x.key === entry.key);
  if (!challengeable(from)) { sendToPresence(entry, { type: 'challengeNotice', text: i18nMsg('k0916') }); return; }
  if (pendingChallengeFor(entry.key) || pendingPartnerFor(entry.key)) {
    sendToPresence(entry, { type: 'challengeNotice', text: i18nMsg('k0918') });
    return;
  }
  let search = randomChallengeSearches.get(entry.key);
  if (!search) {
    search = {
      key: entry.key, settings: normalizeChallengeSettings(settingsInput),
      tried: new Set(), currentId: null, currentToName: '', createdAt: Date.now(),
    };
    randomChallengeSearches.set(entry.key, search);
  } else {
    search.settings = normalizeChallengeSettings(settingsInput);
  }
  advanceRandomChallenge(search);
  broadcastPresence(true);
}
function createDirectChallenge(entry, targetId, settingsInput) {
  if (!entry || !entry.name) return;
  expireInvalidChallenges();
  const snap = connectedSnapshot();
  const from = snap.find((x) => x.key === entry.key);
  const target = snap.find((x) => x.id === String(targetId || ''));
  if (!challengeable(from)) { sendToPresence(entry, { type: 'challengeNotice', text: i18nMsg('k0916') }); return; }
  if (!target || target.key === entry.key || !challengeable(target)) { sendToPresence(entry, { type: 'challengeNotice', text: i18nMsg('k0917') }); broadcastPresence(true); return; }
  if (pendingChallengeFor(entry.key) || pendingChallengeFor(target.key) || pendingPartnerFor(entry.key) || pendingPartnerFor(target.key)) {
    sendToPresence(entry, { type: 'challengeNotice', text: i18nMsg('k0918') });
    return;
  }
  // Retar a mano a alguien concreto sustituye a la búsqueda
  // aleatoria que estuviera esperando gente libre.
  cancelRandomChallenge(entry.key, true);
  const targetEntry = target.entry || presence.get(target.key);
  if (!targetEntry || !targetEntry.ws || targetEntry.ws.readyState !== 1) {
    sendToPresence(entry, { type: 'challengeNotice', text: i18nMsg('k0919') });
    broadcastPresence(true);
    return;
  }
  const ch = {
    id: 'r' + Math.random().toString(36).slice(2, 12),
    fromKey: entry.key, toKey: target.key,
    fromName: entry.name, toName: target.name,
    settings: normalizeChallengeSettings(settingsInput),
    expiresAt: Date.now() + CHALLENGE_MS, timer: null,
  };
  ch.timer = setTimeout(() => {
    finishChallenge(ch, {
      from: i18nCat(ch.toName, i18nMsg('k0920')),
      to: i18nMsg('k0921',{p0:(ch.fromName)}),
    });
    broadcastPresence(true);
  }, CHALLENGE_MS);
  if (ch.timer.unref) ch.timer.unref();
  pendingChallenges.set(ch.id, ch);
  sendToPresence(entry, { type: 'challengeSent', id: ch.id, toName: ch.toName, settings: ch.settings, expiresAt: ch.expiresAt });
  sendToPresence(targetEntry, { type: 'challengeInvite', id: ch.id, fromName: ch.fromName, settings: ch.settings, expiresAt: ch.expiresAt });
  broadcastPresence(true);
}
function playerFromPresence(entry, seat) {
  const player = {
    id: 'p' + nextPlayerId++, name: entry.name || i18nMsg('k0009'),
    token: entry.token || ('t' + Math.random().toString(36).slice(2)),
    seat, connected: true, ws: entry.ws, bot: false,
    blocked: new Set(), muted: false, avatar: validAvatar(entry.avatar),
  };
  entry.token = player.token;
  attachWallet(player, { pid: entry.pid, pullaBackup: entry.pullaBackup, avatar: entry.avatar });
  return player;
}
function replyDirectChallenge(entry, challengeId, accept) {
  const ch = pendingChallenges.get(String(challengeId || ''));
  if (!ch || !entry || ch.toKey !== entry.key) return;
  const fromEntry = presence.get(ch.fromKey);
  if (!accept) {
    finishChallenge(ch, { from: i18nCat(ch.toName, i18nMsg('k0922')), to: i18nMsg('k0923',{p0:(ch.fromName)}) });
    broadcastPresence(true);
    return;
  }
  const snap = new Map(connectedSnapshot().map((x) => [x.key, x]));
  const from = snap.get(ch.fromKey);
  const to = snap.get(ch.toKey);
  if (!fromEntry || !challengeable(from) || !challengeable(to)) {
    finishChallenge(ch, { from: i18nMsg('k0924'), to: i18nMsg('k0924') });
    broadcastPresence(true);
    return;
  }
  clearTimeout(ch.timer);
  pendingChallenges.delete(ch.id);
  // Alguien aceptó: las búsquedas aleatorias de los dos se apagan.
  cancelRandomChallenge(ch.fromKey, true);
  cancelRandomChallenge(ch.toKey, true);
  // Quien estaba en la mesa terminada o en una sala de espera sale
  // de ahí pa' sentarse en la sala nueva del reto.
  sacarDeSalasViejas(fromEntry);
  sacarDeSalasViejas(entry);
  const challenger = playerFromPresence(fromEntry, 0);
  const challenged = playerFromPresence(entry, 1);
  const room = newRoom(challenger);
  room.settings = { ...normalizeChallengeSettings(ch.settings), campeones: false, fillBots: false, sinMaquinas: true, publicChallenge: false };
  room.players.set(challenger.id, challenger);
  room.players.set(challenged.id, challenged);
  for (const [e, player] of [[fromEntry, challenger], [entry, challenged]]) {
    e.roomCode = room.code; e.playerId = player.id; e.home = false;
    if (e.ws && e.ws._setDominoContext) e.ws._setDominoContext(player, room);
    send(player, { type: 'joined', code: room.code, token: player.token, id: player.id });
    sendPulla(player);
    sendToPresence(e, { type: 'challengeDone', id: ch.id });
  }
  sendToPresence(fromEntry, { type: 'challengeNotice', text: i18nCat(ch.toName, i18nMsg('k0925')) });
  pushState(room);
  broadcastPresence(true);
}

// ---------- Elegir compañero en Dos Pa' Dos ----------
// Renier (2026-12-28): «Y que se tenga la opción de elegir tú
// compañero jugando por parejas» y «Puedes elegir pareja, y si no
// tienes aleatorio». Sentado en una sala Dos Pa' Dos en espera,
// con el asiento de enfrente libre, puedes invitar a un conectado
// libre (amigo o no: los amigos salen primero en la lista). Si
// acepta, se sienta enfrente de ti: misma pareja. Mientras la
// invitación espera (30 s) ese asiento queda reservado y nadie
// se lo roba; si rechaza o caduca, vuelve a quedar libre. Si no
// eliges a nadie, todo sigue como hasta ahora: tu compañero será
// quien entre a la sala (aleatorio) o una máquina si el anfitrión
// activó rellenar. Bloqueados en cualquier sentido no se pueden
// invitar, y las máquinas nunca salen en conectados.
function partnerSeatOf(seat) { return (Number(seat) + 2) % 4; }
function pendingPartnerFor(key) {
  for (const inv of pendingPartnerInvites.values()) if (inv.fromKey === key || inv.toKey === key) return inv;
  return null;
}
function pendingPartnerForSeat(roomCode, seat) {
  for (const inv of pendingPartnerInvites.values()) if (inv.roomCode === roomCode && inv.toSeat === seat) return inv;
  return null;
}
function partnerBlockedBetween(pidA, pidB) {
  const a = pidA ? wallets.get(pidA) : null;
  const b = pidB ? wallets.get(pidB) : null;
  if (a && b) {
    ensureFriends(a); ensureFriends(b);
    if (findFriendEntry(a.blockedFriends, b.pid, ensurePublicId(b))) return true;
    if (findFriendEntry(b.blockedFriends, a.pid, ensurePublicId(a))) return true;
  }
  return false;
}
function finishPartnerInvite(inv, notice, opts) {
  if (!pendingPartnerInvites.has(inv.id)) return;
  clearTimeout(inv.timer);
  pendingPartnerInvites.delete(inv.id);
  const from = presence.get(inv.fromKey);
  const to = presence.get(inv.toKey);
  if (notice && notice.from) sendToPresence(from, { type: 'partnerNotice', id: inv.id, text: notice.from });
  if (notice && notice.to) sendToPresence(to, { type: 'partnerNotice', id: inv.id, text: notice.to });
  sendToPresence(from, { type: 'partnerDone', id: inv.id });
  sendToPresence(to, { type: 'partnerDone', id: inv.id });
  const room = rooms.get(inv.roomCode);
  if (room && room.phase === 'lobby' && !(opts && opts.noPush)) pushState(room);
}
function cancelPartnerInvitesForRoom(room, text) {
  for (const inv of [...pendingPartnerInvites.values()]) {
    if (inv.roomCode !== room.code) continue;
    finishPartnerInvite(inv, {
      from: text || (i18nMsg('k0926',{p0:(inv.toName)})),
      to: i18nMsg('k0927',{p0:(inv.fromName)}),
    }, { noPush: true });
  }
}
function expireInvalidPartnerInvites() {
  if (!pendingPartnerInvites.size) return;
  const snap = new Map(connectedSnapshot().map((x) => [x.key, x]));
  for (const inv of [...pendingPartnerInvites.values()]) {
    const room = rooms.get(inv.roomCode);
    const fromPlayer = room ? room.players.get(inv.fromPlayerId) : null;
    const occupant = room ? playerAtSeat(room, inv.toSeat) : null;
    const to = snap.get(inv.toKey);
    const valid = !!(room && room.phase === 'lobby' && room.settings.mode === 'parejas'
      && fromPlayer && !fromPlayer.bot && fromPlayer.connected && fromPlayer.seat === inv.fromSeat
      && !(occupant && !occupant.bot)
      && to && to.status === 'libre'
      && !partnerBlockedBetween(fromPlayer.pid, to.pid));
    if (!valid) {
      finishPartnerInvite(inv, {
        from: i18nMsg('k0928',{p0:(inv.toName)}),
        to: i18nMsg('k0927',{p0:(inv.fromName)}),
      });
    }
  }
}
function createPartnerInvite(entry, room, me, targetId) {
  const aviso = (text) => sendToPresence(entry, { type: 'partnerNotice', text });
  if (!entry || !room || !me || me.bot) return;
  if (room.phase !== 'lobby' || room.settings.mode !== 'parejas' || me.seat === null || me.seat === undefined) {
    aviso(i18nMsg('k0929'));
    return;
  }
  const toSeat = partnerSeatOf(me.seat);
  const occupant = playerAtSeat(room, toSeat);
  if (occupant && !occupant.bot) {
    aviso(i18nMsg('k0930',{p0:(occupant.name)}));
    return;
  }
  if (pendingPartnerFor(entry.key) || pendingChallengeFor(entry.key)) {
    aviso(i18nMsg('k0931'));
    return;
  }
  const snap = connectedSnapshot();
  const target = snap.find((x) => x.id === String(targetId || ''));
  if (!target || target.key === entry.key || target.status !== 'libre' || target.busy
    || pendingPartnerFor(target.key) || pendingChallengeFor(target.key)) {
    aviso(i18nMsg('k0932'));
    broadcastPresence(true);
    return;
  }
  const myWallet = me.pid ? wallets.get(me.pid) : null;
  const targetWallet = target.pid ? wallets.get(target.pid) : null;
  if (myWallet && targetWallet) {
    ensureFriends(myWallet);
    if (findFriendEntry(myWallet.blockedFriends, targetWallet.pid, ensurePublicId(targetWallet))) {
      aviso(i18nMsg('k0933',{p0:(target.name)}));
      return;
    }
  }
  if (partnerBlockedBetween(me.pid, target.pid)) {
    aviso(i18nMsg('k0934',{p0:(target.name)}));
    return;
  }
  const targetEntry = target.entry || presence.get(target.key);
  if (!targetEntry || !targetEntry.ws || targetEntry.ws.readyState !== 1) {
    aviso(i18nMsg('k0919'));
    broadcastPresence(true);
    return;
  }
  const inv = {
    id: 'c' + Math.random().toString(36).slice(2, 12),
    fromKey: entry.key, toKey: target.key,
    fromName: me.name, toName: target.name,
    roomCode: room.code, fromPlayerId: me.id,
    fromSeat: me.seat, toSeat,
    expiresAt: Date.now() + PARTNER_MS, timer: null,
  };
  inv.timer = setTimeout(() => {
    finishPartnerInvite(inv, {
      from: i18nCat(inv.toName, i18nMsg('k0935')),
      to: i18nMsg('k0936',{p0:(inv.fromName)}),
    });
    broadcastPresence(true);
  }, PARTNER_MS);
  if (inv.timer.unref) inv.timer.unref();
  pendingPartnerInvites.set(inv.id, inv);
  sendToPresence(entry, { type: 'partnerSent', id: inv.id, toName: inv.toName, expiresAt: inv.expiresAt });
  // Al invitado no le viaja el código de la sala: solo quién lo
  // invita y pa' qué. Si acepta, ya entra como uno más de la mesa.
  sendToPresence(targetEntry, { type: 'partnerInvite', id: inv.id, fromName: inv.fromName, expiresAt: inv.expiresAt });
  pushState(room);
  broadcastPresence(true);
}
function replyPartnerInvite(entry, inviteId, accept) {
  const inv = pendingPartnerInvites.get(String(inviteId || ''));
  if (!inv || !entry || inv.toKey !== entry.key) return;
  if (!accept) {
    finishPartnerInvite(inv, {
      from: i18nCat(inv.toName, i18nMsg('k0937')),
      to: i18nMsg('k0938',{p0:(inv.fromName)}),
    });
    broadcastPresence(true);
    return;
  }
  const room = rooms.get(inv.roomCode);
  const fromPlayer = room ? room.players.get(inv.fromPlayerId) : null;
  const occupant = room ? playerAtSeat(room, inv.toSeat) : null;
  const snap = new Map(connectedSnapshot().map((x) => [x.key, x]));
  const to = snap.get(inv.toKey);
  const valid = !!(room && room.phase === 'lobby' && room.settings.mode === 'parejas'
    && fromPlayer && !fromPlayer.bot && fromPlayer.connected && fromPlayer.seat === inv.fromSeat
    && !(occupant && !occupant.bot)
    && to && to.status === 'libre'
    && !partnerBlockedBetween(fromPlayer.pid, to.pid));
  if (!valid) {
    // Nadie roba un asiento ocupado: si el de enfrente ya se
    // sentó otro, la invitación caduca y cada quien en su sitio.
    finishPartnerInvite(inv, {
      from: i18nMsg('k0939',{p0:(inv.toName)}),
      to: i18nMsg('k0940',{p0:(inv.fromName)}),
    });
    broadcastPresence(true);
    return;
  }
  clearTimeout(inv.timer);
  pendingPartnerInvites.delete(inv.id);
  if (occupant && occupant.bot) room.players.delete(occupant.id);
  const player = playerFromPresence(entry, inv.toSeat);
  room.players.set(player.id, player);
  entry.roomCode = room.code; entry.playerId = player.id; entry.home = false;
  if (entry.ws && entry.ws._setDominoContext) entry.ws._setDominoContext(player, room);
  send(player, { type: 'joined', code: room.code, token: player.token, id: player.id });
  sendPulla(player);
  const fromEntry = presence.get(inv.fromKey);
  sendToPresence(fromEntry, { type: 'partnerDone', id: inv.id });
  sendToPresence(entry, { type: 'partnerDone', id: inv.id });
  sendToPresence(fromEntry, { type: 'partnerNotice', text: i18nCat(i18nCat('🤝 ', inv.toName), i18nMsg('k0941')) });
  sendToPresence(entry, { type: 'partnerNotice', text: i18nMsg('k0942',{p0:(inv.fromName)}) });
  pushState(room);
  broadcastPresence(true);
}

// ---------- La Pulla: moneda de la casa (Renier, 2026-12-21) ----------
// Moneda SIN valor monetario: se gana entrando cada día (calendario
// mensual con racha), por tiempo jugando en la mesa y por partidas
// ganadas (con extra por pollona, zapato y Culillo). Se gasta en
// soportes de fichas por niveles. El rango sale de las pullas
// ganadas de por vida. Sin cuentas: cada navegador guarda un
// identificador estable (pid) y el servidor guarda la cartera por
// pid en data/pullas.json. En Render Free el disco es efímero: si el
// servicio se redespliega, el archivo se pierde; para eso el cliente
// guarda una copia de respaldo y la ofrece al entrar, y el servidor
// la acepta solo si no tiene cartera para ese pid. Solo se guarda
// nombre de jugador y saldo: ningún dato personal.
const PULLA_FILE = process.env.DOMINO_PULLA_FILE || path.join(__dirname, 'data', 'pullas.json');
const PULLA_TICK_MS = Number(process.env.DOMINO_PULLA_TICK_MS) > 0 ? Number(process.env.DOMINO_PULLA_TICK_MS) : 30000;
const PULLA_TIME_CAP = Number(process.env.DOMINO_PULLA_TIME_CAP) > 0 ? Number(process.env.DOMINO_PULLA_TIME_CAP) : 60;
// Calendario de 30 días: día 1 = 10 pullas y subiendo; el 7, el 14 y
// el 21 traen premio de semana y el 30 es el gordo del mes.
const PULLA_CALENDAR = [10, 15, 20, 25, 30, 40, 75, 45, 50, 55, 60, 65, 70, 100, 75, 80, 85, 90, 95, 100, 150, 110, 120, 130, 140, 150, 160, 170, 180, 300];
const PULLA_RANKS = [
  { min: 0, name: i18nMsg('k0944') },
  { min: 200, name: i18nMsg('k0945') },
  { min: 600, name: i18nMsg('k0946') },
  { min: 1500, name: i18nMsg('k0947') },
  { min: 3000, name: i18nMsg('k0948') },
  { min: 6000, name: i18nMsg('k0949') },
  { min: 12000, name: i18nMsg('k0950') },
];
const PULLA_RACKS = [
  { id: 'madera', name: i18nMsg('k0010'), price: 0, desc: i18nMsg('k0951') },
  { id: 'zinc', name: i18nMsg('k0011'), price: 300, desc: i18nMsg('k0952') },
  { id: 'plata', name: i18nMsg('k0012'), price: 800, desc: i18nMsg('k0953') },
  { id: 'oro', name: i18nMsg('k0013'), price: 2000, desc: i18nMsg('k0954') },
  { id: 'marmol', name: i18nMsg('k0014'), price: 5000, desc: i18nMsg('k0955') },
];
function racksOwned(w) {
  if (!w) return ['madera'];
  if (!Array.isArray(w.owned)) w.owned = ['madera'];
  const valid = new Set(PULLA_RACKS.map((r) => r.id));
  w.owned = [...new Set(['madera', ...w.owned.filter((id) => valid.has(id))])];
  // No devolver a madera el soporte puesto de Fundador/Socio:
  // lo usan sin constar comprado (mármol memorizado, -65).
  const giftRacks = w.socioFundadorGift && Array.isArray(w.socioFundadorGift.soportes) ? w.socioFundadorGift.soportes : [];
  if (!w.owned.includes(w.rack) && !esFundador(w) && !giftRacks.includes(w.rack) && !(esSocioFundador(w) && SOCIO_SOPORTES_REGALO.includes(w.rack))) w.rack = 'madera';
  return w.owned;
}
// Fundador gratis también en soportes (pack Fundador): los ve
// todos sin guardarse como comprados, como tapetes/marcos.
function racksEfectivos(w) { return esFundador(w) ? PULLA_RACKS.map((r) => r.id) : racksOwned(w).slice(); }
function rackEquipado(w) { if (!w) return 'madera'; return racksEfectivos(w).includes(w.rack) ? w.rack : 'madera'; }
// Tapetes premium por Pullas (Renier, 2026-12-27: «tapetes para
// las mesas por pullas»): primera colección suya (100/150/200/250 P),
// además de azul/rojo/blanco gratis. La Habana trae verde en su
// diseño: se respeta, oscurecido para que la cadena se lea.
const TAPETES_PREMIUM = [
  { id: 'cuba-tropical', name: i18nMsg('k0001'), price: 100, desc: i18nMsg('k0056') },
  { id: 'la-habana', name: i18nMsg('k0002'), price: 150, desc: i18nMsg('k0057') },
  { id: 'leyenda', name: i18nMsg('k0058'), price: 200, desc: i18nMsg('k0059') },
  { id: 'rincon-cubano', name: i18nMsg('k0004'), price: 250, desc: i18nMsg('k0060') },
  { id: 'verde-capitolio', name: i18nMsg('k0005'), price: 300, desc: i18nMsg('k0061') },
  { id: 'bandera-azul', name: i18nMsg('k0006'), price: 350, desc: i18nMsg('k0062') },
  { id: 'atardecer-morro', name: i18nMsg('k0007'), price: 400, desc: i18nMsg('k0063') },
  { id: 'verde-palmeras', name: i18nMsg('k1477'), price: 450, desc: i18nMsg('k1480') },
  { id: 'bandera-gala', name: i18nMsg('k1478'), price: 500, desc: i18nMsg('k1481') },
  { id: 'madera-habana', name: i18nMsg('k1479'), price: 550, desc: i18nMsg('k1482') },
];
function tapetesOwned(w) {
  if (!w) return [];
  if (!Array.isArray(w.tapetesOwned)) w.tapetesOwned = [];
  const valid = new Set(TAPETES_PREMIUM.map((t) => t.id));
  w.tapetesOwned = [...new Set(w.tapetesOwned.filter((id) => valid.has(id)))];
  return w.tapetesOwned;
}
// Tapetes pagados con Pullas, aparte del regalo Socio Fundador:
// así, si un socio con el Cuba Tropical provisional del BUILD -19
// elige otro de regalo, el Cuba solo se retira si no lo compró
// aparte. Viaja en cartera/respaldo/código/unificar como el resto.
function tapetesComprados(w) {
  if (!w) return [];
  if (!Array.isArray(w.tapetesComprados)) w.tapetesComprados = [];
  const valid = new Set(TAPETES_PREMIUM.map((t) => t.id));
  w.tapetesComprados = [...new Set(w.tapetesComprados.filter((id) => valid.has(id)))];
  return w.tapetesComprados;
}
// Marcos de avatar por Pullas (Renier, 2026-12-27: «tambien pueden
// incluirse marcos para los avatares del perfil?»): colección en la
// Tienda, compra una vez, se equipa uno y se ve en la foto de la
// sala de espera y en Mi Dominó — la foto sigue solo en sala, nunca
// en la mesa ni en el ranking. Los demás lo ven en la sala, pa' que
// se antojen. La Corona es solo del Fundador, gratis pa' él.
const MARCOS_AVATAR = [
  { id: 'dorado', name: i18nMsg('k0956'), price: 100, desc: i18nMsg('k0957') },
  { id: 'laurel', name: i18nMsg('k0958'), price: 150, desc: i18nMsg('k0959') },
  { id: 'bandera', name: i18nMsg('k0960'), price: 200, desc: i18nMsg('k0961') },
  { id: 'fuego', name: i18nMsg('k0962'), price: 250, desc: i18nMsg('k0963') },
  { id: 'corona', name: i18nMsg('k0964'), price: 0, founderOnly: true, desc: i18nMsg('k0965') },
];
function marcosOwned(w) {
  if (!w) return [];
  if (!Array.isArray(w.framesOwned)) w.framesOwned = [];
  const valid = new Set(MARCOS_AVATAR.filter((m) => !m.founderOnly).map((m) => m.id));
  w.framesOwned = [...new Set(w.framesOwned.filter((id) => valid.has(id)))];
  return w.framesOwned;
}
// Tienda por secciones (Renier, 2026-12-27, propuesta en capturas,
// «Ok»): cosméticos por Pullas, sin ventajas pa' ganar. Fichas
// especiales solo en tu mano (la cadena no cambia, pa' que se lea
// igual), insignias y placas en las salas. Fundador gratis.
const FICHAS_ESPECIALES=[
 {id:'madera',name:i18nMsg('k0966'),price:150,desc:i18nMsg('k0967')},
 {id:'negra-dorada',name:i18nMsg('k0968'),price:300,desc:i18nMsg('k0969')},
 {id:'marmol',name:i18nMsg('k0970'),price:400,desc:i18nMsg('k0971')},
 {id:'cristal',name:i18nMsg('k0972'),price:500,desc:i18nMsg('k0973')},
];
const INSIGNIAS_JUGADOR=[
 {id:'veterano',name:i18nMsg('k0974'),price:100,icon:'🎖️',desc:i18nMsg('k0975')},
 {id:'maestro',name:i18nMsg('k0976'),price:200,icon:'♟️',desc:i18nMsg('k0977')},
 {id:'campeon',name:i18nMsg('k0978'),price:300,icon:'🏆',desc:i18nMsg('k0979')},
 {id:'leyenda',name:i18nMsg('k0980'),price:400,icon:'👑',desc:i18nMsg('k0981')},
];
const PLACAS_NOMBRE=[
 {id:'neon',name:i18nMsg('k0982'),price:100,desc:i18nMsg('k0983')},
 {id:'dorada',name:i18nMsg('k0984'),price:200,desc:i18nMsg('k0985')},
 {id:'bandera',name:i18nMsg('k0986'),price:250,desc:i18nMsg('k0987')},
 {id:'fuego',name:i18nMsg('k0988'),price:300,desc:i18nMsg('k0989')},
];
const COSMETICOS={ficha:{catalog:FICHAS_ESPECIALES,ownedField:'tilesOwned',selField:'tileStyle'},insignia:{catalog:INSIGNIAS_JUGADOR,ownedField:'badgesOwned',selField:'badge'},placa:{catalog:PLACAS_NOMBRE,ownedField:'platesOwned',selField:'plate'}};
function cosmeticosOwned(w,kind){if(!w)return[];const c=COSMETICOS[kind];if(!Array.isArray(w[c.ownedField]))w[c.ownedField]=[];const valid=new Set(c.catalog.map(x=>x.id));w[c.ownedField]=[...new Set(w[c.ownedField].filter(id=>valid.has(id)))];return w[c.ownedField];}
function cosmeticosEfectivos(w,kind){return esFundador(w)?COSMETICOS[kind].catalog.map(x=>x.id):cosmeticosOwned(w,kind).slice();}
function cosmeticoEquipado(w,kind){if(!w)return null;const id=w[COSMETICOS[kind].selField];return cosmeticosEfectivos(w,kind).includes(id)?id:null;}
// Pack Fundador (sorpresa pa' Renier, 2026-12-27: «¿Y no hay una
// rebaja pa mí Bro» / «Sorprendeme»): su jugador «Máster», en sala
// general «Mrkubichi» y su nombre unificado «Master K» («las
// puedo unificar y dejar como Master K») ven tapetes y frases
// premium desbloqueados gratis, con sello «👑 Fundador · precio
// de socio», sin gastar Pullas. Con o sin tilde y en cualquier
// mayúscula. Riesgo honesto: sin cuentas, quien se ponga ese
// nombre también lo vería; el código de jugador es secreto y no
// se puede usar como llave sin pedírselo en cada entrada, así que
// la llave es el nombre. Lo desbloqueado NO se guarda como
// comprado en la cartera/respaldo: si cambia de nombre, vuelve el
// candado.
const FUNDADOR_NOMBRES = ['master', 'mrkubichi', 'master k', 'masterk'];
function esFundador(w) {
  if (!w || !w.name) return false;
  const n = String(w.name).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
  return FUNDADOR_NOMBRES.includes(n);
}
function frasesPremiumEfectivas(w) { return esFundador(w) ? Object.keys(FRASES_PREMIUM) : frasesPremiumOwned(w).slice(); }
function tapetesEfectivos(w) { return esFundador(w) ? TAPETES_PREMIUM.map((t) => t.id) : tapetesOwned(w).slice(); }
function marcosEfectivos(w) { return esFundador(w) ? MARCOS_AVATAR.map((m) => m.id) : marcosOwned(w).slice(); }
function marcoEquipado(w) {
  if (!w || !w.frame) return null;
  return marcosEfectivos(w).includes(w.frame) ? w.frame : null;
}
// Socios Fundadores (Renier, 2026-12-27: «A mis tester, los puedo
// incluir como socios», «Gracias a ellos estamos en prueba», «De
// momento arranca con estos»: Samil, Mirna, Faty, Bea; después
// añadió «otro nombre : canaro», «otro : Ranger25», «otro tester: Alfredo»
// y «Nuevo nombre tester: Julio» el 2026-12-28) . LISTA ÚNICA fácil de ampliar: añadir un
// nombre aquí (con sus variantes) y ya es socio en insignia,
// regalo y aviso. Insignia «⭐ Socio Fundador» solo en la sala de
// espera y en conectados de la sala general (como la foto, nunca
// en la mesa ni en el ranking). Regalo UNA sola vez por cartera:
// 500 Pullas y UN tapete premium A ELEGIR por el socio (Renier,
// 2026-12-27: «Que ellos elijan el tapete que deseen») entre los 7
// de la tienda (100 a 400 P en la misma escala), desbloqueado pa' siempre. La
// elección se valida en el servidor: solo cartera con regalo de
// socio, solo ids de esos 7 y una sola vez (elegido=true ya no se
// puede reelegir). Quien ya tenía el Cuba Tropical del BUILD -19
// sin marca de elección (tapete provisional, elegido sin marcar)
// puede cambiarlo UNA vez: al elegir otro, ese queda de regalo y
// el Cuba deja de ser regalo (salvo que lo hubiera comprado
// aparte); si elige Cuba Tropical, queda confirmado. Identidad
// por nombre de jugador, sin cuentas, igual que el pack Fundador:
// con/sin tilde, mayúsculas y nombre completo si lo usan (Samil
// Prado). Límite honesto: quien se ponga ese nombre también lo
// vería; el código de jugador es secreto y no sirve de llave sin
// pedírselo en cada entrada.
const SOCIOS_FUNDADORES = [
  { nombre: 'Samil', variantes: ['samil', 'samil prado'] },
  { nombre: 'Mirna', variantes: ['mirna'] },
  { nombre: 'Faty', variantes: ['faty', 'fati'] }, // Renier, 2026-12-27: «me confundí es Faty, no Fati»; 'fati' queda como variante pa' no perder a quien ya entró así
  { nombre: 'Bea', variantes: ['bea'] },
  { nombre: 'Canaro', variantes: ['canaro'] },
  { nombre: 'Ranger25', variantes: ['ranger25', 'ranger 25'] },
  { nombre: 'Alfredo', variantes: ['alfredo'] },
  { nombre: 'Julio', variantes: ['julio'] },
];
const SOCIO_TAPETES_REGALO = TAPETES_PREMIUM.map((t) => t.id);
// Tapete que el BUILD -19 entregaba sin elección: provisional
// hasta que el socio elige (puede confirmarlo o cambiarlo una vez).
const SOCIO_TAPETE_PROVISIONAL = 'cuba-tropical';
const SOCIO_PULLAS_REGALO = 500;
// Soportes también pa' los Socios Fundadores (Renier, 2026-12-30:
// «Los soportes se pudieran añadir a los socios fundadores
// también?»): TODOS los de pago incluidos de regalo (zinc, plata,
// oro y mármol; el de madera ya es de la casa), sin elegir uno
// solo, a juego con insignia/500/tapete/sello. Se anotan en la
// cartera una vez: si ya compró alguno con Pullas no se duplica
// ni se le devuelve nada, y ese sigue saliendo «Comprado».
const SOCIO_SOPORTES_REGALO = PULLA_RACKS.filter((r) => r.price > 0).map((r) => r.id);
function normalizarNombreSocio(name) {
  return String(name || '').trim().toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function socioFundadorDe(name) {
  const n = normalizarNombreSocio(name);
  if (!n) return null;
  const compact = n.replace(/ /g, '');
  for (const socio of SOCIOS_FUNDADORES) {
    for (const v of socio.variantes) {
      const nv = normalizarNombreSocio(v);
      if (n === nv || compact === nv.replace(/ /g, '')) return socio;
    }
  }
  return null;
}
function esSocioFundador(wOrName) {
  const name = typeof wOrName === 'string' ? wOrName : (wOrName && wOrName.name);
  return !!socioFundadorDe(name);
}
function sanitizeSocioGift(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const at = Number(raw.at);
  const elegidoAt = Number(raw.elegidoAt);
  // Marca de elección: elegido=true con un id válido de los 7 (se
  // acepta también tapeteElegido como marca). Sin marca, solo el
  // Cuba Tropical del -19 vale como tapete provisional; cualquier
  // otro id sin elegir se descarta (todavía no hay regalo puesto).
  const elegidoId = SOCIO_TAPETES_REGALO.includes(raw.tapeteElegido) ? raw.tapeteElegido
    : (raw.elegido === true && SOCIO_TAPETES_REGALO.includes(raw.tapete) ? raw.tapete : null);
  return {
    tapete: elegidoId || (raw.tapete === SOCIO_TAPETE_PROVISIONAL ? SOCIO_TAPETE_PROVISIONAL : null),
    elegido: !!elegidoId,
    elegidoAt: elegidoId && Number.isFinite(elegidoAt) && elegidoAt > 0 ? Math.floor(elegidoAt) : null,
    avisoEleccionVisto: !!raw.avisoEleccionVisto,
    soportes: [...new Set((Array.isArray(raw.soportes) ? raw.soportes : []).filter((id) => SOCIO_SOPORTES_REGALO.includes(id)))],
    soportesAt: Number.isFinite(Number(raw.soportesAt)) && Number(raw.soportesAt) > 0 ? Math.floor(Number(raw.soportesAt)) : null,
    pullas: SOCIO_PULLAS_REGALO,
    at: Number.isFinite(at) && at > 0 ? Math.floor(at) : null,
    nombre: String(raw.nombre || '').trim().slice(0, 20) || null,
  };
}
function ensureSocio(w) {
  if (!w) return null;
  w.socioFundadorGift = sanitizeSocioGift(w.socioFundadorGift);
  w.socioAvisoVisto = !!w.socioAvisoVisto;
  tapetesComprados(w);
  return w.socioFundadorGift;
}
// Entrega el regalo si falta (sin duplicar las 500 Pullas: la
// marca socioFundadorGift viaja en cartera, respaldo del aparato,
// código de jugador y unificar cuentas). Las 500 van al entrar;
// el tapete NO se pone hasta que el socio elige uno de los 7. Si
// ya eligió (o trae el Cuba provisional del -19), ese tapete se
// repone si se perdió en una copia vieja.
function grantSocioGift(w, socio) {
  ensureSocio(w);
  let changed = false;
  if (!w.socioFundadorGift) {
    w.socioFundadorGift = { tapete: null, elegido: false, elegidoAt: null, avisoEleccionVisto: false, soportes: [], soportesAt: null, pullas: SOCIO_PULLAS_REGALO, at: pullaNow(), nombre: socio ? socio.nombre : w.name };
    w.balance = Math.min(1000000, Math.max(0, Math.floor(Number(w.balance) || 0)) + SOCIO_PULLAS_REGALO);
    w.lifetime = Math.max(w.balance, Math.min(10000000, Math.max(0, Math.floor(Number(w.lifetime) || 0)) + SOCIO_PULLAS_REGALO));
    w.socioAvisoVisto = false;
    changed = true;
  }
  const giftTapete = w.socioFundadorGift.tapete;
  if (giftTapete && !tapetesOwned(w).includes(giftTapete)) { w.tapetesOwned.push(giftTapete); changed = true; }
  // Soportes de regalo: también a quien ya era socio antes de
  // esta versión (su marca ya existía sin soportes). Una vez:
  // soportesAt marca la entrega; lo ya comprado no se duplica.
  if (!w.socioFundadorGift.soportesAt) {
    const nuevos = SOCIO_SOPORTES_REGALO.filter((id) => !racksOwned(w).includes(id));
    for (const id of nuevos) w.owned.push(id);
    w.socioFundadorGift.soportes = [...new Set([...(w.socioFundadorGift.soportes || []), ...nuevos])];
    w.socioFundadorGift.soportesAt = pullaNow();
    changed = true;
  } else {
    for (const id of w.socioFundadorGift.soportes || []) if (!racksOwned(w).includes(id)) { w.owned.push(id); changed = true; }
  }
  if (changed) { w.updatedAt = pullaNow(); saveWalletsSoon(); }
  return changed;
}
function ensureSocioFundador(w) {
  if (!w) return false;
  ensureSocio(w);
  const socio = socioFundadorDe(w.name);
  if (!socio) return false;
  return grantSocioGift(w, socio);
}
// Lo que ve el cliente de su regalo: tapete elegido (o provisional
// del -19), si la elección sigue pendiente, las 7 opciones con su
// precio y si el aviso de elección debe salir al entrar. El aviso
// sale también a quien vio el del -19 pero aún no ha elegido; si
// lo cierra sin elegir, no vuelve a salir y la elección queda en
// Tienda/Tu Pulla («Elige tu tapete de regalo»).
// Sello «Edición Tester» (Renier, 2026-12-27: «a los tapetes de
// los tester, le puedes agregar Edición Tester»): solo el tapete
// REGALADO ya elegido por un Socio Fundador lleva el sello, en la
// mesa y en la Tienda. El mismo tapete comprado normal con Pullas
// (por un no socio, o comprado aparte) no lo lleva; el Cuba
// provisional del -19 tampoco, hasta que el socio lo elige.
function esTapeteEdicionTester(w, tapeteId) {
  if (!w || !tapeteId) return false;
  const gift = ensureSocio(w);
  return !!(gift && gift.elegido && gift.tapete === tapeteId);
}
function socioRegaloPayload(w) {
  const gift = ensureSocio(w);
  if (!gift) return null;
  return {
    tapete: gift.tapete,
    tapeteElegido: gift.elegido ? gift.tapete : null,
    elegido: gift.elegido,
    pendienteEleccion: !gift.elegido,
    edicionTester: gift.elegido ? gift.tapete : null,
    soportes: (gift.soportes || []).slice(),
    soportesTodos: SOCIO_SOPORTES_REGALO.slice(),
    pullas: SOCIO_PULLAS_REGALO,
    avisoPendiente: !w.socioAvisoVisto || (!gift.elegido && !gift.avisoEleccionVisto),
    opciones: TAPETES_PREMIUM.map((t) => ({ id: t.id, name: t.name, price: t.price, desc: t.desc })),
  };
}
// Elegir el tapete de regalo, validado en el servidor: solo
// cartera con regalo de socio (un no socio no tiene marca y se
// rechaza), solo uno de los 7 ids premium y una sola vez. Con el
// Cuba provisional del -19, elegir otro lo retira de regalo salvo
// compra aparte; elegir Cuba lo confirma.
function elegirSocioTapete(player, tapeteId) {
  const w = walletOf(player);
  if (!w) return false;
  ensureSocioFundador(w);
  const gift = ensureSocio(w);
  const tap = TAPETES_PREMIUM.find((t) => t.id === tapeteId);
  if (!gift) {
    sendPulla(player);
    send(player, { type: 'chatNotice', text: i18nMsg('k0990') });
    return false;
  }
  if (!tap) {
    sendPulla(player);
    send(player, { type: 'chatNotice', text: i18nMsg('k0991') });
    return false;
  }
  if (gift.elegido) {
    const ya = TAPETES_PREMIUM.find((t) => t.id === gift.tapete);
    sendPulla(player);
    send(player, { type: 'chatNotice', text: i18nMsg('k0992',{p0:((ya ? ya.name : gift.tapete))}) });
    return false;
  }
  const provisional = gift.tapete;
  gift.tapete = tap.id;
  gift.elegido = true;
  gift.elegidoAt = pullaNow();
  gift.avisoEleccionVisto = true;
  w.socioAvisoVisto = true;
  if (provisional && provisional !== tap.id && !tapetesComprados(w).includes(provisional)) {
    w.tapetesOwned = tapetesOwned(w).filter((id) => id !== provisional);
  }
  if (!tapetesOwned(w).includes(tap.id)) w.tapetesOwned.push(tap.id);
  w.updatedAt = pullaNow();
  saveWalletsSoon();
  sendPulla(player);
  send(player, { type: 'chatNotice', text: i18nCat(i18nCat('⭐ ¡', tap.name), i18nMsg('k0993')) });
  return true;
}
const wallets = new Map();
function pullaNow() { return Number(process.env.DOMINO_PULLA_NOW) > 0 ? Number(process.env.DOMINO_PULLA_NOW) : Date.now(); }
function canaryDateStr(ms) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Atlantic/Canary', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
}
function shiftDateStr(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d) + days * 86400000);
  return t.toISOString().slice(0, 10);
}
function loadWallets() {
  try {
    const raw = fs.readFileSync(PULLA_FILE, 'utf8');
    const data = JSON.parse(raw);
    for (const w of Object.values(data || {})) if (w && w.pid) wallets.set(w.pid, w);
  } catch (e) { /* sin archivo todavía: se empieza de cero */ }
}
let pullaSaveTimer = null;
function saveWalletsSoon() {
  clearTimeout(pullaSaveTimer);
  pullaSaveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(path.dirname(PULLA_FILE), { recursive: true });
      const tmp = PULLA_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(Object.fromEntries(wallets)));
      fs.renameSync(tmp, PULLA_FILE);
    } catch (e) { /* disco no disponible: la cartera sigue en memoria */ }
  }, 400);
}
loadWallets();
function sanitizePid(pid) {
  const s = String(pid || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  return s.length >= 8 ? s : null;
}
function newWallet(pid, name) {
  return { pid, name: name || i18nMsg('k0009'), balance: 0, lifetime: 0, streak: 0, lastClaim: null, owned: ['madera'], rack: 'madera', phrasesOwned: [], stickersOwned: [], tapetesOwned: [], tapetesComprados: [], framesOwned: [], frame: null, tilesOwned: [], tileStyle: null, badgesOwned: [], badge: null, platesOwned: [], plate: null, timeDay: '', timeEarned: 0, wins: 0, avatar: null, stats: { won: 0, lost: 0, pollonas: 0, zapatos: 0, culillos: 0 }, versus: {}, winStreak: 0, bestWinStreak: 0, lastMatchAt: null, recentResults: [], totalTantos: 0, publicId: null, friends: [], friendReqIn: [], friendReqOut: [], blockedFriends: [], friendRemoved: [], friendReqRejected: [], friendReqTimes: [], mergedIntoPid: null, mergedIntoName: null, mergedAt: null, mergedFromPids: [], mergedCodes: [], mergedPublicIds: [], socioFundadorGift: null, socioAvisoVisto: false, inbox: [], mailRead: [], mailDeleted: [], mailSendTimes: [], privateChats: [], privateRead: [], updatedAt: pullaNow() };
}
// Ranking de la mesa (Renier, 2026-12-23: «Podemos llevar un ranking
// de pollonas, zapatos, culillos, ganadas y perdidas»): vive en la
// misma cartera que la Pulla, así que se guarda en el aparato de
// cada cual con respaldo al servidor igual que las pullas, y un
// redespliegue de Render no lo borra si vuelve con el mismo aparato.
function sanitizeStats(raw) {
  const num = (v) => Math.min(1000000, Math.max(0, Math.floor(Number(v) || 0)));
  const st = raw && typeof raw === 'object' ? raw : {};
  return { won: num(st.won), lost: num(st.lost), pollonas: num(st.pollonas), zapatos: num(st.zapatos), culillos: num(st.culillos) };
}
function ensureStats(w) { w.stats = sanitizeStats(w.stats); return w.stats; }
// Mi Dominó (Renier, 2026-12-26, propuesta de estadísticas): racha
// de victorias seguidas y fecha de la última partida, registrados
// desde esta versión (empiezan en 0 / sin fecha para todos, sin
// inventar el pasado). Viven en la cartera con la misma copia de
// respaldo en el aparato que el resto de estadísticas.
function sanitizeStreaks(raw) {
  const num = (v) => Math.min(1000000, Math.max(0, Math.floor(Number(v) || 0)));
  const src = raw && typeof raw === 'object' ? raw : {};
  const winStreak = num(src.winStreak);
  const bestWinStreak = Math.max(winStreak, num(src.bestWinStreak));
  let lastMatchAt = null;
  const t = Date.parse(src.lastMatchAt || '');
  if (Number.isFinite(t) && t > 0 && t <= pullaNow() + 86400000) lastMatchAt = new Date(t).toISOString();
  return { winStreak, bestWinStreak, lastMatchAt };
}
function ensureStreaks(w) {
  const st = sanitizeStreaks(w);
  w.winStreak = st.winStreak; w.bestWinStreak = st.bestWinStreak; w.lastMatchAt = st.lastMatchAt;
  return st;
}
// Últimos resultados de Mi Dominó (Renier, 2026-12-26): últimos 10
// partidos de tantos guardados automáticamente al terminar, sin
// botón de guardar y sin duplicar al reconectar (cada partido lleva
// su id). Empieza vacío en esta versión, sin inventar el pasado.
// Viaja en la cartera y en la copia de respaldo del aparato,
// saneado al restaurar como el resto de estadísticas.

// Reproductor de partidas (Renier, 2026-12-28: «A las partidas se
// puede poner un reproductor, para después que termine, uno poder
// reproducirla», como el ajedrez: Atrás/Adelante, «para cuando uno
// quiera ver sus errores» y «analizar como jugó el contrario»).
// Se graba data a data: manos iniciales de TODOS, cada jugada,
// pase toc toc, robo, cambio de dobles y conteo. Durante la partida
// la grabación no viaja a nadie (las manos ajenas siguen secretas);
// solo se entrega al terminar, en el resumen y en Últimos
// resultados, pa' analizar con todo virado. Solo partidos nuevos
// desde esta versión: los de antes no tienen grabación.
function replayTileOk(t) {
  return Array.isArray(t) && t.length === 2 && t.every((v) => Number.isInteger(v) && v >= 0 && v <= 9);
}
function replayTiles(raw, max) {
  if (!Array.isArray(raw)) return null;
  const out = [];
  for (const t of raw.slice(0, max || 55)) {
    if (!replayTileOk(t)) return null;
    out.push([t[0], t[1]]);
  }
  return out;
}
function sanitizeReplay(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return null;
  const modes = ['parejas', '1v1', 'solo', 'tasajo', 'quincena', 'longana'];
  if (!modes.includes(raw.mode)) return null;
  if (!Array.isArray(raw.names) || raw.names.length < 2 || raw.names.length > 4) return null;
  const names = raw.names.map((n) => (typeof n === 'string' && n.trim() ? n.trim().slice(0, 60) : i18nMsg('k0009')));
  if (!Array.isArray(raw.hands) || raw.hands.length > 60) return null;
  const num = (v, max) => Math.min(max || 1000000, Math.max(0, Math.floor(Number(v) || 0)));
  const seatOk = (v) => Number.isInteger(v) && v >= 0 && v < names.length;
  const scoresOk = (o) => {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
    const out = {};
    for (const [k, v] of Object.entries(o).slice(0, 8)) {
      if (!/^\d+$/.test(k)) return null;
      out[k] = num(v);
    }
    return out;
  };
  const hands = [];
  let totalEvents = 0;
  for (const h of raw.hands) {
    if (!h || typeof h !== 'object' || !Array.isArray(h.init) || h.init.length !== names.length) return null;
    const init = h.init.map((hand) => replayTiles(hand, 20));
    if (init.some((x) => !x)) return null;
    const sleep = replayTiles(h.sleep || [], 55);
    if (!sleep) return null;
    if (!Array.isArray(h.events) || h.events.length > 400) return null;
    totalEvents += h.events.length;
    if (totalEvents > 4000) return null;
    const events = [];
    for (const e of h.events) {
      if (!e || typeof e !== 'object' || !seatOk(e.seat)) return null;
      if (e.t === 'play') {
        if (!replayTileOk(e.tile) || !replayTileOk(e.placed)) return null;
        if (!['L', 'R', 'C', 'E', 'W', 'N', 'S'].includes(e.end)) return null;
        const ev = { t: 'play', seat: e.seat, tile: e.tile.slice(), end: e.end, placed: e.placed.slice() };
        if (e.arm !== undefined && e.arm !== null) { if (!seatOk(e.arm)) return null; ev.arm = e.arm; }
        if (e.score !== undefined) ev.score = num(e.score, 1000);
        if (e.sum !== undefined) ev.sum = num(e.sum, 1000);
        events.push(ev);
      } else if (e.t === 'pass' || e.t === 'exit' || e.t === 'abandon') {
        events.push({ t: e.t, seat: e.seat });
      } else if (e.t === 'draw') {
        if (!replayTileOk(e.tile)) return null;
        events.push({ t: 'draw', seat: e.seat, tile: e.tile.slice() });
      } else if (e.t === 'steal') {
        if (!replayTileOk(e.tile) || !seatOk(e.victim)) return null;
        events.push({ t: 'steal', seat: e.seat, victim: e.victim, tile: e.tile.slice() });
      } else if (e.t === 'swap') {
        const out = replayTiles(e.out, 10); const inn = replayTiles(e.in, 10);
        if (!out || !inn) return null;
        events.push({ t: 'swap', seat: e.seat, out, in: inn });
      } else return null;
    }
    let end = null;
    if (h.end !== null && h.end !== undefined) {
      const x = h.end;
      if (!x || typeof x !== 'object') return null;
      const finalHands = Array.isArray(x.finalHands) && x.finalHands.length === names.length
        ? x.finalHands.map((hand) => replayTiles(hand, 20)) : null;
      if (!finalHands || finalHands.some((y) => !y)) return null;
      const running = scoresOk(x.running || {});
      if (!running) return null;
      end = {
        winSide: x.winSide === null || x.winSide === undefined ? null : num(x.winSide, 10),
        points: num(x.points), kind: String(x.kind || '').slice(0, 40),
        capicua: !!x.capicua, tranque: !!x.tranque, dataDoble: !!x.dataDoble,
        winnerSeat: seatOk(x.winnerSeat) ? x.winnerSeat : null,
        passes: num(x.passes, 1000), running,
        individual: Array.isArray(x.individual) ? x.individual.slice(0, names.length).map((v) => num(v)) : [],
        finalHands,
      };
    }
    hands.push({
      hand: num(h.hand, 1000) || hands.length + 1,
      leader: seatOk(h.leader) ? h.leader : null,
      init, sleep, scores: scoresOk(h.scores || {}) || {}, events, end,
    });
  }
  let final = null;
  if (raw.final && typeof raw.final === 'object') {
    const f = raw.final;
    final = {
      winnerSide: f.winnerSide === null || f.winnerSide === undefined ? null : String(f.winnerSide).slice(0, 4),
      sideScores: scoresOk(f.sideScores || {}) || {},
      placements: Array.isArray(f.placements) ? f.placements.filter(seatOk).slice(0, 4) : [],
      loserSeat: seatOk(f.loserSeat) ? f.loserSeat : null,
      abandonSeat: seatOk(f.abandonSeat) ? f.abandonSeat : null,
    };
  }
  const out = {
    v: 1, mode: raw.mode,
    target: [100, 150, 200].includes(Number(raw.target)) ? Number(raw.target) : 150,
    names, hands, final,
  };
  try { if (JSON.stringify(out).length > 250000) return null; } catch (e) { return null; }
  return out;
}
function replayCloneTiles(list) { return (list || []).map((t) => t.slice()); }
function replayStartHand(room) {
  const m = room.match;
  if (!m || !m.replay) return;
  m.replay.names = (m.seatNames || m.replay.names || []).slice();
  m.replayHand = {
    hand: m.handNumber, leader: null,
    init: m.hands.map(replayCloneTiles),
    sleep: replayCloneTiles(m.sleeping),
    scores: sideScores(room), events: [], end: null,
  };
  m.replay.hands.push(m.replayHand);
}
function replayEvent(room, ev) {
  const m = room.match;
  if (!m || !m.replayHand || !ev) return;
  if (m.replayHand.events.length >= 400) return;
  m.replayHand.events.push(ev);
}
function replayHandEnd(room) {
  const m = room.match;
  if (!m || !m.replayHand) return;
  const hist = m.handHistory[m.handHistory.length - 1] || {};
  m.replayHand.end = {
    winSide: hist.winSide === undefined ? null : hist.winSide,
    points: hist.points || 0, kind: hist.kind || '',
    capicua: !!hist.capicua, tranque: !!hist.tranque, dataDoble: !!hist.dataDoble,
    winnerSeat: hist.winnerSeat === undefined ? null : hist.winnerSeat,
    passes: hist.passes || 0, running: hist.running || sideScores(room),
    individual: hist.individual || m.hands.map(G.handPoints),
    finalHands: m.hands.map(replayCloneTiles),
  };
}
function replayFinish(room, final) {
  const m = room.match;
  if (!m || !m.replay) return null;
  m.replay.names = (m.seatNames || m.replay.names || []).slice();
  m.replay.final = final || null;
  return sanitizeReplay(m.replay);
}

function sanitizeRecentResults(raw) {
  const num = (v) => Math.min(1000000, Math.max(0, Math.floor(Number(v) || 0)));
  const out = []; const seen = new Set();
  if (!Array.isArray(raw)) return out;
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const id = String(r.id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
    if (!id || seen.has(id)) continue;
    const t = Date.parse(r.at || '');
    if (!Number.isFinite(t) || t <= 0 || t > pullaNow() + 86400000) continue;
    seen.add(id);
    out.push({
      id, at: new Date(t).toISOString(),
      rival: (typeof r.rival === 'string' && r.rival.trim() ? r.rival.trim().slice(0, 60) : i18nMsg('k0135')),
      myScore: num(r.myScore), rivalScore: num(r.rivalScore),
      won: !!r.won,
      mode: ['parejas', '1v1', 'solo'].includes(r.mode) ? r.mode : '1v1',
      target: [100, 150, 200].includes(Number(r.target)) ? Number(r.target) : 150,
      seat: Number.isInteger(r.seat) && r.seat >= 0 && r.seat <= 3 ? r.seat : null,
      replay: sanitizeReplay(r.replay),
    });
    if (out.length >= 10) break;
  }
  return out;
}
function ensureRecentResults(w) { w.recentResults = sanitizeRecentResults(w.recentResults); return w.recentResults; }
// Código de jugador (Renier, 2026-12-26: «Con identificador para
// que no pierdan sus datos»): código privado de recuperación,
// aleatorio largo (16 símbolos, unos 80 bits, no secuencial ni
// derivado del nombre), guardado en la cartera y en la copia del
// aparato. Solo viaja a su dueño en su payload de cartera: nunca
// en ranking, conectados, cara a cara ni mensajes a otros. Quien
// lo tenga entra como ese jugador, como una contraseña. Límite
// honesto: sin cuentas ni base de datos externa, si el servidor
// se redespliega y ningún aparato con respaldo vuelve a entrar,
// la cartera del servidor se puede perder y el código no tendrá
// qué recuperar hasta que ese aparato restaure su copia.
const PLAYER_CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
function normalizePlayerCode(raw) {
  let s = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (s.startsWith('DC')) s = s.slice(2);
  s = s.replace(/O/g, '0').replace(/[IL]/g, '1');
  if (s.length !== 16) return null;
  for (const ch of s) if (!PLAYER_CODE_ALPHABET.includes(ch)) return null;
  return 'DC-' + s.slice(0, 4) + '-' + s.slice(4, 8) + '-' + s.slice(8, 12) + '-' + s.slice(12, 16);
}
function generatePlayerCode() {
  const bytes = crypto.randomBytes(16);
  let s = '';
  for (const b of bytes) s += PLAYER_CODE_ALPHABET[b & 31];
  return normalizePlayerCode(s);
}
function walletByPlayerCode(raw) {
  const code = normalizePlayerCode(raw);
  if (!code) return null;
  for (const w of wallets.values()) if (normalizePlayerCode(w.playerCode) === code) return w;
  // Código de una cuenta ya unificada: entra en la cuenta unida.
  for (const w of wallets.values()) {
    if (Array.isArray(w.mergedCodes) && w.mergedCodes.some((c) => normalizePlayerCode(c) === code)) return w;
  }
  return null;
}
// Cuenta unificada -> su cuenta destino, si ya volvió al servidor.
function resolveMergedWallet(w) {
  let cur = w; const seen = new Set();
  while (cur && cur.mergedIntoPid && !seen.has(cur.pid)) {
    seen.add(cur.pid);
    const target = wallets.get(cur.mergedIntoPid);
    if (!target) return cur;
    cur = target;
  }
  return cur;
}
function ensurePlayerCode(w) {
  const current = normalizePlayerCode(w.playerCode);
  const owner = current ? walletByPlayerCode(current) : null;
  if (current && (!owner || owner === w)) { w.playerCode = current; return current; }
  let code = generatePlayerCode();
  while (walletByPlayerCode(code)) code = generatePlayerCode();
  w.playerCode = code;
  saveWalletsSoon();
  return code;
}
// Cara a cara (Renier, 2026-12-24: «A las estadísticas se puede
// agregar las partidas a favor y en contra contra otros
// jugadores», y «Añadiendo pollonas y zapatos dados y recibidos,
// con + y - para diferenciarlos»): por cada rival humano, partidos
// ganados y perdidos contra él, y pollonas/zapatos dados (+, los
// que tú o tu pareja le diste ganándole) y recibidos (−, los que
// él te dio ganándote). La llave es el pid del rival (el mismo de
// su cartera), así que si cambia de nombre no se duplica la fila:
// se le actualiza el nombre visible. Vive en la misma cartera que
// el ranking, con copia en el aparato, y sin fotos: solo nombre y
// números. Las copias viejas sin pollonas/zapatos valen igual:
// esos campos empiezan a cero.
function sanitizeVersus(raw) {
  const num = (v) => Math.min(1000000, Math.max(0, Math.floor(Number(v) || 0)));
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [pidRaw, row] of Object.entries(raw)) {
    const pid = sanitizePid(pidRaw);
    if (!pid || !row || typeof row !== 'object') continue;
    const won = num(row.won); const lost = num(row.lost);
    const pollonasGiven = num(row.pollonasGiven); const pollonasReceived = num(row.pollonasReceived);
    const zapatosGiven = num(row.zapatosGiven); const zapatosReceived = num(row.zapatosReceived);
    if (!won && !lost && !pollonasGiven && !pollonasReceived && !zapatosGiven && !zapatosReceived) continue;
    const name = (typeof row.name === 'string' && row.name.trim() ? row.name.trim().slice(0, 20) : i18nMsg('k0009'));
    out[pid] = { name, won, lost, pollonasGiven, pollonasReceived, zapatosGiven, zapatosReceived };
    if (sanitizePublicId(row.friendId)) out[pid].friendId = sanitizePublicId(row.friendId);
    if (Object.keys(out).length >= 200) break;
  }
  return out;
}
function ensureVersus(w) { w.versus = sanitizeVersus(w.versus); return w.versus; }
function versusTable(w) {
  return Object.entries(ensureVersus(w))
    .sort((a, b) => (b[1].won + b[1].lost) - (a[1].won + a[1].lost) || b[1].won - a[1].won || a[1].name.localeCompare(b[1].name))
    .slice(0, 50)
    .map(([pid, r]) => {
      const rivalWallet = wallets.get(pid) || null;
      const friendId = rivalWallet ? ensurePublicId(rivalWallet) : sanitizePublicId(r.friendId);
      return { name: r.name, played: r.won + r.lost, won: r.won, lost: r.lost, pollonasGiven: r.pollonasGiven, pollonasReceived: r.pollonasReceived, zapatosGiven: r.zapatosGiven, zapatosReceived: r.zapatosReceived, friendId, friendState: friendStateFor(w, pid, friendId, r.name) };
    });
}
// Amistades (Renier, 2026-12-27: «se puede solicitar amistad y
// tener amigos, para que aparezcan amigos conectados»). Sin
// cuentas: la identidad es la cartera de siempre (pid en el
// aparato + código de jugador). A los demás solo viaja un id
// público opaco y aleatorio por cartera (publicId): nunca el pid
// ajeno (que entra como ese jugador), ni el código, ni la foto.
// Amistad mutua solo tras aceptar. Vive en la cartera y en la
// copia de respaldo del aparato, saneado al restaurar, como el
// ranking y el cara a cara. Límite honesto: si Render redespliega
// y ningún aparato con respaldo vuelve a entrar, la cartera del
// servidor se puede perder y con ella las amistades hasta que ese
// aparato restaure su copia; al volver, reconcileFriends vuelve a
// coser los dos lados sin duplicar. Las máquinas no tienen
// cartera ni amistades, y los nombres de máquina quedan fuera
// como en el ranking.
const FRIENDS_MAX = 200;
const FRIEND_REQ_IN_MAX = 50;
const FRIEND_REQ_OUT_MAX = 20;
const FRIEND_REQ_MAX = Number(process.env.DOMINO_FRIEND_REQ_MAX) > 0 ? Number(process.env.DOMINO_FRIEND_REQ_MAX) : 10;
const FRIEND_REQ_WINDOW_MS = Number(process.env.DOMINO_FRIEND_REQ_WINDOW_MS) > 0 ? Number(process.env.DOMINO_FRIEND_REQ_WINDOW_MS) : 10 * 60 * 1000;
const FRIEND_REJECT_COOLDOWN_MS = Number(process.env.DOMINO_FRIEND_REJECT_COOLDOWN_MS) > 0 ? Number(process.env.DOMINO_FRIEND_REJECT_COOLDOWN_MS) : 24 * 60 * 60 * 1000;
function sanitizePublicId(raw) {
  const s = String(raw || '');
  return /^j[A-Za-z0-9_-]{8,40}$/.test(s) ? s : null;
}
function generatePublicId() { return 'j' + crypto.randomBytes(12).toString('hex'); }
function walletByPublicId(raw) {
  const id = sanitizePublicId(raw);
  if (!id) return null;
  for (const w of wallets.values()) if (sanitizePublicId(w.publicId) === id) return w;
  for (const w of wallets.values()) {
    if (Array.isArray(w.mergedPublicIds) && w.mergedPublicIds.includes(id)) return w;
  }
  return null;
}
function ensurePublicId(w) {
  if (!w) return null;
  const current = sanitizePublicId(w.publicId);
  const owner = current ? walletByPublicId(current) : null;
  if (current && (!owner || owner === w)) { w.publicId = current; return current; }
  let id = generatePublicId();
  while (walletByPublicId(id)) id = generatePublicId();
  w.publicId = id;
  saveWalletsSoon();
  return id;
}
function sanitizeFriendEntries(raw, max, timeKey) {
  const out = []; const seen = new Set();
  if (!Array.isArray(raw)) return out;
  for (const e of raw) {
    if (!e || typeof e !== 'object') continue;
    const pid = sanitizePid(e.pid);
    const id = sanitizePublicId(e.id);
    if (!pid && !id) continue;
    const key = pid || id;
    if (seen.has(key)) continue;
    seen.add(key);
    const t = Number(e[timeKey]);
    out.push({
      pid: pid || null, id: id || null,
      name: (typeof e.name === 'string' && censor(e.name).trim() ? censor(e.name).trim().slice(0, 20) : i18nMsg('k0009')),
      [timeKey]: Number.isFinite(t) && t > 0 && t <= Date.now() + 86400000 ? Math.floor(t) : Date.now(),
    });
    if (out.length >= max) break;
  }
  return out;
}
function friendEntryMatches(e, pid, publicId) {
  return !!e && ((pid && e.pid === pid) || (publicId && e.id === publicId));
}
function findFriendEntry(list, pid, publicId) {
  return (Array.isArray(list) ? list : []).find((e) => friendEntryMatches(e, pid, publicId)) || null;
}
function withoutFriendEntry(list, pid, publicId) {
  return (Array.isArray(list) ? list : []).filter((e) => !friendEntryMatches(e, pid, publicId));
}
function ensureFriends(w) {
  if (!w) return w;
  w.friends = sanitizeFriendEntries(w.friends, FRIENDS_MAX, 'since');
  w.friendReqIn = sanitizeFriendEntries(w.friendReqIn, FRIEND_REQ_IN_MAX, 'at');
  w.friendReqOut = sanitizeFriendEntries(w.friendReqOut, FRIEND_REQ_OUT_MAX, 'at');
  w.blockedFriends = sanitizeFriendEntries(w.blockedFriends, FRIENDS_MAX, 'at');
  w.friendRemoved = sanitizeFriendEntries(w.friendRemoved, FRIENDS_MAX, 'at');
  w.friendReqRejected = sanitizeFriendEntries(w.friendReqRejected, FRIENDS_MAX, 'at');
  const now = Date.now();
  w.friendReqTimes = (Array.isArray(w.friendReqTimes) ? w.friendReqTimes : [])
    .map(Number).filter((t) => Number.isFinite(t) && t > now - FRIEND_REQ_WINDOW_MS && t <= now + 60000).slice(-50);
  // Nadie es amigo de sí mismo, y un bloqueo manda sobre amistad
  // y solicitudes: lo bloqueado no queda ni como amigo ni pidiendo.
  const myId = sanitizePublicId(w.publicId);
  for (const field of ['friends', 'friendReqIn', 'friendReqOut', 'blockedFriends', 'friendRemoved', 'friendReqRejected']) {
    w[field] = w[field].filter((e) => e.pid !== w.pid && !(myId && e.id === myId));
  }
  for (const b of w.blockedFriends) {
    w.friends = withoutFriendEntry(w.friends, b.pid, b.id);
    w.friendReqIn = withoutFriendEntry(w.friendReqIn, b.pid, b.id);
    w.friendReqOut = withoutFriendEntry(w.friendReqOut, b.pid, b.id);
  }
  for (const f of w.friends) {
    w.friendReqIn = withoutFriendEntry(w.friendReqIn, f.pid, f.id);
    w.friendReqOut = withoutFriendEntry(w.friendReqOut, f.pid, f.id);
  }
  return w;
}
function friendStateFor(myWallet, otherPid, otherPublicId, otherName) {
  if (!myWallet || (!otherPid && !otherPublicId)) return null;
  if (otherName && BOT_NAMES.includes(otherName)) return null;
  if (otherPid && otherPid === myWallet.pid) return 'yo';
  ensureFriends(myWallet);
  if (findFriendEntry(myWallet.blockedFriends, otherPid, otherPublicId)) return 'bloqueado';
  const otherWallet = (otherPid && wallets.get(otherPid)) || walletByPublicId(otherPublicId);
  if (otherWallet) {
    ensureFriends(otherWallet);
    if (findFriendEntry(otherWallet.blockedFriends, myWallet.pid, ensurePublicId(myWallet))) return 'bloqueado';
  }
  if (findFriendEntry(myWallet.friends, otherPid, otherPublicId)) return 'amigos';
  if (findFriendEntry(myWallet.friendReqOut, otherPid, otherPublicId)) return 'enviada';
  if (findFriendEntry(myWallet.friendReqIn, otherPid, otherPublicId)) return 'recibida';
  return 'ninguna';
}
function friendsPayload(w, connected) {
  ensureFriends(w); ensurePublicId(w);
  const snap = connected || connectedSnapshot();
  const byPid = new Map(); const byPublicId = new Map();
  for (const x of snap) {
    if (x.pid) byPid.set(x.pid, x);
    const ow = x.pid ? wallets.get(x.pid) : null;
    if (ow) byPublicId.set(ensurePublicId(ow), x);
  }
  const mine = byPid.get(w.pid) || null;
  const iAmFree = challengeable(mine);
  const order = { libre: 0, sala: 1, mirando: 2, partida: 3, desconectado: 4 };
  const list = w.friends.map((f) => {
    const x = (f.pid && byPid.get(f.pid)) || (f.id && byPublicId.get(f.id)) || null;
    const otherWallet = (f.pid && wallets.get(f.pid)) || walletByPublicId(f.id);
    return {
      id: otherWallet ? ensurePublicId(otherWallet) : f.id,
      name: otherWallet ? otherWallet.name : f.name,
      status: x ? x.status : 'desconectado',
      busy: !!(x && x.busy),
      presenceId: x ? x.id : null,
      canChallenge: !!(iAmFree && x && challengeable(x) && !x.busy && !pendingChallengeFor(mine ? mine.key : 'pid:' + w.pid)),
    };
  }).filter((f) => f.id).sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));
  const pub = (e) => {
    const ow = (e.pid && wallets.get(e.pid)) || walletByPublicId(e.id);
    return { id: ow ? ensurePublicId(ow) : e.id, name: ow ? ow.name : e.name, at: e.at || e.since || null };
  };
  return {
    list,
    requests: w.friendReqIn.map(pub).filter((r) => r.id),
    sent: w.friendReqOut.map(pub).filter((r) => r.id),
    blocked: w.blockedFriends.map(pub).filter((r) => r.id),
  };
}
function sendToWallet(w, obj) {
  if (!w) return;
  const entry = presence.get('pid:' + w.pid);
  if (entry) sendToPresence(entry, obj);
}
function sendPullaToWallet(w) { if (w) sendToWallet(w, pullaPayload(w)); }
function friendsChanged(a, b) {
  saveWalletsSoon();
  if (a) sendPullaToWallet(a);
  if (b && b !== a) sendPullaToWallet(b);
  broadcastPresence(true);
}
function friendNotice(w, text) { sendToWallet(w, { type: 'friendNotice', text }); }
function clearFriendRequestsBetween(a, b) {
  ensureFriends(a); ensureFriends(b);
  a.friendReqIn = withoutFriendEntry(a.friendReqIn, b.pid, ensurePublicId(b));
  a.friendReqOut = withoutFriendEntry(a.friendReqOut, b.pid, ensurePublicId(b));
  b.friendReqIn = withoutFriendEntry(b.friendReqIn, a.pid, ensurePublicId(a));
  b.friendReqOut = withoutFriendEntry(b.friendReqOut, a.pid, ensurePublicId(a));
}
function addFriendPair(a, b) {
  ensureFriends(a); ensureFriends(b);
  const now = Date.now();
  if (!findFriendEntry(a.friends, b.pid, ensurePublicId(b))) a.friends.push({ pid: b.pid, id: ensurePublicId(b), name: b.name, since: now });
  if (!findFriendEntry(b.friends, a.pid, ensurePublicId(a))) b.friends.push({ pid: a.pid, id: ensurePublicId(a), name: a.name, since: now });
  clearFriendRequestsBetween(a, b);
  a.friendRemoved = withoutFriendEntry(a.friendRemoved, b.pid, ensurePublicId(b));
  b.friendRemoved = withoutFriendEntry(b.friendRemoved, a.pid, ensurePublicId(a));
  a.friendReqRejected = withoutFriendEntry(a.friendReqRejected, b.pid, ensurePublicId(b));
  b.friendReqRejected = withoutFriendEntry(b.friendReqRejected, a.pid, ensurePublicId(a));
}
function removeFriendPair(a, b, tombstone) {
  ensureFriends(a); ensureFriends(b);
  a.friends = withoutFriendEntry(a.friends, b.pid, ensurePublicId(b));
  b.friends = withoutFriendEntry(b.friends, a.pid, ensurePublicId(a));
  clearFriendRequestsBetween(a, b);
  if (tombstone) {
    const now = Date.now();
    a.friendRemoved = [...withoutFriendEntry(a.friendRemoved, b.pid, ensurePublicId(b)), { pid: b.pid, id: ensurePublicId(b), name: b.name, at: now }].slice(-FRIENDS_MAX);
    b.friendRemoved = [...withoutFriendEntry(b.friendRemoved, a.pid, ensurePublicId(a)), { pid: a.pid, id: ensurePublicId(a), name: a.name, at: now }].slice(-FRIENDS_MAX);
  }
}
// Al volver un aparato tras un redespliegue, su respaldo puede
// traer la amistad de un solo lado (el otro aceptó o quitó
// mientras este no estaba): se cose sin duplicar, y una baja
// registrada manda sobre la copia vieja del otro aparato.
function reconcileFriends(w) {
  ensureFriends(w); ensurePublicId(w);
  for (const otra of wallets.values()) {
    if (otra === w) continue;
    ensureFriends(otra); ensurePublicId(otra);
    const mineInOther = findFriendEntry(otra.friends, w.pid, ensurePublicId(w));
    const otherInMine = findFriendEntry(w.friends, otra.pid, ensurePublicId(otra));
    if (!mineInOther && !otherInMine) continue;
    const removedAt = Math.max(
      (findFriendEntry(w.friendRemoved, otra.pid, ensurePublicId(otra)) || {}).at || 0,
      (findFriendEntry(otra.friendRemoved, w.pid, ensurePublicId(w)) || {}).at || 0);
    const since = Math.max((mineInOther || {}).since || 0, (otherInMine || {}).since || 0);
    const blocked = findFriendEntry(w.blockedFriends, otra.pid, ensurePublicId(otra))
      || findFriendEntry(otra.blockedFriends, w.pid, ensurePublicId(w));
    if (blocked || removedAt >= since) removeFriendPair(w, otra, removedAt > 0);
    else addFriendPair(w, otra);
  }
}
function requestFriend(myWallet, targetId) {
  if (!myWallet) return;
  ensureFriends(myWallet); ensurePublicId(myWallet);
  const target = resolveMergedWallet(walletByPublicId(targetId));
  if (!target || target.mergedIntoPid) { friendNotice(myWallet, i18nMsg('k0995')); return; }
  ensureFriends(target); ensurePublicId(target);
  if (target.pid === myWallet.pid) { friendNotice(myWallet, i18nMsg('k0996')); return; }
  if (BOT_NAMES.includes(myWallet.name) || BOT_NAMES.includes(target.name)) { friendNotice(myWallet, i18nMsg('k0997')); return; }
  if (findFriendEntry(myWallet.blockedFriends, target.pid, ensurePublicId(target))) {
    friendNotice(myWallet, i18nMsg('k0998',{p0:(target.name)})); return;
  }
  if (findFriendEntry(target.blockedFriends, myWallet.pid, ensurePublicId(myWallet))) {
    friendNotice(myWallet, i18nMsg('k0999',{p0:(target.name)})); return;
  }
  if (findFriendEntry(myWallet.friends, target.pid, ensurePublicId(target))) { friendNotice(myWallet, i18nMsg('k1000',{p0:(target.name)})); friendsChanged(myWallet, target); return; }
  if (findFriendEntry(myWallet.friendReqOut, target.pid, ensurePublicId(target))
    || findFriendEntry(target.friendReqIn, myWallet.pid, ensurePublicId(myWallet))) {
    friendNotice(myWallet, i18nMsg('k1001',{p0:(target.name)})); return;
  }
  if (findFriendEntry(myWallet.friendReqIn, target.pid, ensurePublicId(target))) {
    friendNotice(myWallet, i18nCat(target.name, i18nMsg('k1002'))); friendsChanged(myWallet, target); return;
  }
  const rejected = findFriendEntry(target.friendReqRejected, myWallet.pid, ensurePublicId(myWallet));
  if (rejected && Date.now() - rejected.at < FRIEND_REJECT_COOLDOWN_MS) {
    friendNotice(myWallet, i18nMsg('k1003',{p0:(target.name)})); return;
  }
  if (myWallet.friendReqOut.length >= FRIEND_REQ_OUT_MAX) { friendNotice(myWallet, i18nMsg('k1004')); return; }
  if (target.friendReqIn.length >= FRIEND_REQ_IN_MAX) { friendNotice(myWallet, i18nMsg('k1005',{p0:(target.name)})); return; }
  const now = Date.now();
  myWallet.friendReqTimes = myWallet.friendReqTimes.filter((t) => now - t < FRIEND_REQ_WINDOW_MS);
  if (myWallet.friendReqTimes.length >= FRIEND_REQ_MAX) {
    friendNotice(myWallet, i18nMsg('k1006')); return;
  }
  myWallet.friendReqTimes.push(now);
  myWallet.friendReqOut.push({ pid: target.pid, id: ensurePublicId(target), name: target.name, at: now });
  target.friendReqIn.push({ pid: myWallet.pid, id: ensurePublicId(myWallet), name: myWallet.name, at: now });
  friendNotice(myWallet, i18nMsg('k1007',{p0:(target.name)}));
  // Aviso en vivo si está conectado; si no, la ve al entrar en
  // 👥 Mis amigos (queda guardada en su cartera y su respaldo).
  sendToWallet(target, { type: 'friendRequestIn', fromId: ensurePublicId(myWallet), fromName: myWallet.name });
  friendsChanged(myWallet, target);
}
function replyFriend(myWallet, targetId, accept) {
  if (!myWallet) return;
  ensureFriends(myWallet); ensurePublicId(myWallet);
  const target = resolveMergedWallet(walletByPublicId(targetId));
  const pending = target && (findFriendEntry(myWallet.friendReqIn, target.pid, ensurePublicId(target))
    || findFriendEntry(target.friendReqOut, myWallet.pid, ensurePublicId(myWallet)));
  if (!target || !pending) { friendNotice(myWallet, i18nMsg('k1008')); friendsChanged(myWallet, target); return; }
  ensureFriends(target);
  if (accept) {
    if (findFriendEntry(myWallet.blockedFriends, target.pid, ensurePublicId(target))
      || findFriendEntry(target.blockedFriends, myWallet.pid, ensurePublicId(myWallet))) {
      clearFriendRequestsBetween(myWallet, target);
      friendNotice(myWallet, i18nMsg('k1009'));
      friendsChanged(myWallet, target); return;
    }
    addFriendPair(myWallet, target);
    friendNotice(myWallet, i18nMsg('k1010',{p0:(target.name)}));
    friendNotice(target, i18nCat(i18nCat('👥 ', myWallet.name), i18nMsg('k1011')));
  } else {
    clearFriendRequestsBetween(myWallet, target);
    myWallet.friendReqRejected = [...withoutFriendEntry(myWallet.friendReqRejected, target.pid, ensurePublicId(target)),
      { pid: target.pid, id: ensurePublicId(target), name: target.name, at: Date.now() }].slice(-FRIENDS_MAX);
    friendNotice(myWallet, i18nMsg('k1012',{p0:(target.name)}));
  }
  friendsChanged(myWallet, target);
}
function removeFriend(myWallet, targetId) {
  if (!myWallet) return;
  ensureFriends(myWallet);
  const target = resolveMergedWallet(walletByPublicId(targetId));
  if (!target || !findFriendEntry(myWallet.friends, target.pid, ensurePublicId(target))) {
    friendNotice(myWallet, i18nMsg('k1013')); friendsChanged(myWallet, target); return;
  }
  removeFriendPair(myWallet, target, true);
  friendNotice(myWallet, i18nCat(i18nCat('Quitaste a ', target.name), i18nMsg('k1014')));
  friendsChanged(myWallet, target);
}
function unblockFriend(myWallet, targetId) {
  if (!myWallet) return;
  ensureFriends(myWallet);
  const target = resolveMergedWallet(walletByPublicId(targetId));
  const entry = findFriendEntry(myWallet.blockedFriends, target ? target.pid : null, sanitizePublicId(targetId));
  if (!entry) { friendNotice(myWallet, i18nMsg('k1015')); return; }
  myWallet.blockedFriends = withoutFriendEntry(myWallet.blockedFriends, entry.pid, entry.id);
  friendNotice(myWallet, i18nCat(i18nCat(i18nMsg('k1454'), (target ? target.name : entry.name)), i18nMsg('k1016')));
  friendsChanged(myWallet, target);
}
function stripFriendPids(list, timeKey) {
  return sanitizeFriendEntries(list, FRIENDS_MAX, timeKey).map((e) => ({ id: e.id, name: e.name, [timeKey]: e[timeKey] })).filter((e) => e.id);
}
// Unificar cuentas (Renier, 2026-12-27: «las puedo unificar y
// dejar como Master K», sus cuentas Máster y Mrkubichi). Ruta
// segura sin cuentas: solo quien tenga el código secreto de la
// otra cuenta puede unirla a la actual, con revisión y
// confirmación antes. Se suma sin duplicar: pullas e historial
// se suman, tapetes/frases comprados se unen, amigos y
// solicitudes se unen por persona, últimos resultados por id de
// partido y cara a cara por rival. La cuenta origen queda vacía
// y marcada unida: su código y su aparato entran en la cuenta
// unida, sin resucitar datos duplicados. Límite honesto: si
// Render redespliega y vuelve primero un aparato con una copia
// vieja de antes de unificar, esa copia podría restaurar datos
// ya sumados hasta que la cuenta unida vuelva y los vuelva a
// vaciar; por eso conviene abrir la app en los dos aparatos tras
// unificar, para que ambos guarden la copia nueva.
function ensureMerged(w) {
  if (!w) return w;
  w.mergedIntoPid = sanitizePid(w.mergedIntoPid);
  w.mergedIntoName = w.mergedIntoPid ? (String(w.mergedIntoName || '').trim().slice(0, 20) || null) : null;
  const at = Number(w.mergedAt);
  w.mergedAt = w.mergedIntoPid && Number.isFinite(at) && at > 0 ? Math.floor(at) : null;
  w.mergedFromPids = [...new Set((Array.isArray(w.mergedFromPids) ? w.mergedFromPids : []).map(sanitizePid).filter(Boolean))].slice(0, 20);
  w.mergedCodes = [...new Set((Array.isArray(w.mergedCodes) ? w.mergedCodes : []).map(normalizePlayerCode).filter(Boolean))].slice(0, 20);
  w.mergedPublicIds = [...new Set((Array.isArray(w.mergedPublicIds) ? w.mergedPublicIds : []).map(sanitizePublicId).filter(Boolean))].slice(0, 20);
  return w;
}
function mergeSummary(w) {
  ensureStats(w); ensureFriends(w);
  return {
    name: w.name, balance: w.balance || 0, lifetime: w.lifetime || 0,
    won: w.stats.won, lost: w.stats.lost, pollonas: w.stats.pollonas,
    friends: w.friends.length, requests: w.friendReqIn.length,
    tapetes: tapetesOwned(w).length, phrases: frasesPremiumOwned(w).length, stickers: stickersOwned(w).length, marcos: marcosOwned(w).length, cosmeticos: cosmeticosOwned(w,'ficha').length+cosmeticosOwned(w,'insignia').length+cosmeticosOwned(w,'placa').length,
    recent: ensureRecentResults(w).length,
  };
}
function emptyMergedSource(source, target) {
  source.balance = 0; source.lifetime = 0; source.wins = 0;
  source.stats = { won: 0, lost: 0, pollonas: 0, zapatos: 0, culillos: 0 };
  source.versus = {}; source.recentResults = []; source.totalTantos = 0;
  source.friends = []; source.friendReqIn = []; source.friendReqOut = [];
  source.blockedFriends = []; source.friendRemoved = []; source.friendReqRejected = [];
  source.owned = ['madera']; source.rack = 'madera';
  source.phrasesOwned = []; source.stickersOwned = []; source.tapetesOwned = []; source.tapetesComprados = []; source.framesOwned = []; source.frame = null; source.tilesOwned=[];source.tileStyle=null;source.badgesOwned=[];source.badge=null;source.platesOwned=[];source.plate=null;
  source.streak = 0; source.lastClaim = null;
  source.winStreak = 0; source.bestWinStreak = 0; source.lastMatchAt = null;
  source.socioFundadorGift = null; source.socioAvisoVisto = true; source.inbox = []; source.mailRead = []; source.mailDeleted = []; source.privateChats = []; source.privateRead = [];
  source.mergedIntoPid = target.pid; source.mergedIntoName = target.name;
  source.mergedAt = Date.now();
  ensureMerged(source);
}
function mergeWallets(target, source, newName) {
  ensureMerged(target); ensureMerged(source);
  ensureStats(target); ensureStats(source);
  ensureVersus(target); ensureVersus(source);
  ensureFriends(target); ensureFriends(source);
  ensureStreaks(target); ensureStreaks(source);
  const num = (v, max) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)));
  target.balance = num((target.balance || 0) + (source.balance || 0), 1000000);
  target.lifetime = Math.max(target.balance, num((target.lifetime || 0) + (source.lifetime || 0), 10000000));
  target.wins = num((target.wins || 0) + (source.wins || 0), 1000000);
  for (const k of ['won', 'lost', 'pollonas', 'zapatos', 'culillos']) {
    target.stats[k] = num(target.stats[k] + source.stats[k], 1000000);
  }
  target.totalTantos = num((target.totalTantos || 0) + (source.totalTantos || 0), 10000000);
  // Racha de victorias: no se suma (los partidos se mezclan en el
  // tiempo); queda la mayor de las dos y la mejor de las dos.
  target.winStreak = Math.max(target.winStreak || 0, source.winStreak || 0);
  target.bestWinStreak = Math.max(target.bestWinStreak || 0, source.bestWinStreak || 0, target.winStreak);
  const lastA = Date.parse(target.lastMatchAt || '') || 0;
  const lastB = Date.parse(source.lastMatchAt || '') || 0;
  target.lastMatchAt = Math.max(lastA, lastB) ? new Date(Math.max(lastA, lastB)).toISOString() : null;
  // Calendario Pulla: racha mayor y último reclamo más reciente,
  // para no cobrar dos veces el mismo día con las dos cuentas.
  target.streak = Math.max(target.streak || 0, source.streak || 0);
  target.lastClaim = [target.lastClaim, source.lastClaim].filter(Boolean).sort().pop() || null;
  target.owned = [...new Set([...(target.owned || []), ...(source.owned || [])])];
  if (!racksEfectivos(target).includes(target.rack)) target.rack = racksEfectivos(target).includes(source.rack) || target.owned.includes(source.rack) ? source.rack : 'madera';
  target.phrasesOwned = [...new Set([...frasesPremiumOwned(target), ...frasesPremiumOwned(source)])];
  target.stickersOwned = [...new Set([...stickersOwned(target), ...stickersOwned(source)])];
  target.tapetesOwned = [...new Set([...tapetesOwned(target), ...tapetesOwned(source)])];
  target.tapetesComprados = [...new Set([...tapetesComprados(target), ...tapetesComprados(source)])];
  // Socio Fundador al unificar: el regalo no se duplica ni se
  // pierde. Si las dos cuentas ya cobraron las 500, se resta una
  // vez el duplicado; si solo una, la unida hereda la marca; si
  // ninguna y alguna era socia, se entrega una vez. Del tapete
  // queda UNA elección: la ya elegida manda (si las dos eligieron
  // distinto, queda la de la cuenta destino y el otro tapete solo
  // se conserva si estaba comprado aparte); el Cuba provisional
  // del -19 sin elegir no pisa una elección hecha, y si ninguna
  // eligió, la elección sigue pendiente en la unida.
  ensureSocio(target); ensureSocio(source);
  const socioTarget = socioFundadorDe(target.name);
  const socioSource = socioFundadorDe(source.name);
  const giftT = target.socioFundadorGift;
  const giftS = source.socioFundadorGift;
  if (giftT && giftS) {
    target.balance = Math.max(0, target.balance - SOCIO_PULLAS_REGALO);
    target.lifetime = Math.max(target.balance, target.lifetime - SOCIO_PULLAS_REGALO);
  }
  let gift = null;
  if (giftT && giftS) {
    gift = giftT.elegido ? giftT : (giftS.elegido ? giftS : giftT);
    if (!gift.elegido && !gift.tapete && (giftT.tapete || giftS.tapete)) gift.tapete = giftT.tapete || giftS.tapete;
    gift.avisoEleccionVisto = !!(giftT.avisoEleccionVisto || giftS.avisoEleccionVisto);
    gift.soportes = [...new Set([...(giftT.soportes || []), ...(giftS.soportes || [])])];
    gift.soportesAt = giftT.soportesAt || giftS.soportesAt || null;
    // Tapetes de regalo que no son el que queda: fuera, salvo
    // que estuvieran comprados aparte con Pullas.
    for (const otro of [giftT.tapete, giftS.tapete]) {
      if (otro && otro !== gift.tapete && !target.tapetesComprados.includes(otro)) {
        target.tapetesOwned = target.tapetesOwned.filter((id) => id !== otro);
      }
    }
  } else {
    gift = giftT || giftS || null;
  }
  target.socioFundadorGift = gift;
  target.socioAvisoVisto = !!(target.socioAvisoVisto || source.socioAvisoVisto);
  ensureMail(target); ensureMail(source); target.inbox = sanitizeInbox([...target.inbox, ...source.inbox]); target.mailRead = sanitizeMailIds([...target.mailRead, ...source.mailRead]); target.mailDeleted = sanitizeMailIds([...target.mailDeleted, ...source.mailDeleted]); ensurePrivate(target); ensurePrivate(source); target.privateChats = sanitizePrivateChats([...target.privateChats, ...source.privateChats]); target.privateRead = sanitizeMailIds([...target.privateRead, ...source.privateRead]);
  target.campeonesFavoritas = [...new Set([...ensureCampeonesFavoritas(target), ...ensureCampeonesFavoritas(source)])].slice(0, 30);
  if (gift && gift.tapete && !target.tapetesOwned.includes(gift.tapete)) target.tapetesOwned.push(gift.tapete);
  if (!gift && (socioTarget || socioSource)) grantSocioGift(target, socioTarget || socioSource);
  target.framesOwned = [...new Set([...marcosOwned(target), ...marcosOwned(source)])];
  if (!marcoEquipado(target) && marcoEquipado(source)) target.frame = source.frame;
  for(const kind of Object.keys(COSMETICOS)){const c=COSMETICOS[kind];target[c.ownedField]=[...new Set([...cosmeticosOwned(target,kind),...cosmeticosOwned(source,kind)])];if(!cosmeticoEquipado(target,kind)&&cosmeticoEquipado(source,kind))target[c.selField]=source[c.selField];}
  if (!target.avatar && source.avatar) target.avatar = source.avatar;
  // Cara a cara por rival, sumando; nunca contra uno mismo.
  for (const [pid, row] of Object.entries(source.versus)) {
    if (pid === target.pid || pid === source.pid) continue;
    const cur = target.versus[pid] || (target.versus[pid] = { name: row.name, won: 0, lost: 0, pollonasGiven: 0, pollonasReceived: 0, zapatosGiven: 0, zapatosReceived: 0 });
    cur.name = row.name || cur.name;
    for (const k of ['won', 'lost', 'pollonasGiven', 'pollonasReceived', 'zapatosGiven', 'zapatosReceived']) cur[k] = num(cur[k] + row[k], 1000000);
    if (row.friendId) cur.friendId = row.friendId;
  }
  delete target.versus[target.pid]; delete target.versus[source.pid];
  // Últimos resultados por id de partido, sin duplicar.
  const recentById = new Map();
  for (const r of [...ensureRecentResults(target), ...ensureRecentResults(source)]) {
    if (!recentById.has(r.id)) recentById.set(r.id, r);
  }
  target.recentResults = [...recentById.values()]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 10);
  // Amigos, solicitudes y bloqueos por persona, sin duplicar y
  // sin quedar amigo de ninguna de las dos cuentas propias.
  const unionEntries = (a, b, max, timeKey) => {
    const out = [];
    for (const e of [...a, ...b]) {
      if (e.pid === target.pid || e.pid === source.pid) continue;
      if (e.id && (e.id === ensurePublicId(target) || e.id === ensurePublicId(source))) continue;
      if (out.some((x) => friendEntryMatches(x, e.pid, e.id))) continue;
      out.push({ ...e });
      if (out.length >= max) break;
    }
    return out;
  };
  target.friends = unionEntries(target.friends, source.friends, FRIENDS_MAX, 'since');
  target.friendReqIn = unionEntries(target.friendReqIn, source.friendReqIn, FRIEND_REQ_IN_MAX, 'at');
  target.friendReqOut = unionEntries(target.friendReqOut, source.friendReqOut, FRIEND_REQ_OUT_MAX, 'at');
  target.blockedFriends = unionEntries(target.blockedFriends, source.blockedFriends, FRIENDS_MAX, 'at');
  target.friendRemoved = unionEntries(target.friendRemoved, source.friendRemoved, FRIENDS_MAX, 'at');
  target.friendReqRejected = unionEntries(target.friendReqRejected, source.friendReqRejected, FRIENDS_MAX, 'at');
  target.friendReqTimes = [...(target.friendReqTimes || []), ...(source.friendReqTimes || [])].slice(-50);
  const nombre = censor(String(newName || '')).trim().slice(0, 20);
  if (nombre) target.name = nombre;
  // Referencias de los demás: quien tenía a la cuenta origen de
  // amiga/rival pasa a tener a la unida, sin filas duplicadas.
  for (const otra of wallets.values()) {
    if (otra === target || otra === source) continue;
    ensureFriends(otra); ensureVersus(otra);
    for (const field of ['friends', 'friendReqIn', 'friendReqOut', 'blockedFriends', 'friendRemoved', 'friendReqRejected']) {
      const e = findFriendEntry(otra[field], source.pid, ensurePublicId(source));
      if (!e) continue;
      const ya = findFriendEntry(otra[field], target.pid, ensurePublicId(target));
      if (ya && ya !== e) otra[field] = otra[field].filter((x) => x !== e);
      else { e.pid = target.pid; e.id = ensurePublicId(target); e.name = target.name; }
    }
    if (otra.versus[source.pid]) {
      const row = otra.versus[source.pid];
      const cur = otra.versus[target.pid];
      if (cur) {
        for (const k of ['won', 'lost', 'pollonasGiven', 'pollonasReceived', 'zapatosGiven', 'zapatosReceived']) cur[k] = num(cur[k] + row[k], 1000000);
        cur.name = target.name; cur.friendId = ensurePublicId(target);
      } else {
        otra.versus[target.pid] = { ...row, name: target.name, friendId: ensurePublicId(target) };
      }
      delete otra.versus[source.pid];
    }
  }
  if (!target.mergedFromPids.includes(source.pid)) target.mergedFromPids.push(source.pid);
  const sourceCode = ensurePlayerCode(source);
  if (!target.mergedCodes.includes(sourceCode)) target.mergedCodes.push(sourceCode);
  const sourcePublicId = ensurePublicId(source);
  if (!target.mergedPublicIds.includes(sourcePublicId)) target.mergedPublicIds.push(sourcePublicId);
  // Lo que la origen hubiera unido antes también queda en la unida.
  for (const pid of source.mergedFromPids) if (!target.mergedFromPids.includes(pid)) target.mergedFromPids.push(pid);
  for (const code of source.mergedCodes) if (!target.mergedCodes.includes(code)) target.mergedCodes.push(code);
  for (const id of source.mergedPublicIds) if (!target.mergedPublicIds.includes(id)) target.mergedPublicIds.push(id);
  target.updatedAt = pullaNow();
  emptyMergedSource(source, target);
  ensureFriends(target);
  saveWalletsSoon();
  return target;
}
function adoptBackup(pid, name, backup) {
  const w = newWallet(pid, name);
  if (!backup || typeof backup !== 'object') return w;
  const num = (v, max) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)));
  w.balance = num(backup.balance, 1000000);
  w.lifetime = Math.max(w.balance, num(backup.lifetime, 10000000));
  w.streak = num(backup.streak, 3650);
  w.lastClaim = /^\d{4}-\d{2}-\d{2}$/.test(backup.lastClaim || '') ? backup.lastClaim : null;
  const valid = new Set(PULLA_RACKS.map((r) => r.id));
  w.owned = [...new Set(['madera', ...(Array.isArray(backup.owned) ? backup.owned.filter((x) => valid.has(x)) : [])])];
  // Soporte puesto memorizado (Renier, 2026-12-30: cambió a
  // mármol y «Me volvió a madera»): el Fundador y los Socios
  // Fundadores usan soportes sin constar como comprados, así
  // que al restaurar el respaldo del aparato no basta mirar
  // owned: se respeta el puesto si es válido y le corresponde
  // (comprado, Fundador o regalo de socio). Sin eso, cada
  // redespliegue lo devolvía a madera.
  const giftSoportes = backup.socioFundadorGift && Array.isArray(backup.socioFundadorGift.soportes) ? backup.socioFundadorGift.soportes : [];
  const rackCorresponde = valid.has(backup.rack) && (w.owned.includes(backup.rack) || esFundador(w) || giftSoportes.includes(backup.rack) || (esSocioFundador(w) && SOCIO_SOPORTES_REGALO.includes(backup.rack)));
  w.rack = rackCorresponde ? backup.rack : 'madera';
  w.phrasesOwned = Array.isArray(backup.phrasesOwned) ? backup.phrasesOwned.filter((id) => id in FRASES_PREMIUM) : [];
  w.stickersOwned = Array.isArray(backup.stickersOwned) ? backup.stickersOwned.filter((id) => STICKERS_TIENDA.some((t) => t.id === id)) : [];
  w.tapetesOwned = Array.isArray(backup.tapetesOwned) ? backup.tapetesOwned.filter((id) => TAPETES_PREMIUM.some((t) => t.id === id)) : [];
  w.tapetesComprados = Array.isArray(backup.tapetesComprados) ? backup.tapetesComprados.filter((id) => TAPETES_PREMIUM.some((t) => t.id === id)) : [];
  for (const id of w.tapetesComprados) if (!w.tapetesOwned.includes(id)) w.tapetesOwned.push(id);
  w.framesOwned = Array.isArray(backup.framesOwned) ? backup.framesOwned.filter((id) => MARCOS_AVATAR.some((m) => m.id === id && !m.founderOnly)) : [];
  w.frame = MARCOS_AVATAR.some((m) => m.id === backup.frame) ? backup.frame : null;
  for(const kind of Object.keys(COSMETICOS)){const c=COSMETICOS[kind];w[c.ownedField]=Array.isArray(backup[c.ownedField])?backup[c.ownedField].filter(id=>c.catalog.some(x=>x.id===id)):[];w[c.selField]=c.catalog.some(x=>x.id===backup[c.selField])?backup[c.selField]:null;}
  w.wins = num(backup.wins, 1000000);
  w.stats = sanitizeStats(backup.stats);
  w.versus = sanitizeVersus(backup.versus);
  const streaks = sanitizeStreaks({
    winStreak: backup.winStreak !== undefined ? backup.winStreak : (backup.stats && backup.stats.winStreak),
    bestWinStreak: backup.bestWinStreak !== undefined ? backup.bestWinStreak : (backup.stats && backup.stats.bestWinStreak),
    lastMatchAt: backup.lastMatchAt !== undefined ? backup.lastMatchAt : (backup.stats && backup.stats.lastMatchAt),
  });
  w.winStreak = streaks.winStreak; w.bestWinStreak = streaks.bestWinStreak; w.lastMatchAt = streaks.lastMatchAt;
  w.recentResults = sanitizeRecentResults(backup.recentResults);
  w.totalTantos = num(backup.totalTantos, 10000000);
  w.playerCode = normalizePlayerCode(backup.playerCode);
  w.avatar = validAvatar(backup.avatar);
  // Amistades del respaldo: viajan sin pid ajeno (solo id público
  // y nombre); al restaurar se resuelve el pid si esa cartera ya
  // volvió al servidor, y si no, queda por id hasta que vuelva.
  w.publicId = sanitizePublicId(backup.publicId);
  const resolve = (list, max, timeKey) => sanitizeFriendEntries(list, max, timeKey).map((e) => {
    const ow = walletByPublicId(e.id);
    return { pid: ow ? ow.pid : null, id: e.id, name: ow ? ow.name : e.name, [timeKey]: e[timeKey] };
  }).filter((e) => e.id);
  w.friends = resolve(backup.friends, FRIENDS_MAX, 'since');
  w.friendReqIn = resolve(backup.friendReqIn, FRIEND_REQ_IN_MAX, 'at');
  w.friendReqOut = resolve(backup.friendReqOut, FRIEND_REQ_OUT_MAX, 'at');
  w.blockedFriends = resolve(backup.blockedFriends, FRIENDS_MAX, 'at');
  w.friendRemoved = resolve(backup.friendRemoved, FRIENDS_MAX, 'at');
  w.friendReqRejected = resolve(backup.friendReqRejected, FRIENDS_MAX, 'at');
  w.friendReqTimes = Array.isArray(backup.friendReqTimes) ? backup.friendReqTimes : [];
  w.mergedIntoPid = sanitizePid(backup.mergedIntoPid);
  w.mergedIntoName = backup.mergedIntoName;
  w.mergedAt = backup.mergedAt;
  w.mergedFromPids = backup.mergedFromPids;
  w.mergedCodes = backup.mergedCodes;
  w.mergedPublicIds = backup.mergedPublicIds;
  w.socioFundadorGift = sanitizeSocioGift(backup.socioFundadorGift);
  w.socioAvisoVisto = !!backup.socioAvisoVisto;
  w.inbox = sanitizeInbox(backup.inbox); w.mailRead = sanitizeMailIds(backup.mailRead); w.mailDeleted = sanitizeMailIds(backup.mailDeleted); w.privateChats = sanitizePrivateChats(backup.privateChats); w.privateRead = sanitizeMailIds(backup.privateRead);
  w.campeonesFavoritas = Array.isArray(backup.campeonesFavoritas) ? backup.campeonesFavoritas : [];
  ensureCampeonesFavoritas(w);
  ensureFriends(w);
  ensureMerged(w);
  return w;
}
function attachWallet(player, msg) {
  if (player.bot) return null; // las máquinas no tienen cartera ni salen en la tabla
  const pid = sanitizePid(msg && msg.pid);
  player.pid = pid;
  if (!pid) return null;
  let w = wallets.get(pid);
  if (!w) { w = adoptBackup(pid, player.name, msg.pullaBackup); wallets.set(pid, w); saveWalletsSoon(); }
  // Resiembra del correo general desde el respaldo del aparato:
  // si el servidor perdió su disco, el general vuelve con el
  // primer jugador que lo había recibido y le llega a los demás.
  mergeCorreoGeneralFromBackup(msg && msg.pullaBackup);
  ensureStats(w); ensureVersus(w); ensureStreaks(w); ensureRecentResults(w); ensurePlayerCode(w);
  ensurePublicId(w); ensureFriends(w); ensureMerged(w); ensureMail(w); ensurePrivate(w);
  // Cuenta ya unificada: este aparato entra en la cuenta unida,
  // sin resucitar la origen ni renombrarla con el nombre viejo.
  let aliased = false;
  if (w.mergedIntoPid) {
    const target = wallets.get(w.mergedIntoPid);
    if (target && target !== w) {
      player.pid = target.pid;
      w = target;
      aliased = true;
      ensureStats(w); ensureVersus(w); ensureStreaks(w); ensureRecentResults(w);
      ensurePlayerCode(w); ensurePublicId(w); ensureFriends(w); ensureMerged(w); ensureMail(w);
    }
  }
  if (!aliased) {
    // Copia vieja de una cuenta ya unida a esta, restaurada tras
    // un redespliegue: ya se sumó una vez, se vuelve a vaciar
    // para no duplicar pullas ni historial.
    for (const otra of wallets.values()) {
      if (otra === w) continue;
      ensureMerged(otra);
      if (w.mergedFromPids.includes(otra.pid) && otra.mergedIntoPid !== w.pid) {
        ensureSocio(w); ensureSocio(otra);
        w.tapetesComprados = [...new Set([...tapetesComprados(w), ...tapetesComprados(otra)])];
        for (const id of w.tapetesComprados) if (!tapetesOwned(w).includes(id)) w.tapetesOwned.push(id);
        if (otra.socioFundadorGift && !w.socioFundadorGift) {
          w.socioFundadorGift = otra.socioFundadorGift;
          w.socioAvisoVisto = !!(w.socioAvisoVisto || otra.socioAvisoVisto);
          const gt = w.socioFundadorGift.tapete;
          if (gt && !tapetesOwned(w).includes(gt)) w.tapetesOwned.push(gt);
        }
        emptyMergedSource(otra, w);
        saveWalletsSoon();
      }
    }
  }
  if (player.name && !aliased) {
    w.name = player.name;
    // Si este jugador cambió de nombre, el cara a cara y las
    // amistades de los demás le actualizan el nombre visible sin
    // duplicar su fila.
    for (const otra of wallets.values()) {
      if (otra === w) continue;
      if (otra.versus && otra.versus[pid]) otra.versus[pid].name = player.name;
      ensureFriends(otra);
      for (const field of ['friends', 'friendReqIn', 'friendReqOut', 'blockedFriends']) {
        const e = findFriendEntry(otra[field], pid, ensurePublicId(w));
        if (e) { e.pid = pid; e.id = ensurePublicId(w); e.name = player.name; }
      }
    }
  }
  reconcileFriends(w);
  // La foto de perfil se ve solo en la sala: círculo junto al
  // nombre y asientos de la sala de espera. En la mesa no va, y en
  // el ranking tampoco (Renier, 2026-12-23: «la foto no debe estar
  // en el rankig»): ahí solo nombre y números.
  // Solo se sustituye la foto si el mensaje la trae (aunque sea
  // null al quitarla); si no viaja, se conserva la de la cartera o
  // la restaurada del respaldo del aparato.
  if (!aliased && msg && msg.avatar !== undefined) w.avatar = validAvatar(msg.avatar);
  else if (!aliased && player.avatar) w.avatar = validAvatar(player.avatar);
  // Socio Fundador: al entrar con su nombre se le entrega su
  // regalo una sola vez (insignia y aviso van en los payloads).
  ensureSocioFundador(w);
  return w;
}
function walletOf(player) { return player && player.pid ? wallets.get(player.pid) || null : null; }
function rankOf(lifetime) {
  let cur = PULLA_RANKS[0]; let next = null;
  for (const r of PULLA_RANKS) { if (lifetime >= r.min) cur = r; else { next = r; break; } }
  return { name: cur.name, min: cur.min, next: next ? next.name : null, nextMin: next ? next.min : null };
}
function pullaCalendarInfo(w) {
  const today = canaryDateStr(pullaNow());
  const canClaim = w.lastClaim !== today;
  let nextStreak;
  if (!canClaim) nextStreak = w.streak || 1;
  else nextStreak = w.lastClaim === shiftDateStr(today, -1) ? (w.streak || 0) + 1 : 1;
  const cycleDay = ((nextStreak - 1) % 30) + 1;
  return { today, canClaim, nextStreak, cycleDay, claimedInCycle: canClaim ? cycleDay - 1 : cycleDay, todayReward: PULLA_CALENDAR[cycleDay - 1] };
}
function pullaTable(forPid) {
  // Tabla de la casa solo de jugadores humanos (Renier, 2026-12-22:
  // «siempre sale jorge»): las máquinas no tienen cartera y sus
  // nombres quedan reservados fuera de la tabla.
  const all = [...wallets.values()].filter((w) => !w.bot && !w.mergedIntoPid && !BOT_NAMES.includes(w.name)).sort((a, b) => b.lifetime - a.lifetime || a.name.localeCompare(b.name));
  const pos = forPid ? all.findIndex((w) => w.pid === forPid) + 1 : 0;
  return { top: all.slice(0, 20).map((w) => ({ name: w.name, lifetime: w.lifetime, rank: rankOf(w.lifetime).name })), yourPos: pos || null, total: all.length };
}
function rankingTable(forPid) {
  // Solo humanos con algún partido de tantos jugado; las máquinas
  // no tienen cartera y quedan fuera, como en la tabla de pullas.
  // Orden: ganadas, y las pollonas desempatan.
  const all = [...wallets.values()]
    .filter((w) => !w.bot && !w.mergedIntoPid && !BOT_NAMES.includes(w.name))
    .map((w) => ({ w, st: ensureStats(w) }))
    .filter((x) => x.st.won + x.st.lost > 0)
    .sort((a, b) => b.st.won - a.st.won || b.st.pollonas - a.st.pollonas || b.st.zapatos - a.st.zapatos || b.st.culillos - a.st.culillos || a.st.lost - b.st.lost || a.w.name.localeCompare(b.w.name));
  const pos = forPid ? all.findIndex((x) => x.w.pid === forPid) + 1 : 0;
  return {
    top: all.slice(0, 20).map((x) => ({ name: x.w.name, won: x.st.won, lost: x.st.lost, pollonas: x.st.pollonas, zapatos: x.st.zapatos, culillos: x.st.culillos, friendId: ensurePublicId(x.w), friendState: forPid && x.w.pid === forPid ? 'yo' : friendStateFor(forPid ? wallets.get(forPid) : null, x.w.pid, ensurePublicId(x.w), x.w.name) })),
    yourPos: pos || null, total: all.length,
  };
}
// Estadísticas generales de todos los jugadores (Renier,
// 2026-12-30: «debería verse las estadísticas generales de todos
// los jugadores»): todos los humanos con algún partido de tantos,
// sin el corte de 20 del ranking, con jugadas, ganadas, perdidas,
// % de victorias, pollonas, zapatos, culillos y racha (mejor y
// actual). Solo nombre y números, sin fotos como el ranking; las
// máquinas no tienen cartera y quedan fuera, igual que las
// cuentas unificadas en otra.
function generalStatsTable(forPid) {
  const all = [...wallets.values()]
    .filter((w) => !w.bot && !w.mergedIntoPid && !BOT_NAMES.includes(w.name))
    .map((w) => ({ w, st: ensureStats(w), streaks: ensureStreaks(w) }))
    .filter((x) => x.st.won + x.st.lost > 0)
    .sort((a, b) => b.st.won - a.st.won || b.st.pollonas - a.st.pollonas || b.st.zapatos - a.st.zapatos || b.st.culillos - a.st.culillos || a.st.lost - b.st.lost || a.w.name.localeCompare(b.w.name));
  return {
    rows: all.map((x) => {
      const played = x.st.won + x.st.lost;
      return {
        name: x.w.name, played, won: x.st.won, lost: x.st.lost,
        winPct: played ? Math.round((x.st.won / played) * 1000) / 10 : 0,
        pollonas: x.st.pollonas, zapatos: x.st.zapatos, culillos: x.st.culillos,
        winStreak: x.streaks.winStreak, bestWinStreak: x.streaks.bestWinStreak,
        isMe: !!forPid && x.w.pid === forPid,
        friendId: ensurePublicId(x.w),
        friendState: forPid && x.w.pid === forPid ? 'yo' : friendStateFor(forPid ? wallets.get(forPid) : null, x.w.pid, ensurePublicId(x.w), x.w.name),
      };
    }),
    total: all.length,
  };
}

// Correo interno y chat de la sala general (Renier, 2026-12-30:
// «la app puede tener un correo, donde les llegue a todos los
// jugadores un email escrito con informacion, general o individual
// a un jugador», «que solo sirva para el juego interno los
// correos» y «puede tener la opcion de chat y correo»): bandeja
// dentro de la app, SIN email externo. El Fundador escribe un
// correo general (lo ven todos, también quien entre después, como
// las novedades de la casa) o individual a un jugador; cada cual
// lo lee y lo borra en su bandeja. El chat es de la sala general,
// con filtro y antispam. Solo nombre, sin fotos fuera de la sala.
const CORREO_FILE = process.env.DOMINO_CORREO_FILE || path.join(__dirname, 'data', 'correo.json');
let correoGeneral = [];
function sanitizeMailMsg(raw, scope) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  const subject = censorText(String(raw.subject || '').trim(), 80);
  const body = censorText(String(raw.body || '').trim(), 2000);
  if (!id || !subject || !body) return null;
  const atNum = Number(raw.at);
  return { id, scope: scope || (raw.scope === 'general' ? 'general' : 'individual'),
    fromName: censor(String(raw.fromName || '').trim()).slice(0, 20) || 'Dominó Cubano',
    subject, body, at: Number.isFinite(atNum) && atNum > 0 ? atNum : pullaNow() };
}
function loadCorreo() {
  try {
    const data = JSON.parse(fs.readFileSync(CORREO_FILE, 'utf8'));
    correoGeneral = (Array.isArray(data) ? data : []).map((m) => sanitizeMailMsg(m, 'general')).filter(Boolean).slice(-50);
  } catch (e) { correoGeneral = []; }
}
let correoSaveTimer = null;
function saveCorreoSoon() {
  clearTimeout(correoSaveTimer);
  correoSaveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(path.dirname(CORREO_FILE), { recursive: true });
      const tmp = CORREO_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(correoGeneral));
      fs.renameSync(tmp, CORREO_FILE);
    } catch (e) { /* disco no disponible: queda en memoria */ }
  }, 400);
}
loadCorreo();
// Correo general que llega a todos también entrando después
// (Renier, 2026-12-30: «a mi me llego el correo, pero a mi hija
// no»): el general vivía solo en memoria y en data/correo.json,
// disco efímero de Render; al redesplegar o dormirse el servidor
// desaparecía y quien entraba después no lo veía, aunque entrara
// con su nombre de siempre. Ahora el general viaja también en el
// respaldo del aparato de cada cual (como las pullas) y al volver
// cualquier jugador que lo recibió se resiembra en el servidor,
// pa' que le llegue a quien entre después. Solo se resiembran
// correos del Fundador, que es quien escribe el general.
function mergeCorreoGeneralFromBackup(backup) {
  const raw = backup && Array.isArray(backup.correoGeneral) ? backup.correoGeneral : [];
  if (!raw.length) return 0;
  const known = new Set(correoGeneral.map((m) => m.id));
  let added = 0;
  for (const m of raw) {
    const clean = sanitizeMailMsg(m, 'general');
    if (!clean || known.has(clean.id)) continue;
    if (!esFundador({ name: clean.fromName })) continue;
    known.add(clean.id);
    correoGeneral.push(clean);
    added += 1;
  }
  if (added) {
    correoGeneral = correoGeneral.sort((a, b) => a.at - b.at).slice(-50);
    saveCorreoSoon();
  }
  return added;
}
function sanitizeInbox(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set(); const out = [];
  for (const m of raw) {
    const clean = sanitizeMailMsg(m, 'individual');
    if (!clean || seen.has(clean.id)) continue;
    seen.add(clean.id); out.push(clean);
    if (out.length >= 50) break;
  }
  return out;
}
function sanitizeMailIds(raw) {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.map((x) => String(x || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64)).filter(Boolean))].slice(-200);
}
function ensureMail(w) {
  if (!w) return w;
  w.inbox = sanitizeInbox(w.inbox);
  w.mailRead = sanitizeMailIds(w.mailRead);
  w.mailDeleted = sanitizeMailIds(w.mailDeleted);
  if (!Array.isArray(w.mailSendTimes)) w.mailSendTimes = [];
  return w;
}
function mailRecipients(forWallet) {
  if (!esFundador(forWallet)) return [];
  return [...wallets.values()]
    .filter((w) => !w.bot && !w.mergedIntoPid && !BOT_NAMES.includes(w.name) && w.pid !== forWallet.pid)
    .map((w) => ({ id: ensurePublicId(w), name: w.name }))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
}
function inboxFor(w) {
  ensureMail(w);
  const deleted = new Set(w.mailDeleted); const read = new Set(w.mailRead);
  const all = [...correoGeneral, ...w.inbox]
    .filter((m) => !deleted.has(m.id))
    .sort((a, b) => b.at - a.at).slice(0, 50);
  return all.map((m) => ({ ...m, read: read.has(m.id) }));
}
function mailPayload(w) {
  const inbox = inboxFor(w);
  return { inbox, unread: inbox.filter((m) => !m.read).length, canSend: esFundador(w), recipients: mailRecipients(w) };
}
function notifyMail(walletsToNotify) {
  const sentWs = new Set();
  const avisar = (ws, pid) => {
    if (!pid || !ws || ws.readyState !== 1 || sentWs.has(ws)) return;
    if (walletsToNotify && !walletsToNotify.has(pid)) return;
    const w = wallets.get(pid);
    if (!w || w.mergedIntoPid) return;
    sentWs.add(ws);
    try { ws.send(JSON.stringify({ type: 'mailNotice', text: i18nMsg('k1533') })); } catch (e) { /* socket cerrado */ }
    try { ws.send(JSON.stringify(pullaPayload(w))); } catch (e) { /* idem */ }
  };
  for (const entry of presence.values()) avisar(entry.ws, entry.pid);
  // También a quien está sentado o mirando en una sala, aunque su
  // presencia de sala general haya quedado vieja o sin pid: el
  // correo le llega ahí mismo, sin salir de la partida.
  for (const room of rooms.values()) {
    for (const p of room.players.values()) {
      if (!p.bot && p.connected) avisar(p.ws, p.pid);
    }
  }
}
function sendInternalMail(sender, raw) {
  ensureMail(sender);
  if (!esFundador(sender)) return { ok: false, message: i18nMsg('k1544') };
  const subject = censorText(String((raw && raw.subject) || '').trim(), 80);
  const body = censorText(String((raw && raw.body) || '').trim(), 2000);
  if (!subject || !body) return { ok: false, message: i18nMsg('k1539') };
  const now = pullaNow();
  sender.mailSendTimes = (sender.mailSendTimes || []).filter((t) => now - t < 3600000);
  if (sender.mailSendTimes.length >= 30) return { ok: false, message: i18nMsg('k1550') };
  const msg = { id: 'm' + now.toString(36) + crypto.randomBytes(4).toString('hex'),
    fromName: sender.name, subject, body, at: now };
  if (raw && raw.scope === 'individual') {
    const target = walletByPublicId(raw.targetId);
    if (!target || target.mergedIntoPid || target.bot || BOT_NAMES.includes(target.name)) {
      return { ok: false, message: i18nMsg('k1542') };
    }
    ensureMail(target);
    target.inbox = [...target.inbox, { ...msg, scope: 'individual' }].slice(-50);
    target.updatedAt = now;
    sender.mailSendTimes.push(now); sender.updatedAt = now;
    saveWalletsSoon();
    notifyMail(new Set([target.pid]));
    return { ok: true, scope: 'individual', toName: target.name, message: i18nMsg('k1532', { p0: target.name }) };
  }
  correoGeneral = [...correoGeneral, { ...msg, scope: 'general' }].slice(-50);
  sender.mailSendTimes.push(now); sender.updatedAt = now;
  saveCorreoSoon(); saveWalletsSoon();
  notifyMail(null);
  return { ok: true, scope: 'general', message: i18nMsg('k1531') };
}
function markMailRead(w, id, all) {
  ensureMail(w);
  const ids = all ? inboxFor(w).map((m) => m.id) : [String(id || '')];
  for (const x of ids) if (x && !w.mailRead.includes(x)) w.mailRead.push(x);
  w.mailRead = sanitizeMailIds(w.mailRead); w.updatedAt = pullaNow(); saveWalletsSoon();
  return true;
}
function deleteMail(w, id) {
  ensureMail(w);
  const clean = String(id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  if (!clean) return false;
  w.inbox = w.inbox.filter((m) => m.id !== clean);
  if (!w.mailDeleted.includes(clean)) w.mailDeleted.push(clean);
  w.mailDeleted = sanitizeMailIds(w.mailDeleted); w.updatedAt = pullaNow(); saveWalletsSoon();
  return true;
}
// Chat de la sala general: últimos 50 en memoria, filtro de
// palabras y antispam; solo nombre, sin fotos.
let generalChat = [];
const generalChatTimes = new Map();
function sendGeneralChat(sender, rawText) {
  const text = censor(String(rawText || '').trim()).slice(0, 300);
  if (!text) return { ok: false };
  const now = Date.now();
  if (now - (generalChatTimes.get(sender.pid) || 0) < 1500) return { ok: false, message: i18nMsg('k1550') };
  generalChatTimes.set(sender.pid, now);
  const msg = { id: 'c' + now.toString(36) + crypto.randomBytes(3).toString('hex'),
    fromName: sender.name, fromId: ensurePublicId(sender), text, at: now };
  generalChat = [...generalChat, msg].slice(-50);
  for (const entry of presence.values()) {
    if (entry.ws && entry.ws.readyState === 1) sendToPresence(entry, { type: 'generalChat', message: msg });
  }
  return { ok: true, message: msg };
}

// Chat privado entre amigos (Renier, 2026-12-30: «por ahi
// solicitaran amistad y hablaran en privado o por el chat de la
// sala»): en Comunicación se solicita amistad y, ya amigos, se
// habla en privado o en el chat de la sala. Sin amistad no hay
// privado; bloqueados fuera. Solo nombre, sin fotos.
function sanitizePrivateChats(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set(); const out = [];
  for (const m of raw) {
    if (!m || typeof m !== 'object') continue;
    const id = String(m.id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
    const withId = sanitizePublicId(m.withId);
    const text = censor(String(m.text || '').trim()).slice(0, 300);
    if (!id || !withId || !text || seen.has(id)) continue;
    seen.add(id);
    const atNum = Number(m.at);
    out.push({ id, withId, withName: censor(String(m.withName || '').trim()).slice(0, 20),
      fromName: censor(String(m.fromName || '').trim()).slice(0, 20), mine: !!m.mine, text,
      at: Number.isFinite(atNum) && atNum > 0 ? atNum : pullaNow() });
    if (out.length >= 200) break;
  }
  return out.sort((a, b) => a.at - b.at).slice(-200);
}
function ensurePrivate(w) {
  if (!w) return w;
  w.privateChats = sanitizePrivateChats(w.privateChats);
  w.privateRead = sanitizeMailIds(w.privateRead);
  return w;
}
function commPeople(w) {
  return [...wallets.values()]
    .filter((x) => !x.bot && !x.mergedIntoPid && !BOT_NAMES.includes(x.name) && x.pid !== w.pid)
    .map((x) => ({ id: ensurePublicId(x), name: x.name,
      friendState: friendStateFor(w, x.pid, ensurePublicId(x), x.name) }))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
}
const privateChatTimes = new Map();
function sendPrivateChat(sender, targetId, rawText) {
  const target = walletByPublicId(targetId);
  if (!target || target.mergedIntoPid || target.bot || BOT_NAMES.includes(target.name)) return { ok: false, message: i18nMsg('k1542') };
  if (friendStateFor(sender, target.pid, ensurePublicId(target), target.name) !== 'amigos') {
    return { ok: false, message: i18nMsg('k1560') };
  }
  const text = censor(String(rawText || '').trim()).slice(0, 300);
  if (!text) return { ok: false };
  const now = Date.now();
  if (now - (privateChatTimes.get(sender.pid) || 0) < 1000) return { ok: false, message: i18nMsg('k1550') };
  privateChatTimes.set(sender.pid, now);
  const id = 'p' + now.toString(36) + crypto.randomBytes(3).toString('hex');
  ensurePrivate(sender); ensurePrivate(target);
  const mine = { id, withId: ensurePublicId(target), withName: target.name, fromName: sender.name, mine: true, text, at: now };
  const theirs = { id, withId: ensurePublicId(sender), withName: sender.name, fromName: sender.name, mine: false, text, at: now };
  sender.privateChats = [...sender.privateChats, mine].slice(-200);
  target.privateChats = [...target.privateChats, theirs].slice(-200);
  sender.updatedAt = now; target.updatedAt = now;
  saveWalletsSoon();
  for (const entry of presence.values()) {
    if (entry.pid === target.pid && entry.ws && entry.ws.readyState === 1) {
      sendToPresence(entry, { type: 'privateChat', message: theirs, fromName: sender.name, text: i18nMsg('k1559', { p0: sender.name }) });
      sendToPresence(entry, pullaPayload(target));
    }
  }
  return { ok: true, message: mine };
}
function markPrivateRead(w, withId) {
  ensurePrivate(w);
  for (const m of w.privateChats) {
    if (!m.mine && (!withId || m.withId === withId) && !w.privateRead.includes(m.id)) w.privateRead.push(m.id);
  }
  w.privateRead = sanitizeMailIds(w.privateRead); w.updatedAt = pullaNow(); saveWalletsSoon();
  return true;
}
function privatePayload(w) {
  ensurePrivate(w);
  const read = new Set(w.privateRead);
  return { messages: w.privateChats.slice(), unread: w.privateChats.filter((m) => !m.mine && !read.has(m.id)).length };
}
function pullaPayload(w) {
  const cal = pullaCalendarInfo(w);
  const table = pullaTable(w.pid);
  const ranking = rankingTable(w.pid);
  const generalStats = generalStatsTable(w.pid);
  const stats = ensureStats(w);
  const streaks = ensureStreaks(w);
  const versus = versusTable(w);
  return {
    type: 'pulla', build: BUILD, pid: w.pid, name: w.name, balance: w.balance, lifetime: w.lifetime, wins: w.wins,
    streak: w.streak, canClaim: cal.canClaim, cycleDay: cal.cycleDay, claimedInCycle: cal.claimedInCycle,
    todayReward: cal.todayReward, calendar: PULLA_CALENDAR,
    rank: rankOf(w.lifetime),
    racks: { catalog: PULLA_RACKS, owned: racksEfectivos(w), selected: rackEquipado(w) },
    founder: esFundador(w),
    socioFundador: esSocioFundador(w),
    socioRegalo: socioRegaloPayload(w),
    phrases: { premium: FRASES_PREMIUM, owned: frasesPremiumEfectivas(w) },
    stickers: { catalog: STICKERS_TIENDA, owned: stickersEfectivos(w) },
    tapetes: { catalog: TAPETES_PREMIUM, owned: tapetesEfectivos(w) },
    marcos: { catalog: MARCOS_AVATAR, owned: marcosEfectivos(w), selected: marcoEquipado(w) }, fichas:{catalog:FICHAS_ESPECIALES,owned:cosmeticosEfectivos(w,'ficha'),selected:cosmeticoEquipado(w,'ficha')}, insignias:{catalog:INSIGNIAS_JUGADOR,owned:cosmeticosEfectivos(w,'insignia'),selected:cosmeticoEquipado(w,'insignia')}, placas:{catalog:PLACAS_NOMBRE,owned:cosmeticosEfectivos(w,'placa'),selected:cosmeticoEquipado(w,'placa')},
    table: table.top, yourPos: table.yourPos, tableTotal: table.total,
    stats: { ...stats }, totalTantos: Math.min(10000000, Math.max(0, Math.floor(Number(w.totalTantos) || 0))), recentResults: ensureRecentResults(w).map((r) => { const { replay, ...rest } = r; return { ...rest, hasReplay: !!replay }; }), playerCode: ensurePlayerCode(w), winStreak: streaks.winStreak, bestWinStreak: streaks.bestWinStreak, lastMatchAt: streaks.lastMatchAt, versus, ranking: ranking.top, rankingPos: ranking.yourPos, rankingTotal: ranking.total, generalStats: generalStats.rows, generalStatsTotal: generalStats.total,
    friends: friendsPayload(w), mail: mailPayload(w), generalChat: generalChat.slice(), commPeople: commPeople(w), privateChat: privatePayload(w), campeonesFavoritas: ensureCampeonesFavoritas(w).slice(),
    backup: { balance: w.balance, lifetime: w.lifetime, streak: w.streak, lastClaim: w.lastClaim, owned: racksOwned(w).slice(), rack: rackEquipado(w), phrasesOwned: frasesPremiumOwned(w).slice(), stickersOwned: stickersOwned(w).slice(), tapetesOwned: tapetesOwned(w).slice(), tapetesComprados: tapetesComprados(w).slice(), framesOwned: marcosOwned(w).slice(), frame: marcoEquipado(w), tilesOwned:cosmeticosOwned(w,'ficha').slice(),tileStyle:cosmeticoEquipado(w,'ficha'),badgesOwned:cosmeticosOwned(w,'insignia').slice(),badge:cosmeticoEquipado(w,'insignia'),platesOwned:cosmeticosOwned(w,'placa').slice(),plate:cosmeticoEquipado(w,'placa'), wins: w.wins, stats: { ...stats }, versus: ensureVersus(w), recentResults: ensureRecentResults(w), totalTantos: Math.min(10000000, Math.max(0, Math.floor(Number(w.totalTantos) || 0))), winStreak: streaks.winStreak, bestWinStreak: streaks.bestWinStreak, lastMatchAt: streaks.lastMatchAt, playerCode: ensurePlayerCode(w), avatar: validAvatar(w.avatar), publicId: ensurePublicId(w), friends: stripFriendPids(ensureFriends(w).friends, 'since'), friendReqIn: stripFriendPids(w.friendReqIn, 'at'), friendReqOut: stripFriendPids(w.friendReqOut, 'at'), blockedFriends: stripFriendPids(w.blockedFriends, 'at'), friendRemoved: stripFriendPids(w.friendRemoved, 'at'), friendReqRejected: stripFriendPids(w.friendReqRejected, 'at'), friendReqTimes: w.friendReqTimes.slice(), mergedIntoPid: ensureMerged(w).mergedIntoPid, mergedIntoName: w.mergedIntoName, mergedAt: w.mergedAt, mergedFromPids: w.mergedFromPids.slice(), mergedCodes: w.mergedCodes.slice(), mergedPublicIds: w.mergedPublicIds.slice(), socioFundadorGift: ensureSocio(w), socioAvisoVisto: !!w.socioAvisoVisto, inbox: ensureMail(w).inbox.slice(), mailRead: w.mailRead.slice(), mailDeleted: w.mailDeleted.slice(), correoGeneral: correoGeneral.slice(), privateChats: ensurePrivate(w).privateChats.slice(), privateRead: w.privateRead.slice(), campeonesFavoritas: ensureCampeonesFavoritas(w).slice() },
  };
}
function sendPulla(player) {
  const w = walletOf(player);
  if (w && player.ws && player.ws.readyState === 1) send(player, pullaPayload(w));
}
// Animación de la Pulla (Renier, 2026-12-26): cada premio viaja con
// su tipo para que el cliente anime la variante que toca: 'diaria'
// (lluvia suave), 'partida' (moneda girando tras la celebración) o
// 'tiempo' (se acumula en silencio y se anuncia al salir de la data,
// nunca en mitad de la jugada). Si el premio cruza un rango, viaja
// newRank y el cliente presenta la nueva categoría con explosión
// dorada. El saldo ya va en el mensaje 'pulla' anterior.
function awardPulla(player, amount, reason, kind = 'partida') {
  if (!player || player.bot) return 0;
  const w = walletOf(player);
  if (!w || !amount) return 0;
  const rankBefore = rankOf(w.lifetime).name;
  w.balance += amount; w.lifetime += amount; w.updatedAt = pullaNow();
  const rankAfter = rankOf(w.lifetime).name;
  saveWalletsSoon();
  sendPulla(player);
  if (kind && player.ws && player.ws.readyState === 1) {
    send(player, { type: 'pullaReward', amount, reason, kind, balance: w.balance, newRank: rankAfter !== rankBefore ? rankAfter : null });
  }
  return amount;
}
function claimDaily(player) {
  const w = walletOf(player);
  if (!w) return;
  const cal = pullaCalendarInfo(w);
  if (!cal.canClaim) { sendPulla(player); return; }
  w.streak = cal.nextStreak; w.lastClaim = cal.today;
  awardPulla(player, cal.todayReward, i18nMsg('k1017',{p0:(cal.cycleDay)}), 'diaria');
}
function buyRack(player, rackId) {
  const w = walletOf(player);
  if (!w) return;
  const rack = PULLA_RACKS.find((r) => r.id === rackId);
  if (!rack) { sendPulla(player); return; }
  ensureSocioFundador(w);
  if (esFundador(w)) { w.rack = rack.id; w.updatedAt = pullaNow(); saveWalletsSoon(); sendPulla(player); send(player, { type: 'chatNotice', text: i18nMsg('k1498',{p0:(rack.name)}) }); return; }
  if (racksOwned(w).includes(rack.id)) { w.rack = rack.id; saveWalletsSoon(); sendPulla(player); return; }
  if (w.balance < rack.price) { send(player, { type: 'chatNotice', text: i18nMsg('k1018',{p0:(rack.name),p1:(rack.price),p2:(w.balance)}) }); sendPulla(player); return; }
  w.balance -= rack.price; w.owned.push(rack.id); w.rack = rack.id; w.updatedAt = pullaNow();
  saveWalletsSoon();
  sendPulla(player);
  send(player, { type: 'chatNotice', text: i18nCat(i18nCat('¡', rack.name), i18nMsg('k1019')) });
}
function buyPhrase(player, phraseId) {
  const w = walletOf(player);
  if (!w) return;
  const price = FRASES_PREMIUM[phraseId];
  if (!price || frasesPremiumOwned(w).includes(phraseId)) { sendPulla(player); return; }
  if (esFundador(w)) { sendPulla(player); send(player, { type: 'chatNotice', text: i18nMsg('k1020') }); return; }
  if (w.balance < price) { send(player, { type: 'chatNotice', text: i18nMsg('k1021',{p0:(price),p1:(w.balance)}) }); sendPulla(player); return; }
  w.balance -= price; w.phrasesOwned.push(phraseId); w.updatedAt = pullaNow();
  saveWalletsSoon(); sendPulla(player);
  send(player, { type: 'chatNotice', text: i18nMsg('k1022',{p0:(REACCIONES_FINAL[phraseId].text)}) });
}
function buySticker(player, stickerId) {
  const w = walletOf(player);
  if (!w) return;
  const st = STICKERS_TIENDA.find((t) => t.id === stickerId);
  if (!st) { sendPulla(player); return; }
  if (stickersOwned(w).includes(st.id)) { sendPulla(player); return; }
  if (esFundador(w)) { sendPulla(player); send(player, { type: 'chatNotice', text: i18nMsg('k1492') }); return; }
  if (w.balance < st.price) { send(player, { type: 'chatNotice', text: i18nMsg('k1493',{p0:(st.price),p1:(w.balance)}) }); sendPulla(player); return; }
  w.balance -= st.price; w.stickersOwned.push(st.id); w.updatedAt = pullaNow();
  saveWalletsSoon(); sendPulla(player);
  send(player, { type: 'chatNotice', text: i18nMsg('k1491',{p0:(st.name)}) });
}
function buyTapete(player, tapeteId) {
  const w = walletOf(player);
  if (!w) return;
  const tap = TAPETES_PREMIUM.find((t) => t.id === tapeteId);
  if (!tap) { sendPulla(player); return; }
  ensureSocioFundador(w);
  const gift = ensureSocio(w);
  if (gift && gift.elegido && tap.id === gift.tapete) { sendPulla(player); send(player, { type: 'chatNotice', text: i18nMsg('k1023',{p0:(tap.name)}) }); return; }
  if (gift && !gift.elegido && tap.id === gift.tapete) { sendPulla(player); send(player, { type: 'chatNotice', text: i18nMsg('k1024',{p0:(tap.name)}) }); return; }
  if (tapetesOwned(w).includes(tap.id)) { sendPulla(player); return; }
  if (esFundador(w)) { sendPulla(player); send(player, { type: 'chatNotice', text: i18nMsg('k1025',{p0:(tap.name)}) }); return; }
  if (w.balance < tap.price) { send(player, { type: 'chatNotice', text: i18nMsg('k1018',{p0:(tap.name),p1:(tap.price),p2:(w.balance)}) }); sendPulla(player); return; }
  w.balance -= tap.price; w.tapetesOwned.push(tap.id); if (!tapetesComprados(w).includes(tap.id)) w.tapetesComprados.push(tap.id); w.updatedAt = pullaNow();
  saveWalletsSoon(); sendPulla(player);
  send(player, { type: 'chatNotice', text: i18nCat(i18nCat('¡', tap.name), i18nMsg('k1026')) });
}
function buyMarco(player, marcoId) {
  const w = walletOf(player);
  if (!w) return;
  const marco = MARCOS_AVATAR.find((m) => m.id === marcoId);
  if (!marco) { sendPulla(player); return; }
  if (marco.founderOnly && !esFundador(w)) { send(player, { type: 'chatNotice', text: i18nMsg('k1027',{p0:(marco.name)}) }); sendPulla(player); return; }
  if (esFundador(w)) { w.frame = marco.id; w.updatedAt = pullaNow(); saveWalletsSoon(); sendPulla(player); send(player, { type: 'chatNotice', text: i18nMsg('k1028',{p0:(marco.name)}) }); return; }
  if (marcosOwned(w).includes(marco.id)) { w.frame = marco.id; saveWalletsSoon(); sendPulla(player); return; }
  if (w.balance < marco.price) { send(player, { type: 'chatNotice', text: i18nMsg('k1018',{p0:(marco.name),p1:(marco.price),p2:(w.balance)}) }); sendPulla(player); return; }
  w.balance -= marco.price; w.framesOwned.push(marco.id); w.frame = marco.id; w.updatedAt = pullaNow();
  saveWalletsSoon(); sendPulla(player);
  send(player, { type: 'chatNotice', text: i18nCat(i18nCat('¡', marco.name), i18nMsg('k1029')) });
}
function selectMarco(player, marcoId) {
  const w = walletOf(player);
  if (!w) return;
  if (!marcoId || marcoId === 'ninguno') { w.frame = null; w.updatedAt = pullaNow(); saveWalletsSoon(); sendPulla(player); return; }
  if (!marcosEfectivos(w).includes(marcoId)) { sendPulla(player); return; }
  w.frame = marcoId; w.updatedAt = pullaNow();
  saveWalletsSoon(); sendPulla(player);
}
function buyCosmetico(player,kind,id){const w=walletOf(player);if(!w||!COSMETICOS[kind])return;const c=COSMETICOS[kind];const item=c.catalog.find(x=>x.id===id);if(!item){sendPulla(player);return;}if(esFundador(w)){w[c.selField]=item.id;w.updatedAt=pullaNow();saveWalletsSoon();sendPulla(player);send(player,{type:'chatNotice',text:i18nMsg('k1030',{p0:(item.name)})});return;}if(cosmeticosOwned(w,kind).includes(item.id)){w[c.selField]=item.id;saveWalletsSoon();sendPulla(player);return;}if(w.balance<item.price){send(player,{type:'chatNotice',text:i18nMsg('k1031',{p0:(item.name),p1:(item.price),p2:(w.balance)})});sendPulla(player);return;}w.balance-=item.price;w[c.ownedField].push(item.id);w[c.selField]=item.id;w.updatedAt=pullaNow();saveWalletsSoon();sendPulla(player);send(player,{type:'chatNotice',text:i18nCat(i18nCat('¡',item.name),i18nMsg('k1032'))});}
function selectCosmetico(player,kind,id){const w=walletOf(player);if(!w||!COSMETICOS[kind])return;const c=COSMETICOS[kind];if(!id||id==='ninguno'){w[c.selField]=null;w.updatedAt=pullaNow();saveWalletsSoon();sendPulla(player);return;}if(!cosmeticosEfectivos(w,kind).includes(id)){sendPulla(player);return;}w[c.selField]=id;w.updatedAt=pullaNow();saveWalletsSoon();sendPulla(player);}
function selectRack(player, rackId) {
  const w = walletOf(player);
  if (!w || !racksEfectivos(w).includes(rackId)) { sendPulla(player); return; }
  w.rack = rackId; w.updatedAt = pullaNow();
  saveWalletsSoon();
  sendPulla(player);
}
// Ranking de la mesa: se cuenta por partido terminado de tantos
// (Dos Pa' Dos, 1 contra 1 y Sólo pa' sólo), no por data. Cada
// jugador humano del bando ganador suma una ganada (en parejas, los
// dos) y cada humano del bando perdedor una perdida; pollona,
// zapato y Culillo suman una vez por partido a cada ganador cuando
// ocurren, con las definiciones de siempre (pollona: rival a cero,
// que en el marcador de la sala sigue contando como dos partidas
// ganadas; zapato: rival que solo sumó en una mano; Culillo:
// remontar cuando al otro le faltaban 10 tantos o menos). Carga
// Tasajo y La Quincena no entran en este ranking. La victoria por
// abandono cuenta ganada/perdida, sin pollona, zapato ni Culillo.
function recordMatchStats(room, marks) {
  const mode = room.settings.mode;
  if (!['parejas', '1v1', 'solo'].includes(mode)) return false;
  const sides = G.sidesOf(mode, seatCountFor(mode));
  const pollona = !!(marks.pollonaSides && marks.pollonaSides.length);
  const zapato = !!(marks.zapatoSides && marks.zapatoSides.length);
  const culillo = !!marks.culillo;
  // Humanos por bando, para el ranking y para el cara a cara.
  const humans = {}; // side -> [{ p, w }]
  for (const [side, seats] of Object.entries(sides)) {
    humans[side] = [];
    for (const seat of seats) {
      const p = participantAtSeat(room, seat);
      if (!p || p.bot) continue; // las máquinas fuera
      const w = p.pid ? wallets.get(p.pid) : walletOf(p);
      if (w) humans[side].push({ p, w });
    }
  }
  const winnerSide = String(marks.winnerSide);
  // Abandonar contra máquinas no castiga estadísticas: si el bando
  // ganador no tiene humanos, no hay derrota que anotar.
  if (marks.abandon && !(humans[winnerSide] || []).length) return false;
  for (const [side, list] of Object.entries(humans)) {
    const wonSide = String(side) === winnerSide;
    for (const { p, w } of list) {
      const st = ensureStats(w);
      if (wonSide) {
        st.won += 1;
        if (pollona) st.pollonas += 1;
        if (zapato) st.zapatos += 1;
        if (culillo) st.culillos += 1;
      } else st.lost += 1;
      // Racha de Mi Dominó: solo cuenta contra rivales humanos (si
      // el otro bando es todo máquinas, ni sube ni se corta, aunque
      // la ganada/perdida del ranking se anote como hasta ahora).
      // Ganar suma a la racha y guarda la mejor; perder (también
      // por abandono) la corta. La fecha de la última partida se
      // anota siempre que el partido cuenta en estas estadísticas.
      ensureStreaks(w);
      const rivalHumans = wonSide
        ? Object.entries(humans).some(([s2, list2]) => String(s2) !== String(side) && list2.length > 0)
        : (humans[winnerSide] || []).length > 0;
      if (rivalHumans) {
        if (wonSide) { w.winStreak += 1; if (w.winStreak > w.bestWinStreak) w.bestWinStreak = w.winStreak; }
        else w.winStreak = 0;
        // Tantos acumulados de Mi Dominó (desde esta versión, empieza
        // en 0): suma de los tantos de tu bando al terminar partidos
        // de tantos contra humanos. Contra máquinas no suma.
        w.totalTantos = Math.min(10000000, Math.max(0, Math.floor(Number(w.totalTantos) || 0)) + Math.max(0, Math.floor(Number((marks.sideScores || {})[side]) || 0)));
      }
      w.lastMatchAt = new Date(pullaNow()).toISOString();
      // Últimos resultados: automático, una sola vez por partido
      // (id del partido; reconectar no duplica) y máximo 10.
      {
        const recent = ensureRecentResults(w);
        const matchId = String(marks.matchId || ('m' + pullaNow() + '-' + crypto.randomBytes(6).toString('hex'))).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
        if (!recent.some((r) => r.id === matchId)) {
          const rivalNames = [];
          for (const [s2, seats2] of Object.entries(sides)) {
            if (String(s2) === String(side)) continue;
            if (wonSide || String(s2) === winnerSide) {
              for (const seat2 of seats2) {
                const rp = participantAtSeat(room, seat2);
                const rn = (marks.names && marks.names[seat2]) || (rp && rp.name);
                if (rn && !rivalNames.includes(rn)) rivalNames.push(rn);
              }
            }
          }
          const scores = marks.sideScores || {};
          const otherScores = Object.entries(scores).filter(([s2]) => String(s2) !== String(side)).map(([, v]) => Number(v) || 0);
          recent.unshift({
            id: matchId, at: w.lastMatchAt,
            rival: rivalNames.join(' + ') || i18nMsg('k0135'),
            myScore: Number(scores[side]) || 0,
            rivalScore: wonSide ? Math.max(0, ...otherScores) : (Number(scores[winnerSide]) || 0),
            won: wonSide, mode, target: [100, 150, 200].includes(Number(room.settings.target)) ? Number(room.settings.target) : 150,
            seat: p.seat, replay: sanitizeReplay(marks.replay),
          });
          w.recentResults = recent.slice(0, 10);
        }
      }
      // Cara a cara: contra cada rival humano del bando contrario.
      // En Sólo pa' sólo el ganador suma a favor contra cada
      // perdedor y cada perdedor en contra solo contra el ganador
      // (entre perdedores no hubo vencedor). En parejas, contra los
      // dos rivales. Las máquinas nunca entran.
      // Pollonas y zapatos dados (+) y recibidos (−): pollonaSides y
      // zapatoSides llevan los bandos víctimas (quedaron a cero /
      // sumaron en una sola mano). El ganador solo suma «dada»
      // contra el rival cuyo bando fue la víctima, y el perdedor
      // solo suma «recibida» si su bando fue la víctima; así el
      // espejo cuadra también en Sólo pa' sólo, donde puede haber
      // perdedores con puntos a los que no se les dio pollona.
      const versus = ensureVersus(w);
      const rivalSides = wonSide
        ? Object.keys(humans).filter((s2) => String(s2) !== winnerSide)
        : [winnerSide];
      const pollonaVictims = new Set((marks.pollonaSides || []).map(String));
      const zapatoVictims = new Set((marks.zapatoSides || []).map(String));
      for (const rs of rivalSides) {
        for (const rival of humans[rs] || []) {
          if (!rival.p.pid || rival.p.pid === p.pid) continue;
          const row = versus[rival.p.pid] || (versus[rival.p.pid] = { name: rival.p.name || i18nMsg('k0009'), won: 0, lost: 0, pollonasGiven: 0, pollonasReceived: 0, zapatosGiven: 0, zapatosReceived: 0, friendId: null });
          row.name = rival.p.name || row.name;
          row.friendId = ensurePublicId(rival.w);
          if (wonSide) {
            row.won += 1;
            if (pollonaVictims.has(String(rs))) row.pollonasGiven += 1;
            if (zapatoVictims.has(String(rs))) row.zapatosGiven += 1;
          } else {
            row.lost += 1;
            if (pollonaVictims.has(String(side))) row.pollonasReceived += 1;
            if (zapatoVictims.has(String(side))) row.zapatosReceived += 1;
          }
        }
      }
      w.updatedAt = pullaNow();
    }
  }
  saveWalletsSoon();
  return true;
}
// Premios de fin de partido (modos de tantos): victoria 25 pullas por
// jugador del bando ganador; pollona +25, zapato +15 y Culillo +25
// de extra. La victoria por abandono paga 15, sin extras.
function awardMatchPullas(room, marks, forced) {
  const mode = room.settings.mode;
  const sides = G.sidesOf(mode, (isQuincena(room) || isLongana(room)) ? matchCount(room) : seatCountFor(mode));
  const winSeats = sides[marks.winnerSide] || [];
  let amount = 25; const extras = [];
  if (forced && forced.abandonSeat !== undefined) amount = 15;
  else if (room.match && room.match.abandonedSeats && room.match.abandonedSeats.length) {
    // Hubo un abandono en un modo individual: victoria limpia, sin
    // inventar extras de pollona/zapato/Culillo.
  } else {
    if (marks.pollonaSides && marks.pollonaSides.length) { amount += 25; extras.push(i18nMsg('k1033')); }
    if (marks.zapatoSides && marks.zapatoSides.length) { amount += 15; extras.push(i18nMsg('k1034')); }
    if (marks.culillo) { amount += 25; extras.push(i18nMsg('k1035')); }
  }
  winSeats.forEach((seat) => {
    const p = playerAtSeat(room, seat);
    const snap = participantAtSeat(room, seat);
    if (snap && !snap.bot) {
      const w = snap.pid ? wallets.get(snap.pid) : null;
      if (w) w.wins += 1;
      if (p && !p.bot) awardPulla(p, amount, i18nMsg('k1036',{p0:((extras.length ? ' (' + extras.join(', ') + ')' : ''))}));
      else if (w) { w.balance += amount; w.lifetime += amount; saveWalletsSoon(); }
    }
  });
  return amount;
}
// Tiempo en la mesa: 1 pulla por cada 30 s sentado en una partida en
// curso (2 por minuto), con tope diario para que nadie farmee sin jugar.
setInterval(() => {
  const today = canaryDateStr(pullaNow());
  for (const room of rooms.values()) {
    if (!ACTIVE_PHASES.includes(room.phase)) continue;
    for (const p of room.players.values()) {
      if (p.bot || !p.connected || p.seat === null || p.seat === undefined) continue;
      const w = walletOf(p);
      if (!w) continue;
      if (w.timeDay !== today) { w.timeDay = today; w.timeEarned = 0; }
      if (w.timeEarned >= PULLA_TIME_CAP) continue;
      w.timeEarned += 1;
      awardPulla(p, 1, i18nMsg('k1037'), 'tiempo');
    }
  }
}, PULLA_TICK_MS);

function makeCode() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code;
  do { code = Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join(''); } while (rooms.has(code));
  return code;
}

function seatCountFor(mode) { return mode === '1v1' ? 2 : 4; }
// La Quincena (Renier, 2026-12-22): el anfitrión elige mesa de 2, 3 o
// 4 jugadores; por defecto 2, para jugar mano a mano sin que la mesa
// salga «para 4» ni se rellene con máquinas salvo que él lo active.
function seatCapacity(room) {
  if (isQuincena(room) || room.settings.mode === 'longana') return [2, 3, 4].includes(room.settings.players) ? room.settings.players : 2;
  return seatCountFor(room.settings.mode);
}
// Carga Tasajo (modalidad de Renier, 2026-12-21): 2 a 4 jugadores sin
// completar la mesa, 4 fichas cada uno, salida discutida con una ficha
// del resto, robar hasta llevar y, si se acaban las de la mesa, robarle
// a ciegas al de la derecha. Sin tantos y sin celebración: el último pierde.
function isTasajo(room) { return room.settings.mode === 'tasajo'; }
// La Quincena (modalidad preferida de Renier, dictada el 2026-12-21):
// 2, 3 o 4 jugadores individual, 10 fichas cada uno, dormidas fuera.
// Primera data: se canta doble nueve, doble ocho… y sale quien tenga
// el doble cantado, que se juega por las 4 cabezas (cruz). Cada jugada
// suma las cabezas abiertas; los dobles cuentan sus dos caras mientras
// les quede un lado libre. Se anota solo si la suma es 5 o múltiplo de
// 5, con tope de 45 por jugada. Pegarse: +10 y los extremos si suman
// múltiplo de 5, y le toca la salida de la siguiente data, que es
// libre (cualquier ficha buscando múltiplo de 5). Tranque: sale la
// mano más bajita y no se anota nada por el tranque.
function isQuincena(room) { return room.settings.mode === 'quincena'; }
// La Longana (de longaniza, dictada por Renier el 2026-12-22; montada
// el 2026-12-28 porque no estaba instalada): 2, 3 o 4 jugadores
// individual, 10 fichas cada uno, el resto dormido sin robo. En el
// centro va la ficha de salida y cada jugador es dueño del brazo de
// la cruz que apunta a su lado. En tu turno juegas en tu propio brazo
// o en el brazo de otro que haya pasado y siga abierto; si no llevas
// te pasas sin robar (toc toc) y tu brazo queda abierto pa' que los
// demás descarguen en él. El brazo abierto se cierra cuando su dueño
// juega en él (si otro descarga, sigue abierto: decisión a veredicto
// de Renier). Dobles atravesados sobre su brazo, sin ramas nuevas:
// máximo un extremo por jugador. Fin de mano pegándose o tranque
// (gana la mano más bajita); el ganador suma los tantos que les
// quedaron a los demás. Partida a 100 tantos. Primera mano sale el
// doble más alto al centro; en las siguientes sale el ganador de la
// mano anterior (y en la revancha, el ganador del partido) con la
// ficha que quiera al centro: si no es doble, los brazos arrancan
// casando con cualquiera de sus dos números (decisión a veredicto).
function isLongana(room) { return room.settings.mode === 'longana'; }
function lDirsFor(n) { return n === 2 ? ['S', 'N'] : n === 3 ? ['S', 'E', 'N'] : ['S', 'E', 'N', 'W']; }
function lCenterValues(board) { return board.center[0] === board.center[1] ? [board.center[0]] : board.center.slice(); }
function lNewBoard(center, n, abandoned) {
  const dirs = lDirsFor(n);
  return {
    center: center.slice(),
    arms: Array.from({ length: n }, (_, owner) => ({
      owner, dir: dirs[owner], open: null, tiles: [],
      abierto: !!(abandoned && abandoned.includes(owner)),
    })),
  };
}
function lArmHeads(board, arm) { return arm.tiles.length ? [arm.open] : lCenterValues(board); }
function lLegalMoves(hand, board, seat) {
  const moves = [];
  if (!board) { hand.forEach((t, idx) => moves.push({ idx, end: 'C', arm: null, head: null })); return moves; }
  hand.forEach((t, idx) => {
    for (const arm of board.arms) {
      if (arm.owner !== seat && !arm.abierto) continue; // solo tu brazo o brazo abierto por pase
      for (const head of lArmHeads(board, arm)) {
        if (t[0] === head || t[1] === head) moves.push({ idx, end: 'A' + arm.owner + ':' + head, arm: arm.owner, head });
      }
    }
  });
  return moves;
}
function lApply(board, tile, end, seat) {
  const mEnd = /^A(\d+):(\d+)$/.exec(String(end || ''));
  if (!board || !mEnd) return null;
  const arm = board.arms.find((a) => a.owner === Number(mEnd[1]));
  const head = Number(mEnd[2]);
  if (!arm || (arm.owner !== seat && !arm.abierto)) return null;
  if (!lArmHeads(board, arm).includes(head)) return null;
  if (tile[0] !== head && tile[1] !== head) return null;
  const outer = tile[0] === head ? tile[1] : tile[0];
  const placed = [head, outer];
  arm.tiles.push({ tile: tile.slice(), placed, by: seat });
  arm.open = outer;
  if (arm.owner === seat) arm.abierto = false; // el dueño volvió: su brazo se cierra
  return { board, placed, armDir: arm.dir, owner: arm.owner, head };
}
function lCloneBoard(board) {
  if (!board) return null;
  return { center: board.center.slice(), arms: board.arms.map((a) => ({ ...a, tiles: a.tiles.map((t) => ({ tile: t.tile.slice(), placed: t.placed.slice(), by: t.by })) })) };
}
function lBlocked(handsBySeat, board, active) {
  if (!board) return false;
  // Tranque de verdad: todos los brazos abiertos (ya nadie puede
  // abrir nada nuevo pasando) y nadie lleva en ningún brazo. Si
  // queda un brazo cerrado, su dueño aún puede pasarse y abrirlo,
  // así que la mano sigue.
  if (!board.arms.every((a) => a.abierto)) return false;
  return active.every((seat) => lLegalMoves(handsBySeat[seat] || [], board, seat).length === 0);
}
function lBotChoose(room, seat) {
  const m = room.match;
  const hand = m.hands[seat];
  let moves = lLegalMoves(hand, m.lBoard, seat);
  if (m.forcedTile) moves = moves.filter((x) => G.tileId(hand[x.idx]) === m.forcedTile);
  if (!moves.length) return null;
  let best = null;
  for (const mv of moves) {
    const tile = hand[mv.idx];
    let score = G.tileSum(tile) * 2 + Math.random() * 2;
    if (hand.length === 1) score += 100; // pegarse manda
    if (mv.arm === seat) score += 6; // jugar en tu brazo lo cierra
    if (G.isDouble(tile)) score += 3;
    if (m.lBoard) {
      const outer = tile[0] === mv.head ? tile[1] : tile[0];
      const rest = hand.filter((_, i) => i !== mv.idx);
      if (rest.some((x) => x[0] === outer || x[1] === outer)) score += 4;
    } else if (G.isDouble(tile)) score += 8; // salida al centro: mejor con doble
    if (!best || score > best.score) best = { ...mv, score };
  }
  return best;
}
// Abandono en partida (Renier, 2026-12-24): en modos individuales el
// que abandona queda fuera y los demás siguen; su asiento se recuerda
// para saltarlo en turnos, conteos y victorias.
function abandonedSeats(room) { return (room.match && room.match.abandonedSeats) || []; }
function isAbandonedSeat(room, seat) { return abandonedSeats(room).includes(seat); }
function activeSeats(room) {
  const m = room.match; if (!m) return [];
  const out = [];
  for (let s = 0; s < matchCount(room); s++) {
    if (isAbandonedSeat(room, s)) continue;
    if (isTasajo(room) && m.exited && m.exited.includes(s)) continue;
    out.push(s);
  }
  return out;
}
function nextTurnSeat(room, from) {
  const n = matchCount(room);
  for (let k = 1; k <= n; k++) {
    const s = (from + k) % n;
    if (activeSeats(room).includes(s)) return s;
  }
  return from;
}
function participantAtSeat(room, seat) {
  const p = playerAtSeat(room, seat);
  if (p) return p;
  const snap = room.match && room.match.participants && room.match.participants[seat];
  return snap || null;
}
function clearIdle(room) {
  const m = room && room.match; if (!m) return;
  clearTimeout(m.idleTimer); clearTimeout(m.idleGraceTimer);
  m.idleTimer = null; m.idleGraceTimer = null; m.idle = null;
}
function clearCancelVote(room) {
  const m = room && room.match; if (!m) return;
  clearTimeout(m.cancelVoteTimer); m.cancelVoteTimer = null; m.cancelVote = null;
}
function activeHands(room) {
  const m = room.match;
  return activeSeats(room).map((s) => m.hands[s] || []);
}
function isBlockedActive(room) {
  const m = room.match;
  if (isQuincena(room)) return qBlocked(activeHands(room), m.qBoard);
  if (isLongana(room)) return lBlocked(m.hands, m.lBoard, activeSeats(room));
  return G.isBlocked(activeHands(room), m.ends);
}
function qNewBoard(tile) {
  if (G.isDouble(tile)) {
    return { center: tile.slice(), spinner: true, arms: ['E', 'W', 'N', 'S'].map((dir) => ({ dir, open: tile[0], tiles: [] })) };
  }
  return { center: tile.slice(), spinner: false, arms: [{ dir: 'W', open: tile[0], tiles: [] }, { dir: 'E', open: tile[1], tiles: [] }] };
}
function qArmContribution(arm) {
  if (!arm.tiles.length) return 0;
  const last = arm.tiles[arm.tiles.length - 1];
  return G.isDouble(last.tile) ? last.tile[0] * 2 : last.placed[1];
}
function qSum(board) {
  if (!board) return 0;
  // Sin cruz (salida libre con ficha normal): cuentan las dos
  // cabezas, la del brazo jugado y la que queda libre (9/6 suma 15).
  if (!board.spinner) {
    return board.arms.reduce((s, arm) => s + (arm.tiles.length ? qArmContribution(arm) : arm.open), 0);
  }
  let sum = board.arms.reduce((s, arm) => s + qArmContribution(arm), 0);
  // El doble de la cruz cuenta sus dos caras mientras le quede un
  // lado largo libre: con dos brazos ya jugados deja de contar y
  // solo suman las cabezas de los brazos (ejemplos de Renier:
  // 3/4 suma 4+6=10; 4/9 suma 9+6=15; 3/1 por el otro lado suma
  // 9+1=10; 3/0 por una cabeza libre suma 9+1+0=10).
  const occupied = board.arms.filter((arm) => arm.tiles.length).length;
  if (board.spinner && occupied < 2) sum += board.center[0] * 2;
  return sum;
}
function qScoreForSum(sum) { return sum > 0 && sum % 5 === 0 ? Math.min(sum, 45) : 0; }
function qLegalMoves(hand, board) {
  const moves = [];
  hand.forEach((t, idx) => {
    if (!board) { moves.push({ idx, end: 'E' }); return; }
    for (const arm of board.arms) {
      if (t[0] === arm.open || t[1] === arm.open) moves.push({ idx, end: arm.dir });
    }
  });
  return moves;
}
function qApply(board, tile, dir) {
  if (!board) return { board: qNewBoard(tile), placed: tile.slice(), armDir: G.isDouble(tile) ? 'E' : 'E' };
  const arm = board.arms.find((a) => a.dir === dir) || board.arms.find((a) => tile[0] === a.open || tile[1] === a.open);
  if (!arm || (tile[0] !== arm.open && tile[1] !== arm.open)) return null;
  const outer = tile[0] === arm.open ? tile[1] : tile[0];
  const placed = [arm.open, outer];
  arm.tiles.push({ tile: tile.slice(), placed });
  arm.open = outer;
  return { board, placed, armDir: arm.dir };
}
function qCloneBoard(board) {
  if (!board) return null;
  return { center: board.center.slice(), spinner: board.spinner, arms: board.arms.map((a) => ({ dir: a.dir, open: a.open, tiles: a.tiles.map((t) => ({ tile: t.tile.slice(), placed: t.placed.slice() })) })) };
}
function qBlocked(hands, board) {
  if (!board) return false;
  return hands.every((h) => qLegalMoves(h, board).length === 0);
}
// La máquina de La Quincena: prefiere la jugada que más anota; a
// igualdad, pegarse y soltar puntos.
function qBotChoose(room, seat) {
  const m = room.match;
  const hand = m.hands[seat];
  let moves = qLegalMoves(hand, m.qBoard);
  if (m.forcedTile) moves = moves.filter((x) => G.tileId(hand[x.idx]) === m.forcedTile);
  if (!moves.length) return null;
  let best = null;
  for (const mv of moves) {
    const tile = hand[mv.idx];
    const trial = qCloneBoard(m.qBoard);
    const res = qApply(trial, tile, mv.end);
    if (!res) continue;
    const sum = qSum(res.board);
    const pegado = hand.length === 1;
    let score = (pegado ? 10 + qScoreForSum(sum) : qScoreForSum(sum)) * 10;
    if (pegado) score += 50;
    score += G.tileSum(tile) * 0.2 + Math.random() * 0.5;
    if (!best || score > best.score) best = { ...mv, score };
  }
  return best;
}
function handTarget(room) { return isTasajo(room) ? 4 : 10; }
function matchCount(room) { return room.match && room.match.n ? room.match.n : seatCountFor(room.settings.mode); }
function tasajoActive(room, seat) { const m = room.match; return m && !m.exited.includes(seat); }
function nextActiveSeat(room, from) {
  const m = room.match; const n = matchCount(room);
  for (let k = 1; k <= n; k++) { const s = (from + k) % n; if (!m.exited.includes(s) && !isAbandonedSeat(room, s)) return s; }
  return from;
}
function tasajoStealVictim(room, seat) {
  // Al que está debajo de él, a su derecha: el siguiente jugador activo.
  const v = nextActiveSeat(room, seat);
  return v === seat ? null : v;
}

function newRoom(host) {
  const room = {
    code: makeCode(), publicId: 'reto' + Math.random().toString(36).slice(2, 12), hostId: host.id, createdAt: Date.now(), lastActivity: Date.now(),
    settings: { mode: 'parejas', target: 150, pace: 'clasica', campeones: false, fillBots: false, sinMaquinas: true, players: 2, publicChallenge: false, serie: 'libre' },
    players: new Map(), phase: 'lobby', match: null, wins: {}, prevWinnerSeat: null, reports: [], nextChatId: 1, series: null, rematchProposal: null,
  };
  rooms.set(room.code, room);
  return room;
}

// Serie acordada en la sala (Renier, 2026-12-26): jugando con un
// amigo no podía seguir, propuso cancelar, el amigo no aceptó y
// siguió jugando. Ahora el anfitrión configura antes de empezar:
// 'libre' revancha como siempre (por defecto), 'uno' solo 1
// partido sin revancha, 'mejor3' al mejor de 3 (primero en ganar
// 2 partidos es el ganador de la serie). Visible para toda la
// mesa antes de empezar: es acuerdo, no sorpresa. La pollona
// suma 1 en la serie como cualquier victoria (aclarado por
// Renier: «Déjalo en 1» era la pollona); el marcador de sala
// (room.wins) sigue contándola como dos partidas, son contadores
// separados. Solo modos de tantos: en Carga Tasajo/La Quincena y
// en la Mesa de los Campeones el selector queda en libre.
function serieMode(room) {
  const v = room.settings && room.settings.serie;
  return ['uno', 'mejor3'].includes(v) && !isTasajo(room) && !isQuincena(room) && !room.settings.campeones ? v : 'libre';
}
function serieInfo(room) {
  const mode = serieMode(room);
  const sr = room.series || { wins: {}, played: 0, done: false, champion: null };
  return {
    mode, wins: { ...sr.wins }, played: sr.played || 0,
    done: mode !== 'libre' && !!sr.done,
    champion: sr.champion !== undefined ? sr.champion : null,
    // Renier, 2026-12-30: en serie al mejor de 3 la revancha tiene
    // que verse siempre: «Siguiente partido» mientras sigue y
    // «Nueva serie» al cerrarse. Solo el partido único la bloquea.
    canRematch: mode !== 'uno' || !sr.done,
  };
}
function resetSeries(room) {
  room.series = { wins: {}, played: 0, done: false, champion: null };
}

// Propuesta de revancha (Renier, 2026-12-31: «El otro jugador debe
// recibir la propuesta de Aceptar Revancha si le propusieron
// revancha, y todo lo demás normal, el decide si acepta o juega
// una nueva partida» + «Ésto va para todos, aunque sea en mesa de
// 4»): tocar Revancha ya no arranca solo. Cada humano de la mesa
// —también en mesa de 4, parejas o individual— recibe la propuesta
// con «Aceptar revancha» y Nueva partida normal; la siguiente
// partida arranca cuando aceptan todos. Contra máquinas (sin otro
// humano) arranca al momento, como hasta ahora. En la Mesa de los
// Campeones se sigue como hasta ahora (el que gana se queda y la
// cola de retadores manda), y el partido único sigue sin revancha.
function rematchHumans(room) {
  return [...room.players.values()].filter((p) => !p.bot && isMatchParticipant(room, p)
    && ((p.seat !== null && p.seat !== undefined) || (p.freedSeat !== null && p.freedSeat !== undefined))
    && !(p.seat !== null && p.seat !== undefined && isAbandonedSeat(room, p.seat)));
}
function rematchProposalPayload(room) {
  const pr = room.rematchProposal;
  if (!pr) return null;
  const nameOf = (id) => { const p = room.players.get(id); return p ? p.name : ((pr.names && pr.names[id]) || ''); };
  return {
    byId: pr.byId, byName: pr.byName,
    accepts: pr.accepts.map((id) => ({ id, name: nameOf(id) })),
    pending: pr.pending.map((id) => ({ id, name: nameOf(id) })),
  };
}
function startRematchNow(room) {
  room.rematchProposal = null;
  if (serieMode(room) === 'mejor3' && room.series && room.series.done) resetSeries(room);
  // Carga Tasajo: quien quedó libre y se quedó mirando vuelve a
  // sentarse si hay revancha; quien se fue a otra mesa ya no
  // está y la nueva partida arranca con los presentes.
  if (isTasajo(room)) {
    for (const p of room.players.values()) {
      if (!p.bot && p.freedSeat !== null && p.freedSeat !== undefined) { p.seat = p.freedSeat; p.freedSeat = null; p.tasajoFree = false; }
    }
  }
  if (room.settings.campeones) {
    // Mesa de los Campeones: el que gana se queda; los perdedores salen a la grada.
    const marks = room.match.result;
    const sides = G.sidesOf(room.settings.mode, seatCountFor(room.settings.mode));
    const winSeats = sides[marks.winnerSide];
    for (const p of room.players.values()) {
      if (!p.bot && p.seat !== null && p.seat !== undefined && !winSeats.includes(p.seat)) p.seat = null;
    }
    room.phase = 'lobby'; room.match = null;
    seatCampeonesChallengers(room);
    pushState(room);
  } else {
    const r = startMatch(room);
    if (r.waiting) { room.phase = 'lobby'; room.match = null; pushState(room); }
  }
  return true;
}
function proposeRematch(room, player) {
  if (!room || room.phase !== 'matchEnd' || !player || player.bot) return false;
  // El espectador mira: no propone revancha por la mesa.
  if (!isMatchParticipant(room, player)) return false;
  // Partido único: no hay revancha para nadie, aunque alguien la pida.
  if (!serieInfo(room).canRematch) return false;
  if (room.settings.campeones) return startRematchNow(room);
  const pr = room.rematchProposal;
  if (pr) {
    // Ya hay propuesta: tocar Revancha siendo de los que faltan
    // cuenta como aceptar; el que propuso solo espera.
    if (pr.pending.includes(player.id)) return acceptRematch(room, player);
    pushState(room);
    return true;
  }
  const humans = rematchHumans(room);
  const others = humans.filter((p) => p.id !== player.id);
  // Sin otro humano (máquinas): arranca al momento, como hasta ahora.
  if (!others.length) return startRematchNow(room);
  room.rematchProposal = {
    byId: player.id, byName: player.name,
    accepts: [player.id], pending: others.map((p) => p.id),
    names: Object.fromEntries(humans.map((p) => [p.id, p.name])),
  };
  // Aviso a cada uno de los que tienen que decidir, también si
  // están en el resumen o mirando la repetición.
  for (const p of others) send(p, { type: 'rematchProposalNotice', text: i18nMsg('k1567', { p0: player.name }) });
  pushState(room);
  return true;
}
function acceptRematch(room, player) {
  const pr = room && room.rematchProposal;
  if (!pr || room.phase !== 'matchEnd' || !player || player.bot) return false;
  if (!pr.pending.includes(player.id)) return false;
  pr.pending = pr.pending.filter((id) => id !== player.id);
  if (!pr.accepts.includes(player.id)) pr.accepts.push(player.id);
  // Mesa de 4: hasta que acepta el último no arranca.
  if (pr.pending.length) { pushState(room); return true; }
  return startRematchNow(room);
}
// Quien decide Nueva partida (o Sala general) se va de la sala: su
// decisión cuenta. Si era el que proponía, la propuesta se cae y
// los demás vuelven a lo normal. Si faltaba su aceptación y los
// demás ya aceptaron, arranca sin él si quedan al menos dos
// humanos; en 1 contra 1 no arranca contra nadie y al que propuso
// se le avisa que no aceptó, con todo lo demás normal.
function rematchPlayerLeft(room, player) {
  const pr = room && room.rematchProposal;
  if (!pr || !player) return false;
  if (pr.byId === player.id) { room.rematchProposal = null; return true; }
  const wasPending = pr.pending.includes(player.id);
  const wasAccepted = pr.accepts.includes(player.id);
  if (!wasPending && !wasAccepted) return false;
  pr.pending = pr.pending.filter((id) => id !== player.id);
  pr.accepts = pr.accepts.filter((id) => id !== player.id);
  if (pr.pending.length) return true;
  const remaining = rematchHumans(room);
  if (remaining.length >= 2) return startRematchNow(room);
  room.rematchProposal = null;
  const proposer = room.players.get(pr.byId);
  if (proposer) send(proposer, { type: 'rematchProposalNotice', text: i18nMsg('k1571', { p0: player.name }) });
  return true;
}

function tasajoCountdownCheck(room) {
  if (!isTasajo(room) || room.phase !== 'lobby') return;
  const seated = seatedPlayers(room).filter((p) => !p.bot).length;
  const ready = room.settings.fillBots && !room.settings.sinMaquinas ? seated >= 1 : seated >= 2;
  if (!ready) {
    if (room.tasajoStartAt) { room.tasajoStartAt = null; clearTimeout(room.tasajoTimer); pushState(room); }
    return;
  }
  if (!room.tasajoStartAt) {
    room.tasajoStartAt = Date.now() + 15000;
    clearTimeout(room.tasajoTimer);
    room.tasajoTimer = setTimeout(() => {
      room.tasajoStartAt = null;
      if (!rooms.has(room.code) || room.phase !== 'lobby') return;
      const r = startMatch(room);
      if (r.waiting) pushState(room);
    }, 15000);
    pushState(room);
  }
}

function seatedPlayers(room) {
  return [...room.players.values()].filter((p) => p.seat !== null && p.seat !== undefined)
    .sort((a, b) => a.seat - b.seat);
}
function playerAtSeat(room, seat) { return [...room.players.values()].find((p) => p.seat === seat); }
// Reincorporación (Renier, 2026-12-30: cambió de soporte y «No salen
// mis Fichas y juega automático»): la misma cuenta (pid) que vuelve
// con otra conexión/token es el mismo jugador sentado, no un
// duplicado sin mano mirando su propia partida.
function existingPlayerInRoom(room, msg) {
  const pid = sanitizePid(msg && msg.pid);
  return [...room.players.values()].find((p) => !p.bot && ((p.token && msg.token && p.token === msg.token) || (pid && p.pid === pid))) || null;
}

function addBots(room) {
  const n = seatCapacity(room);
  const usedNames = new Set([...room.players.values()].map((p) => p.name));
  const pool = G.shuffle(BOT_NAMES.filter((x) => !usedNames.has(x)));
  for (let seat = 0; seat < n; seat++) {
    if (!playerAtSeat(room, seat)) {
      const name = pool.shift() || (i18nMsg('k1038',{p0:((seat + 1))}));
      usedNames.add(name);
      const bot = { id: 'bot' + nextPlayerId++, name, bot: true, seat, connected: true, token: null, ws: null };
      room.players.set(bot.id, bot);
    }
  }
}
function removeBots(room) {
  for (const p of [...room.players.values()]) if (p.bot) room.players.delete(p.id);
}

// Cierre de sala sin humanos: se paran sus relojes y se borra.
function deleteRoom(room) {
  cancelPartnerInvitesForRoom(room, i18nMsg('k1039'));
  clearTimeout(room.tasajoTimer);
  const m = room.match;
  if (m) {
    clearTransition(m);
    clearTimeout(m.timer); clearTimeout(m.botTimer); clearTimeout(m.passTimer);
    clearTimeout(m.thinkTimer); clearTimeout(m.thinkPhaseTimer); clearPickTimers(m); clearTimeout(m.saleTimer);
    clearTimeout(m.salidaTimer); clearAllAbandon(room); clearIdle(room); clearCancelVote(room);
  }
  rooms.delete(room.code);
  for (const entry of presence.values()) {
    if (entry.roomCode === room.code) { entry.roomCode = null; entry.playerId = null; entry.home = true; }
  }
  broadcastPresence();
}

function send(p, obj) { if (p && p.ws && p.ws.readyState === 1) p.ws.send(JSON.stringify(obj)); }

// Foto de perfil de cada jugador (Renier, 2026-12-23): cada cual pone
// la suya desde su aparato (guardada en su localStorage, recortada a
// 128x128) y la manda al crear/entrar; todos en la mesa ven la foto de
// cada cual junto a su nombre. Sin cuentas: la foto solo vive en la
// sala en memoria y se comparte con esa mesa. Aquí se valida: solo
// data URL de imagen jpeg/png/webp de hasta ~60 KB; cualquier otra
// cosa se ignora (null) sin romper la partida.
function validAvatar(v) {
  if (typeof v !== 'string' || v.length > 60000) return null;
  return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(v) ? v : null;
}
function broadcast(room, obj) { for (const p of room.players.values()) send(p, obj); }

function publicState(room, forPlayer) {
  const m = room.match;
  const players = [...room.players.values()].map((p) => {
    const w = walletOf(p);
    return {
      id: p.id, name: p.name, bot: !!p.bot, seat: p.seat, connected: !!p.connected,
      abandoned: p.seat !== null && p.seat !== undefined ? isAbandonedSeat(room, p.seat) : false,
      spectator: p.seat === null || p.seat === undefined,
      tileCount: m && p.seat !== null && p.seat !== undefined && Array.isArray(m.hands[p.seat]) ? m.hands[p.seat].length : null,
      isHost: p.id === room.hostId,
      // La Pulla: el soporte de cada quien se ve en la mesa y su
      // rango sale junto a su nombre.
      rack: w ? rackEquipado(w) : 'madera',
      rank: w ? rankOf(w.lifetime).name : null,
      // Foto de perfil de cada jugador; las máquinas, con su inicial.
      avatar: p.bot ? null : (p.avatar || null),
      // Marco de avatar equipado: se pinta solo en la sala de espera
      // y Mi Dominó; en la mesa y el ranking no sale foto ni marco.
      frame: p.bot ? null : marcoEquipado(w),
      // Insignia Socio Fundador: solo en la sala de espera, como
      // la foto; en la mesa ni viaja.
      socioFundador: room.phase === 'lobby' && !p.bot && esSocioFundador(p.name), badge: p.bot?null:cosmeticoEquipado(w,'insignia'), plate: p.bot?null:cosmeticoEquipado(w,'placa'), tileStyle: p.bot?null:cosmeticoEquipado(w,'ficha'),
    };
  });
  // Tapete premium del anfitrión visible para toda la sala
  // (Renier, 2026-12-27: «que los demás puedan verlas en uso, para
  // que se antojen»): manda el del creador de la sala si lo tiene
  // desbloqueado y equipado; si no, cada quien ve el suyo.
  const hostP = room.players.get(room.hostId);
  const hostW = hostP ? walletOf(hostP) : null;
  const hostTapete = hostP && hostP.tapete && tapetesEfectivos(hostW).includes(hostP.tapete)
    ? { id: hostP.tapete, name: (TAPETES_PREMIUM.find((t) => t.id === hostP.tapete) || {}).name || hostP.tapete, price: (TAPETES_PREMIUM.find((t) => t.id === hostP.tapete) || {}).price || 0, hostName: hostP.name, edicionTester: esTapeteEdicionTester(hostW, hostP.tapete) }
    : null;
  const state = {
    type: 'state', build: BUILD, code: room.code, phase: room.phase, settings: room.settings, tasajoStartAt: room.tasajoStartAt || null, hostTapete,
    players, wins: room.wins, serie: serieInfo(room), you: forPlayer ? forPlayer.id : null,
    rematchProposal: room.phase === 'matchEnd' && room.rematchProposal && isMatchParticipant(room, forPlayer) ? rematchProposalPayload(room) : null,
    // Aviso discreto en la mesa: quién está mirando (solo nombre).
    spectators: spectatorsOf(room).map((p) => ({ id: p.id, name: p.name })),
    // Compañero elegido esperando respuesta: el asiento de
    // enfrente queda reservado pa' el invitado mientras tanto.
    partnerInvites: room.phase === 'lobby'
      ? [...pendingPartnerInvites.values()].filter((inv) => inv.roomCode === room.code)
        .map((inv) => ({ fromSeat: inv.fromSeat, toSeat: inv.toSeat, fromName: inv.fromName, toName: inv.toName, expiresAt: inv.expiresAt }))
      : [],
    youWatching: !!(forPlayer && (forPlayer.seat === null || forPlayer.seat === undefined) && (forPlayer.watching || room.phase !== 'lobby')),
    campeones: room.settings.campeones ? campeonesPayload(room, forPlayer) : null,
  };
  if (m) {
    // Pase privado y pensar para los demás (Renier, 2026-12-25): la
    // broma del pase solo la ve quien se pasa (a los demás solo les
    // llega el toc toc); la de pensar mucho les sale a los demás
    // jugadores, contrarios y compañero, y a quien se demora no,
    // para que vea la mesa sin distracción. El servidor ni siquiera
    // le manda esos niveles a quien piensa (ni a espectadores); si
    // quien piensa es una máquina, la ven los humanos. «¡Te cogí
    // cagando!» y la del enemigo siguen para la mesa, como estaban
    // aprobadas, y el aviso de inactividad «¿Sigues ahí?» sigue
    // para quien no juega, sin tocar.
    // Frase del número privada (Renier, 2026-12-25): el letrero del
    // número jugado —y el de acostarse al doble, y el anuncio del
    // número en la salida con doble— solo le sale al jugador al que
    // le toca jugar a continuación, «para no colapsar la pagina». A
    // los demás ni les viaja el nivel; si al que le toca es una
    // máquina, ningún humano ve la frase. La jugada y el sonido de
    // ficha se ven y oyen igual para todos.
    const mySeat = forPlayer && forPlayer.seat !== null && forPlayer.seat !== undefined ? forPlayer.seat : null;
    const passPrivate = mySeat !== null && m.passingSeat !== null && m.passingSeat !== undefined && mySeat === m.passingSeat;
    const thinkForOthers = mySeat !== null && m.thinkJokeSeat !== null && m.thinkJokeSeat !== undefined && mySeat !== m.thinkJokeSeat;
    const numPrivate = mySeat !== null && m.numSeat !== null && m.numSeat !== undefined
      && m.numForSeat !== null && m.numForSeat !== undefined && mySeat === m.numForSeat;
    const doblaPrivate = mySeat !== null && m.doblaSeat !== null && m.doblaSeat !== undefined
      && m.doblaForSeat !== null && m.doblaForSeat !== undefined && mySeat === m.doblaForSeat;
    let lastEvent = m.lastEvent;
    if (lastEvent && lastEvent.marks && !isMatchParticipant(room, forPlayer)) {
      const { replay, ...marksSinReplay } = lastEvent.marks;
      lastEvent = { ...lastEvent, marks: marksSinReplay };
    }
    if (!passPrivate && lastEvent && lastEvent.type === 'pass') {
      lastEvent = { ...lastEvent, joke: false, passJokeLevel: null };
    }
    state.match = {
      chain: m.chain, ends: m.ends, turn: m.turn, leader: m.leader,
      scores: m.scores, sideScores: sideScores(room), target: room.settings.target,
      handNumber: m.handNumber, dataDoble: m.dataDoble, matchSeq: room.matchSeq || 1,
      lastEvent, handHistory: m.handHistory,
      saleTu: m.saleTu, swapOffer: m.swapOffer, timerEnds: m.timerEnds || null,
      // El espectador ve cadena, dorsos y marcador, nunca manos
      // ajenas: ni la grabación del reproductor (trae las manos de
      // todos) ni las fichas viradas del conteo le viajan.
      result: m.result ? (isMatchParticipant(room, forPlayer) ? m.result : (({ replay, ...rest }) => rest)(m.result)) : null,
      forcedTile: m.forcedTile || null,
      passingSeat: m.passingSeat !== undefined ? m.passingSeat : null,
      jokeSeat: passPrivate && m.jokeSeat !== undefined ? m.jokeSeat : null,
      passJokeLevel: passPrivate && m.passJokeLevel !== undefined ? m.passJokeLevel : null,
      passJokeSeq: m.passJokeCount || 0,
      thinkJokeSeat: thinkForOthers ? m.thinkJokeSeat : null,
      thinkLevel: thinkForOthers ? (m.thinkLevel || null) : null,
      thinkSeq: thinkForOthers ? (m.thinkCount || 0) : 0,
      thinkAskSeat: thinkForOthers && m.thinkAskSeat !== undefined ? m.thinkAskSeat : null,
      thinkAnswerSeat: thinkForOthers && m.thinkAnswerSeat !== undefined ? m.thinkAnswerSeat : null,
      thinkPhase: thinkForOthers ? (m.thinkPhase || 0) : 0,
      enemyJoke: m.enemyJoke || null,
      drillSeat: m.drillSeat !== undefined ? m.drillSeat : null,
      drillLevel: m.drillLevel || null,
      drillSeq: m.drillCount || 0,
      botaSeat: m.botaSeat !== undefined ? m.botaSeat : null,
      botaSeq: m.botaSeq || 0,
      numSeat: numPrivate ? m.numSeat : null,
      numForSeat: numPrivate ? m.numForSeat : null,
      numLevel: numPrivate ? (m.numLevel || null) : null,
      numNumber: numPrivate && m.numNumber !== undefined ? m.numNumber : null,
      numSeq: numPrivate ? (m.numCount || 0) : 0,
      numPhase: numPrivate ? (m.numPhase || 0) : 0,
      agachaoSeat: m.agachaoSeat !== undefined ? m.agachaoSeat : null,
      agachaoLevel: m.agachaoLevel || null,
      agachaoSeq: m.agachaoCount || 0,
      agachaoPhase: m.agachaoPhase || 0,
      doblaSeat: doblaPrivate ? m.doblaSeat : null,
      doblaForSeat: doblaPrivate ? m.doblaForSeat : null,
      doblaLevel: doblaPrivate ? (m.doblaLevel || null) : null,
      doblaSeq: doblaPrivate ? (m.doblaCount || 0) : 0,
      doblaPhase: doblaPrivate ? (m.doblaPhase || 0) : 0,
      casinoSeat: m.casinoSeat !== undefined ? m.casinoSeat : null,
      casinoSeq: m.casinoCount || 0,
      casinoPhase: m.casinoPhase || 0,
      mataSeat: m.mataSeat !== undefined ? m.mataSeat : null,
      mataLevel: m.mataLevel || null,
      mataSeq: m.mataCount || 0,
      mataPhase: m.mataPhase || 0,
      pajaritoSeat: m.pajaritoSeat !== undefined ? m.pajaritoSeat : null,
      pajaritoLevel: m.pajaritoLevel || null,
      pajaritoSeq: m.pajaritoCount || 0,
      pajaritoPhase: m.pajaritoPhase || 0,
      polloSeats: m.polloSeats || [],
      polloLevel: m.polloLevel || null,
      polloSeq: m.polloCount || 0,
      polloPhase: m.polloPhase || 0,
      unaSeat: m.unaSeat !== undefined ? m.unaSeat : null,
      unaSpeaker: m.unaSpeaker !== undefined ? m.unaSpeaker : null,
      unaLevel: m.unaLevel || null,
      unaSeq: m.unaCount || 0,
      unaPhase: m.unaPhase || 0,
      pegueSeat: m.pegueSeat !== undefined ? m.pegueSeat : null,
      pegueLevel: m.pegueLevel || null,
      pegueSeq: m.pegueCount || 0,
      peguePhase: m.peguePhase || 0,
      cagandoSeat: m.cagandoSeat !== undefined ? m.cagandoSeat : null,
      cagandoSeq: m.cagandoCount || 0,
      // Bromas de arranque de Renier (2026-12-22): buena mano (5+ de
      // un número) y África/playa, en diálogo de dos letreros.
      startJoke: m.startJoke || null,
      startSeq: m.startSeq || 0,
      // Broma de Renier (2026-12-22): el 7/1 por el siete.
      pullaSieteSeat: m.pullaSieteSeat !== undefined ? m.pullaSieteSeat : null,
      pullaSieteSeq: m.pullaSieteCount || 0,
      pullaSietePhase: m.pullaSietePhase || 0,
      // Bromas de fin de data (2026-12-22): capicúa en grande, tranque
      // que pierde y quedarse con el doble 9 o el doble 6. Una a una.
      endJoke: m.endJoke || null,
      passCounts: m.passCounts ? m.passCounts.slice() : [],
      // Fase de elección: solo qué dorsos ya se tomaron y por quién (asiento),
      // dónde quedó cada ficha al lavarlas (scatter) y MI cola de apartadas.
      // Nunca viajan valores de fichas sin elegir ni de manos ajenas, ni las
      // colas de los demás jugadores.
      // Abandono: asientos fuera de la mesa con su instante límite
      // para volver (20 s); al vencer, gana quien sigue sentado.
      abandon: m.abandonAt ? { ...m.abandonAt } : {},
      abandonedSeats: (m.abandonedSeats || []).slice(),
      idle: m.idle ? { seat: m.idle.seat, deadline: m.idle.deadline, level: m.idle.level, seq: m.idle.seq } : null,
      cancelVote: m.cancelVote ? {
        bySeat: m.cancelVote.bySeat, byName: m.cancelVote.byName,
        accepts: m.cancelVote.accepts.slice(), pending: m.cancelVote.pending.slice(),
        expiresAt: m.cancelVote.expiresAt,
      } : null,
      pick: room.phase === 'picking' ? {
        taken: m.taken.slice(), turn: m.pickTurn, counts: m.hands.map((h) => h.length), target: handTarget(room),
        // Todos cogen a la vez (Renier, 2026-12-21): si alguien se
        // tarda, el sistema coge por él sin parar a los demás. autoAt
        // es MI instante; autoAtBySeat trae el de cada asiento.
        autoAt: forPlayer && forPlayer.seat !== null && forPlayer.seat !== undefined && m.pickAutoAtBySeat ? (m.pickAutoAtBySeat[forPlayer.seat] || null) : null,
        autoAtBySeat: m.pickAutoAtBySeat ? { ...m.pickAutoAtBySeat } : {},
        scatter: m.scatter,
        yourQueue: forPlayer && forPlayer.seat !== null && forPlayer.seat !== undefined ? (m.pickQueues[forPlayer.seat] || []).slice() : [],
      } : null,
      tasajo: isTasajo(room) ? {
        boneyard: m.sleeping.length,
        exited: m.exited.slice(),
        // Nombres por asiento al empezar la partida: quien gana su
        // puesto queda libre y puede irse de la sala, pero su nombre
        // sigue saliendo en «ya ganaron» y en el resultado final.
        names: m.seatNames || [],
        // Mi puesto si ya gané y quedé libre (1 = primero), o null.
        yourPlace: forPlayer && forPlayer.freedSeat !== null && forPlayer.freedSeat !== undefined && m.exited.includes(forPlayer.freedSeat)
          ? m.exited.indexOf(forPlayer.freedSeat) + 1 : null,
        salida: m.salida ? {
          round: m.salida.round,
          contenders: m.salida.contenders.slice(),
          pickedSeats: Object.keys(m.salida.picks).map(Number),
          boneyardCount: m.sleeping.length,
          yourPick: forPlayer && forPlayer.seat !== null && forPlayer.seat !== undefined && m.salida.picks[forPlayer.seat] !== undefined ? m.salida.picks[forPlayer.seat] : null,
          draws: isMatchParticipant(room, forPlayer) ? (m.salida.draws || null) : null,
          winner: m.salida.winner !== undefined ? m.salida.winner : null,
          endsAt: m.salida.endsAt || null,
        } : null,
        stealVictim: room.phase === 'playing' && !m.sleeping.length && !tasajoCanPlay(room, m.turn) ? tasajoStealVictim(room, m.turn) : null,
        canDraw: room.phase === 'playing' && m.sleeping.length > 0 && !tasajoCanPlay(room, m.turn),
      } : null,
      longana: isLongana(room) ? {
        board: m.lBoard || null,
        boneyard: m.sleeping ? m.sleeping.length : 0,
        names: m.seatNames || [],
      } : null,
      quincena: isQuincena(room) ? {
        board: m.qBoard || null,
        sum: m.qSum || 0,
        last: m.qLast || null,
        handScores: (m.qHandScores || []).slice(),
        boneyard: m.sleeping ? m.sleeping.length : 0,
        names: m.seatNames || [],
      } : null,
      reaccionesMesa: reaccionesMesa(room, mySeat),
      yourHand: forPlayer && forPlayer.seat !== null && forPlayer.seat !== undefined ? (m.hands[forPlayer.seat] || null) : null,
      revealedHands: isMatchParticipant(room, forPlayer) && (room.phase === 'handEnd' || room.phase === 'saleTu' || room.phase === 'matchEnd' || room.phase === 'salida') ? m.hands : null,
    };
  }
  return state;
}
function pushState(room) { room.lastActivity = Date.now(); for (const p of room.players.values()) send(p, publicState(room, p)); broadcastPresence(); }

function sideScores(room) {
  const m = room.match; if (!m) return {};
  const sides = G.sidesOf(room.settings.mode, (isTasajo(room) || isQuincena(room) || isLongana(room)) ? matchCount(room) : seatCountFor(room.settings.mode));
  const out = {};
  for (const [sd, seats] of Object.entries(sides)) out[sd] = seats.reduce((s, seat) => s + (m.scores[seat] || 0), 0);
  return out;
}

// ---------- Flujo de la partida ----------
function startMatch(room) {
  room.rematchProposal = null;
  // Arranque desde la sala de espera: serie nueva a cero. La
  // revancha/siguiente partido entra con phase 'matchEnd' y sigue
  // la serie como iba.
  if (room.phase === 'lobby') resetSeries(room);
  room.matchSeq = (room.matchSeq || 0) + 1;
  removeBots(room);
  // Las máquinas solo rellenan si el anfitrión activó «Rellenar con máquinas»
  // y no está en modo «Sin máquinas: esperar jugadores».
  const fill = room.settings.fillBots && !room.settings.sinMaquinas;
  if (fill) addBots(room);
  let n = seatCapacity(room);
  if (isTasajo(room) || isQuincena(room) || isLongana(room)) {
    // Carga Tasajo: no hay que completar la mesa; con 2 ya se juega.
    // La Quincena y La Longana: arrancan con el número elegido por
    // el anfitrión (2, 3 o 4); las máquinas solo rellenan hasta ese
    // número si él activó rellenar, nunca hasta 4 por defecto.
    const seated = seatedPlayers(room);
    const need = (isQuincena(room) || isLongana(room)) ? n : 2;
    if (seated.length < need) return { waiting: true, missing: need - seated.length };
    if (isQuincena(room) || isLongana(room)) {
      seated.slice(0, need).forEach((p, i) => { p.seat = i; });
      for (const p of seated.slice(need)) p.seat = null;
    } else seated.forEach((p, i) => { p.seat = i; });
    n = (isQuincena(room) || isLongana(room)) ? need : seated.length;
  } else if (seatedPlayers(room).length < n) return { waiting: true, missing: n - seatedPlayers(room).length };
  // Nadie arrastra la libertad de la partida anterior: al empezar,
  // todos los sentados vuelven a estar dentro del juego.
  for (const p of room.players.values()) { p.tasajoFree = false; p.freedSeat = null; p.watching = (p.seat === null || p.seat === undefined); }
  room.match = {
    n, exited: [], salida: null, startedAt: Date.now(),
    seatNames: Array.from({ length: n }, (_, s) => { const p = playerAtSeat(room, s); return p ? p.name : i18nMsg('k0139',{p0:(s)}); }),
    winsCounted: [], celebrated: [],
    scores: Array(n).fill(0), handHistory: [], handNumber: 0, dataDoble: false,
    qBoard: null, qSum: 0, qLast: null, qHandScores: Array(n).fill(0), qReachedSeat: null, lBoard: null,
    hands: [], sleeping: [], chain: [], ends: null, turn: 0, leader: 0,
    lastEvent: null, saleTu: null, swapOffer: [], result: null, forcedTile: null,
    lastPlayInfo: null, timer: null, timerEnds: null, botTimer: null, saleTimer: null,
    deck: [], taken: [], pickTurn: 0, pendingLeader: null, pickTimer: null, pickTimers: {}, pickAutoAtBySeat: {}, scatter: [], pickQueues: [],
    abandonTimers: {}, abandonAt: {}, abandonSeat: null,
    abandonedSeats: [], idle: null, idleTimer: null, idleGraceTimer: null, idleCount: 0,
    cancelVote: null, cancelVoteTimer: null,
    participants: Array.from({ length: n }, (_, seat) => {
      const pp = playerAtSeat(room, seat);
      return pp ? { id: pp.id, name: pp.name, bot: !!pp.bot, pid: pp.pid || null, seat } : null;
    }),
    passingSeat: null, passTimer: null, passCounts: Array(n).fill(0), handPasses: 0,
    // Broma de mesa de Renier: al tercer pase seguido del mismo jugador
    // sale el letrero «¿Qué cogiste, números o letras?».
    passStreak: Array(n).fill(0), jokeSeat: null,
    // Bromas de Renier al pasarse: rotan en el partido sin repetirse seguidas.
    passJokeCount: 0, passJokeLevel: null,
    // Broma de Renier: si alguien piensa demasiado en su turno (20 s),
    // sale «Juega, que esto no es ajedrez».
    thinkJokeSeat: null, thinkTimer: null, thinkPhaseTimer: null, thinkCount: 0, thinkLevel: null, thinkAskSeat: null, thinkAnswerSeat: null, thinkPhase: 0,
    // Broma de Renier en parejas: si tu compañero mata tu ficha (cambia
    // una cabeza que tú tenías) y luego te pasas, sale una de tres
    // frases del mal compañero que rotan en el partido sin repetirse
    // seguidas (enemigo / dos primos y un hermano / traidor).
    // Una vez por jugador y mano.
    lastPlayBySeat: [null, null, null, null], enemyJoke: null, enemyJokeUsed: [false, false, false, false], enemyJokeCount: 0,
    // Broma de Renier en el conteo: quien se vire con el doble blanco o
    // con muy pocos tantos está «en la playa»; si repite, «y no escampa».
    playaCount: [0, 0, 0, 0],
    // Broma de Renier: quien juega 4 turnos seguidos sin pasarse tiene
    // un taladro: «¿Tienes un taladro o qué?».
    playStreak: [0, 0, 0, 0], drillSeat: null, drillTimer: null, drillCount: 0, drillLevel: null,
    // Broma de Renier: quien siempre tira fichas altas pudiendo tirar
    // más bajas es un «bota gorda».
    botaCount: [0, 0, 0, 0], botaUsed: [false, false, false, false], botaSeat: null, botaTimer: null,
    // Corrección de Renier (2026-12-23): las frases de cada número
    // («La gorda», «El cuarto de Tula», «La pulla»…) salen al jugar
    // ese NÚMERO en cualquier ficha (la cabeza nueva que pone en la
    // mesa), ya no solo al jugar su doble. Al doble le quedan solo
    // las frases de acostarse, salvo en la salida: si se sale con un
    // doble se anuncia su número, sin frase de acostarse (Renier,
    // 2026-12-23: «En la Salida cuando se sale con un doble no decir
    // frases de dobles, anunciar el numero»). Rotación sin repetirse
    // seguida, al azar de su lista; un solo letrero de número a la vez (numSeq).
    numCounts: Array(10).fill(0), numLastIdx: Array(10).fill(-1), numCount: 0, prevSungNumber: null, numSeat: null, numForSeat: null, numLevel: null, numNumber: null, numPhase: 0, numTimer: null, numPhaseTimer: null,
    // Broma de Renier: el agachao en parejas (no mata la cabeza del
    // contrario pudiendo y su compañero se está pasando), con
    // trompetilla; rota con dos frases nuevas suyas (2026-12-22).
    agachaoCount: 0, agachaoSeat: null, agachaoLevel: null, agachaoPhase: 0, agachaoTimer: null, agachaoPhaseTimer: null,
    // Broma de Renier: el que se va a doblar lo anuncia antes de jugar
    // el doble, en rotación sin repetirse seguida (2026-12-22).
    doblaCount: 0, doblaSeat: null, doblaForSeat: null, doblaLevel: null, doblaPhase: 0, doblaTimer: null, doblaPhaseTimer: null,
    // Broma de Renier: salida con números bajitos (blanco, 1 o 2) es
    // «¡Salida Casino!» (2026-12-22).
    casinoCount: 0, casinoSeat: null, casinoPhase: 0, casinoTimer: null,
    // Broma de Renier (2026-12-22): matar su salida o su ficha dura
    // porque le han repetido un número y ya no tiene más para
    // responder; rota 4 frases sin repetirse seguida. mataResp cuenta,
    // por asiento y número, cuántas veces ha respondido a esa cabeza
    // en la data; mataSalida guarda quién salió y con qué números, y
    // mataHard los números fuertes de cada mano al salir (3+ fichas).
    mataCount: 0, mataSeat: null, mataLevel: null, mataPhase: 0, mataTimer: null, mataPhaseTimer: null,
    mataResp: Array.from({ length: n }, () => Array(10).fill(0)), mataSalida: null, mataHard: null,
    // Broma de Renier (2026-12-22): cuando aprietan a un jugador y se
    // ve obligado a jugar una bajita (blanco-pulla o doble blanco)
    // porque era su única ficha jugable, le dicen «Pajarito que caga
    // así» o «Laguna que da ese junco, ni las batas quedan», en
    // rotación sin repetirse seguida.
    pajaritoCount: 0, pajaritoSeat: null, pajaritoLevel: null, pajaritoPhase: 0, pajaritoTimer: null, pajaritoPhaseTimer: null,
    // Broma de Renier (2026-12-22): en la última data, si un bando
    // puede cerrar el partido y el contrario sigue a 0 (riesgo de
    // pollona), se anuncia «Calienta el agua para el pollo» o
    // «Amarra el pollo a la pata de la mesa», en rotación.
    polloCount: 0, polloSeats: [], polloLevel: null, polloPhase: 0, polloTimer: null,
    // Bromas de Renier (2026-12-22): al que le queda una ficha, el de
    // arriba le dice «Dame esa, que me pego» y variantes en rotación;
    // y el que la tiene puesta anuncia antes de jugar «¡Me pegué!» y
    // variantes. Si el contrario se pasa a tu salida: «¡Te cogí
    // cagando!».
    unaCount: 0, unaSeat: null, unaSpeaker: null, unaLevel: null, unaPhase: 0, unaTimer: null, unaPhaseTimer: null, unaUsed: [false, false, false, false],
    pegueCount: 0, pegueSeat: null, pegueLevel: null, peguePhase: 0, pegueTimer: null, pegueKey: null,
    cagandoCount: 0, cagandoSeat: null,
    // Bromas de fin de data de Renier (2026-12-22): cola de letreros
    // al cerrar la data (capicúa, cierre/tranque ganado bajito,
    // tranque perdedor, lechona/puerca con el doble 9, caja del
    // muerto con el doble 6), en rotación.
    endJoke: null, endJokeQueue: [], endJokeTimer: null,
    capicuaCount: 0, tranqueJokeCount: 0, queda9Count: 0, queda6Count: 0, bajitoCount: 0, gallinaDientesCount: 0,
    // Bromas de Renier (2026-12-22): perdedores que dan agua en
    // rotación (Mayoral / guagüero / brazo); buena mano con 5+ de un
    // mismo número y su respuesta; África/playa de vez en cuando
    // (como mucho una vez cada 4 datas) con la respuesta del mudo;
    // «Se trancó el dominó, saque usted sus propias conclusiones» al
    // cerrarse/trancarse; y «La pulla por el siete» con el [7|1].
    mayoralCount: 0, conclusionesCount: 0,
    startJoke: null, startSeq: 0, startTimer: null, startPhaseTimer: null,
    buenaCount: 0, buenaReplyCount: 0, africaCount: 0, mudoCount: 0, lastAfricaHand: -99,
    respCount: 0, respACount: 0, respBCount: 0, respCCount: 0,
    pullaSieteCount: 0, pullaSieteSeat: null, pullaSietePhase: 0, pullaSieteTimer: null, pullaSietePhaseTimer: null,
    // Dueño de cada cabeza [izquierda, derecha] y quién se pasó en su
    // último turno: para cazar al agachao.
    endOwners: [null, null], lastPassAction: [false, false, false, false],
    // Revancha: sale el ganador del partido anterior (en parejas, quien
    // ganó la última mano de la pareja ganadora). En el primer partido de
    // la sala no hay ganador anterior y manda el doble más alto.
    rematchLeader: room.prevWinnerSeat !== null && room.prevWinnerSeat !== undefined && playerAtSeat(room, room.prevWinnerSeat) ? room.prevWinnerSeat : null,
    replay: null, replayHand: null,
  };
  room.match.replay = {
    v: 1, mode: room.settings.mode, target: room.settings.target,
    names: room.match.seatNames.slice(), hands: [], final: null,
  };
  startPicking(room, null);
  return {};
}

// Fase de elección de fichas, como en la mesa real: las 55 fichas por el
// dorso, lavadas y mezcladas sobre el tapete (posiciones y giros aleatorios,
// fichas pequeñas). Cada jugador elige por turnos (orden de asientos, una
// ficha por turno) hasta completar sus 10: tocando una a una o deslizando
// el dedo para apartar varias en su cola; el servidor va cogiendo de su
// cola cuando le llega el turno. El servidor guarda los valores: nadie ve
// fichas sin elegir ni manos ajenas.
function startPicking(room, leaderSeat) {
  const m = room.match;
  const n = matchCount(room);
  clearTransition(m);
  clearTimeout(m.timer); clearTimeout(m.botTimer); clearTimeout(m.passTimer); clearPickTimers(m); clearTimeout(m.saleTimer); clearTimeout(m.thinkTimer); clearTimeout(m.thinkPhaseTimer); clearIdle(room);
  const rnd = testRnd(m.handNumber + 1, room.matchSeq || 1);
  m.deck = rnd ? G.shuffle(G.buildSet(), rnd) : G.shuffle(G.buildSet());
  m.scatter = G.makeScatter(55);
  m.pickQueues = Array.from({ length: n }, () => []);
  m.taken = Array(55).fill(null);
  m.hands = Array.from({ length: n }, () => []);
  m.sleeping = [];
  m.chain = []; m.ends = null; m.handNumber++;
  m.qBoard = null; m.qSum = 0; m.qLast = null; m.qHandScores = Array(n).fill(0); m.lBoard = null;
  m.pendingLeader = leaderSeat;
  m.swapOffer = []; m.forcedTile = null; m.saleTu = null;
  m.passingSeat = null; m.handPasses = 0;
  m.passStreak = Array(n).fill(0); m.jokeSeat = null; m.passJokeLevel = null; m.thinkJokeSeat = null; m.thinkLevel = null; m.thinkAskSeat = null; m.thinkAnswerSeat = null; m.thinkPhase = 0;
  m.lastPlayBySeat = [null, null, null, null]; m.enemyJoke = null; m.enemyJokeUsed = [false, false, false, false];
  m.playStreak = [0, 0, 0, 0]; m.drillSeat = null; m.drillLevel = null; clearTimeout(m.drillTimer);
  m.botaCount = [0, 0, 0, 0]; m.botaUsed = [false, false, false, false]; m.botaSeat = null; clearTimeout(m.botaTimer);
  m.numSeat = null; m.numForSeat = null; m.numLevel = null; m.numNumber = null; m.numPhase = 0; m.prevSungNumber = null; clearTimeout(m.numTimer); clearTimeout(m.numPhaseTimer);
  m.agachaoSeat = null; m.agachaoLevel = null; m.agachaoPhase = 0; clearTimeout(m.agachaoTimer); clearTimeout(m.agachaoPhaseTimer);
  m.doblaSeat = null; m.doblaForSeat = null; m.doblaLevel = null; m.doblaPhase = 0; clearTimeout(m.doblaTimer); clearTimeout(m.doblaPhaseTimer);
  m.casinoSeat = null; m.casinoPhase = 0; clearTimeout(m.casinoTimer);
  m.mataSeat = null; m.mataLevel = null; m.mataPhase = 0; clearTimeout(m.mataTimer); clearTimeout(m.mataPhaseTimer);
  m.pajaritoSeat = null; m.pajaritoLevel = null; m.pajaritoPhase = 0; clearTimeout(m.pajaritoTimer); clearTimeout(m.pajaritoPhaseTimer);
  m.mataResp = Array.from({ length: n }, () => Array(10).fill(0)); m.mataSalida = null; m.mataHard = null;
  m.polloSeats = []; m.polloLevel = null; m.polloPhase = 0; clearTimeout(m.polloTimer);
  m.unaSeat = null; m.unaSpeaker = null; m.unaLevel = null; m.unaPhase = 0; m.unaUsed = [false, false, false, false]; clearTimeout(m.unaTimer); clearTimeout(m.unaPhaseTimer);
  m.pegueSeat = null; m.pegueLevel = null; m.peguePhase = 0; m.pegueKey = null; clearTimeout(m.pegueTimer);
  m.cagandoSeat = null;
  m.startJoke = null; clearTimeout(m.startTimer); clearTimeout(m.startPhaseTimer);
  m.pullaSieteSeat = null; m.pullaSietePhase = 0; clearTimeout(m.pullaSieteTimer); clearTimeout(m.pullaSietePhaseTimer);
  m.endJoke = null; m.endJokeQueue = []; clearTimeout(m.endJokeTimer);
  m.endOwners = [null, null]; m.lastPassAction = [false, false, false, false];
  m.pickTurn = 0;
  // Todos cogen a la vez: cada asiento tiene su propio reloj. La
  // tardanza se cuenta por jugador: quien se tarda pasa a recibir
  // fichas cada 4 s, pero a los demás les siguen contando sus 20 s.
  m.pickStalled = {}; m.pickAutoAt = null; m.pickTimers = {}; m.pickAutoAtBySeat = {};
  // Dar agua: 1,3 s de remolino en el cliente antes de poder elegir.
  m.pickAnimUntil = Date.now() + fastMs(1300, 60);
  room.phase = 'picking';
  m.lastEvent = { type: 'picking', handNumber: m.handNumber };
  pushState(room);
  schedulePick(room);
  // Al terminar el dar agua, un estado fresco para que los clientes elijan.
  setTimeout(() => { if (rooms.has(room.code) && room.phase === 'picking') { pushState(room); schedulePick(room); } }, fastMs(1350, 80));
}

function clearPickTimers(m) {
  if (!m) return;
  if (m.pickTimers) Object.values(m.pickTimers).forEach((t) => clearTimeout(t));
  m.pickTimers = {};
  clearTimeout(m.pickTimer); m.pickTimer = null;
  m.pickAutoAtBySeat = {}; m.pickAutoAt = null;
}

// ---------- Reincorporación y abandono (Renier, 2026-12-21) ----------
// Fallo 1: «al salir sin querer con el móvil no deja incorporarse a
// la partida» — el asiento y la mano se guardan y al volver con el
// mismo token el jugador se sienta otra vez en su sitio.
// Fallo 3: «si un jugador abandona el juego, deben darse unos 20
// segundos para que regrese y si no se otorga la victoria al jugador
// que sigue sentado en la mesa aunque no se haya terminado la
// partida».
function clearAbandonWatch(room, seat) {
  const m = room.match;
  if (!m) return;
  if (m.abandonTimers && m.abandonTimers[seat]) { clearTimeout(m.abandonTimers[seat]); delete m.abandonTimers[seat]; }
  if (m.abandonAt) delete m.abandonAt[seat];
}
function clearAllAbandon(room) {
  const m = room.match;
  if (!m) return;
  if (m.abandonTimers) Object.values(m.abandonTimers).forEach((t) => clearTimeout(t));
  m.abandonTimers = {}; m.abandonAt = {};
}
function startAbandonWatch(room, seat) {
  const m = room.match;
  if (!m || !ACTIVE_PHASES.includes(room.phase)) return;
  if (seat === null || seat === undefined) return;
  const p = playerAtSeat(room, seat);
  if (!p || p.bot || p.tasajoFree) return;
  if (isTasajo(room) && m.exited.includes(seat)) return; // ya ganó su puesto: está libre
  if (!m.abandonTimers) m.abandonTimers = {};
  if (!m.abandonAt) m.abandonAt = {};
  if (m.abandonTimers[seat]) return; // su cuenta ya corre
  m.abandonAt[seat] = Date.now() + ABANDON_MS;
  m.lastEvent = { type: 'abandonWait', seat, seconds: Math.round(ABANDON_MS / 1000) };
  m.abandonTimers[seat] = setTimeout(() => resolveAbandon(room, seat), ABANDON_MS);
  pushState(room);
}
function resolveAbandon(room, seat) {
  const m = room.match;
  if (!m || !ACTIVE_PHASES.includes(room.phase)) return;
  const p = playerAtSeat(room, seat);
  if (p && p.connected) { clearAbandonWatch(room, seat); pushState(room); return; } // volvió a tiempo
  clearAllAbandon(room);
  m.abandonSeat = seat;
  replayEvent(room, { t: 'abandon', seat });
  if (isTasajo(room)) {
    // En Carga Tasajo el que abandona es el perdedor; los que siguen
    // sentados ganan su puesto (menos fichas en mano, mejor puesto).
    const active = [];
    for (let s = 0; s < matchCount(room); s++) if (!m.exited.includes(s) && s !== seat) active.push(s);
    active.sort((a, b) => (m.hands[a].length - m.hands[b].length) || (a - b));
    m.exited = m.exited.concat(active);
    return endTasajo(room, seat);
  }
  // Partida a tantos (Tantos): gana el bando que sigue sentado. En parejas
  // pierde el bando del que abandonó; en 1 contra 1, el rival; en
  // Sólo pa' sólo, el sentado con más tantos.
  const mode = room.settings.mode;
  const sides = G.sidesOf(mode, (isQuincena(room) || isLongana(room)) ? matchCount(room) : seatCountFor(mode));
  const abandonSide = String(G.sideOf(seat, mode));
  const scores = sideScores(room);
  const candidates = Object.keys(sides).filter((sd) => sd !== abandonSide);
  const winnerSide = candidates.reduce((a, b) => ((scores[a] || 0) >= (scores[b] || 0) ? a : b), candidates[0]);
  return endMatch(room, { winnerSide, abandonSeat: seat });
}

// ---------- Abandonar, cancelar de mutuo acuerdo e inactividad ----------
// Aprobado por Renier (2026-12-24): botón Abandonar con confirmación
// (cuenta como derrota), cancelar sin consecuencia solo si todos los
// humanos sentados aceptan, y detector de inactividad en Clásica.
function annulMatch(room, byName) {
  const m = room.match;
  if (!m) return false;
  clearTransition(m); clearPickTimers(m); clearAllAbandon(room); clearIdle(room); clearCancelVote(room);
  clearTimeout(m.timer); clearTimeout(m.botTimer); clearTimeout(m.passTimer); clearTimeout(m.saleTimer);
  clearTimeout(m.salidaTimer); clearTimeout(m.thinkTimer); clearTimeout(m.thinkPhaseTimer);
  // Todos vuelven a la sala de espera, con sus asientos; no cuenta en
  // ranking, cara a cara ni pullas de victoria.
  for (const p of room.players.values()) {
    if (p.freedSeat !== null && p.freedSeat !== undefined) { p.seat = p.freedSeat; p.freedSeat = null; p.tasajoFree = false; }
  }
  removeBots(room);
  room.phase = 'lobby'; room.match = null; room.tasajoStartAt = null;
  clearTimeout(room.tasajoTimer);
  broadcast(room, { type: 'matchCancelled', byName: byName || i18nMsg('k1040') });
  pushState(room);
  return true;
}
function checkCancelVote(room) {
  const m = room.match;
  if (!m || !m.cancelVote) return false;
  if (m.cancelVote.pending.length) return false;
  const byName = m.cancelVote.byName;
  return annulMatch(room, byName);
}
function requestCancel(room, player) {
  const m = room.match;
  if (!m || !ACTIVE_PHASES.includes(room.phase)) return false;
  if (!player || player.bot || player.seat === null || player.seat === undefined) return false;
  if (isAbandonedSeat(room, player.seat) || player.tasajoFree) return false;
  if (m.cancelVote) { send(player, { type: 'chatNotice', text: i18nMsg('k1041') }); return false; }
  const others = seatedPlayers(room).filter((p) => !p.bot && p.id !== player.id
    && activeSeats(room).includes(p.seat));
  // Contra máquinas (o solo): cancelar no castiga estadísticas.
  if (!others.length) return annulMatch(room, player.name);
  m.cancelVote = {
    bySeat: player.seat, byName: player.name,
    accepts: [player.seat], pending: others.map((p) => p.seat),
    expiresAt: Date.now() + CANCEL_VOTE_MS,
  };
  clearTimeout(m.cancelVoteTimer);
  m.cancelVoteTimer = setTimeout(() => {
    if (!rooms.has(room.code) || !room.match || room.match !== m || !m.cancelVote) return;
    clearCancelVote(room);
    broadcast(room, { type: 'chatNotice', text: i18nMsg('k1042') });
    pushState(room);
  }, CANCEL_VOTE_MS);
  m.lastEvent = { type: 'cancelRequest', seat: player.seat };
  broadcast(room, { type: 'chatNotice', text: i18nCat(player.name, i18nMsg('k1043')) });
  pushState(room);
  return true;
}
function voteCancel(room, player, accept) {
  const m = room.match;
  if (!m || !m.cancelVote || !player || player.bot) return false;
  const seat = player.seat;
  if (!m.cancelVote.pending.includes(seat)) return false;
  if (!accept) {
    clearCancelVote(room);
    broadcast(room, { type: 'chatNotice', text: i18nCat(player.name, i18nMsg('k1044')) });
    pushState(room);
    return true;
  }
  m.cancelVote.pending = m.cancelVote.pending.filter((x) => x !== seat);
  m.cancelVote.accepts.push(seat);
  if (checkCancelVote(room)) return true;
  pushState(room);
  return true;
}
function voluntaryAbandon(room, seat, reason) {
  const m = room.match;
  if (!m || !ACTIVE_PHASES.includes(room.phase)) return false;
  if (!Number.isInteger(seat) || seat < 0 || seat >= matchCount(room)) return false;
  const p = playerAtSeat(room, seat);
  if (!p || p.bot || p.tasajoFree) return false;
  if (isAbandonedSeat(room, seat)) return false;
  if (isTasajo(room) && m.exited.includes(seat)) return false;
  clearIdle(room);
  clearAbandonWatch(room, seat);
  replayEvent(room, { t: 'abandon', seat });
  if (!m.abandonedSeats) m.abandonedSeats = [];
  m.abandonedSeats.push(seat);
  m.abandonSeat = seat;
  // La votación de cancelar se ajusta: si pedía el que abandona, se
  // cae; si era un voto pendiente, ya no hace falta su voto.
  if (m.cancelVote) {
    if (m.cancelVote.bySeat === seat) clearCancelVote(room);
    else {
      m.cancelVote.pending = m.cancelVote.pending.filter((x) => x !== seat);
      if (checkCancelVote(room)) return true;
    }
  }
  const mode = room.settings.mode;
  if (mode === 'parejas' || mode === '1v1') {
    const sides = G.sidesOf(mode, seatCountFor(mode));
    const abandonSide = String(G.sideOf(seat, mode));
    const winnerSide = Object.keys(sides).find((sd) => sd !== abandonSide);
    return endMatch(room, { winnerSide, abandonSeat: seat, voluntary: true, reason: reason || 'abandono' });
  }
  if (isTasajo(room)) return tasajoAbandon(room, seat, reason);
  // La Longana: el brazo del que abandona queda abierto pa' los
  // demás, y si aún no salió el centro, la salida forzada se suelta.
  if (isLongana(room)) {
    if (m.lBoard) { const arm = m.lBoard.arms.find((a) => a.owner === seat); if (arm) arm.abierto = true; }
    else if (m.leader === seat) m.forcedTile = null;
  }
  // Individual (Sólo pa' sólo / La Quincena / La Longana): queda
  // fuera y los demás siguen; si solo queda uno activo, ese gana.
  const active = activeSeats(room);
  if (active.length <= 1) {
    return endMatch(room, { winnerSide: String(active[0]), abandonSeat: seat, voluntary: true, reason: reason || 'abandono' });
  }
  m.lastEvent = { type: 'abandonContinue', seat, reason: reason || 'abandono' };
  if (room.phase === 'picking') {
    if (m.pickTimers && m.pickTimers[seat]) { clearTimeout(m.pickTimers[seat]); delete m.pickTimers[seat]; }
    if (m.pickAutoAtBySeat) delete m.pickAutoAtBySeat[seat];
    const target = handTarget(room);
    if (active.every((s2) => m.hands[s2].length >= target)) return finishPicking(room);
    pushState(room); schedulePick(room);
    return true;
  }
  if (room.phase === 'handEnd' && (m.pendingLeader === seat || isAbandonedSeat(room, m.pendingLeader))) {
    m.pendingLeader = nextTurnSeat(room, seat);
  }
  if (room.phase === 'playing' && (m.turn === seat || m.passingSeat === seat)) {
    clearTimeout(m.timer); clearTimeout(m.botTimer); clearTimeout(m.passTimer);
    clearTimeout(m.thinkTimer); clearTimeout(m.thinkPhaseTimer);
    m.passingSeat = null; m.jokeSeat = null; m.passJokeLevel = null;
    m.turn = nextTurnSeat(room, seat);
    pushState(room);
    scheduleTurn(room);
    return true;
  }
  pushState(room);
  return true;
}
// Detector de inactividad: solo en Clásica de tantos, donde no hay
// reloj de turno. Exprés (30 s), Carga Tasajo (20 s) y La Quincena
// (1 min) ya resuelven su turno; coger fichas y «sale tú» también
// tienen su propio reloj, así que ahí no se duplica.
function scheduleIdle(room) {
  const m = room.match;
  clearIdle(room);
  if (!m || room.phase !== 'playing' || m.passingSeat !== null) return;
  if (isTasajo(room) || isQuincena(room) || room.settings.pace === 'expres') return;
  const seat = m.turn;
  const p = playerAtSeat(room, seat);
  if (!p || p.bot || !p.connected || isAbandonedSeat(room, seat)) return;
  m.idleTimer = setTimeout(() => {
    if (!rooms.has(room.code) || room.match !== m || room.phase !== 'playing') return;
    if (m.turn !== seat || m.passingSeat !== null) return;
    const pp = playerAtSeat(room, seat);
    if (!pp || pp.bot || !pp.connected || isAbandonedSeat(room, seat)) return;
    m.idleCount = (m.idleCount || 0) + 1;
    const levels = ['ajedrez', 'marti', 'manana', 'yaquelin', 'espabila'];
    m.idle = {
      seat, deadline: Date.now() + IDLE_GRACE_MS,
      level: drawPhrase('idle', levels), seq: m.idleCount,
    };
    m.lastEvent = { type: 'idleWarn', seat, seq: m.idleCount };
    pushState(room);
    m.idleGraceTimer = setTimeout(() => {
      if (!rooms.has(room.code) || room.match !== m || room.phase !== 'playing') return;
      if (!m.idle || m.idle.seat !== seat || m.turn !== seat || m.passingSeat !== null) return;
      voluntaryAbandon(room, seat, 'inactividad');
    }, IDLE_GRACE_MS);
  }, IDLE_WARN_MS);
}

// Todos cogen a la vez (fallo cazado por Renier el 2026-12-21: «a la
// hora de seleccionar las fichas, se para, hasta que el rival no coge
// fichas, no te deja coger a ti»). Cada asiento tiene su reloj: las
// máquinas cogen a su ritmo y a cada humano que se tarde el sistema
// le completa las suyas (20 s sin coger y luego cada 4 s), sin parar
// a los demás. Coger a mano reinicia solo la espera de quien cogió.
function schedulePick(room) {
  const m = room.match;
  if (!m || room.phase !== 'picking') return;
  if (!m.pickTimers) m.pickTimers = {};
  if (!m.pickAutoAtBySeat) m.pickAutoAtBySeat = {};
  const target = handTarget(room);
  const n = matchCount(room);
  // Nadie elige hasta que termina el dar agua (remolino de ~1,3 s).
  const waitAnim = Math.max(0, (m.pickAnimUntil || 0) - Date.now());
  for (let seat = 0; seat < n; seat++) {
    if (isAbandonedSeat(room, seat)) {
      if (m.pickTimers[seat]) { clearTimeout(m.pickTimers[seat]); delete m.pickTimers[seat]; }
      delete m.pickAutoAtBySeat[seat];
      continue;
    }
    if (m.hands[seat].length >= target) {
      if (m.pickTimers[seat]) { clearTimeout(m.pickTimers[seat]); delete m.pickTimers[seat]; }
      delete m.pickAutoAtBySeat[seat];
      continue;
    }
    if (m.pickTimers[seat]) continue; // su reloj ya corre
    const p = playerAtSeat(room, seat);
    if (!p) { // asiento sin jugador: el sistema coge por él para que la mesa no se pare
      m.pickAutoAtBySeat[seat] = Date.now() + 4000;
      m.pickTimers[seat] = setTimeout(() => { delete m.pickTimers[seat]; autoPick(room, seat); }, 4000);
    } else if (p.bot) {
      m.pickTimers[seat] = setTimeout(() => { delete m.pickTimers[seat]; botPick(room, seat); }, waitAnim + 250 + Math.random() * 450);
    } else {
      const idleWait = waitAnim + (m.pickStalled[seat] ? 4000 : 20000);
      m.pickAutoAtBySeat[seat] = Date.now() + idleWait;
      m.pickTimers[seat] = setTimeout(() => { delete m.pickTimers[seat]; autoPick(room, seat); }, idleWait);
    }
  }
  // pickTurn se conserva solo como referencia visual (primer asiento
  // al que aún le faltan fichas); ya no manda en quién puede coger.
  m.pickTurn = m.hands.findIndex((h, s2) => !isAbandonedSeat(room, s2) && h.length < target);
}

// El sistema coge una ficha libre al azar por quien se tardó eligiendo.
function autoPick(room, seat) {
  const m = room.match;
  if (!m || room.phase !== 'picking' || m.hands[seat].length >= handTarget(room)) return;
  const free = m.taken.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  if (!free.length) return;
  m.pickStalled[seat] = true; // este jugador sigue tardando: las próximas le llegan cada 4 s
  m.lastEvent = { type: 'autoPick', seat, count: m.hands[seat].length + 1 };
  if (!doPick(room, seat, free[Math.floor(Math.random() * free.length)])) schedulePick(room);
}

// Quita de la cola las fichas que ya no están libres.
function pruneQueue(room, seat) {
  const m = room.match;
  if (!m || !m.pickQueues[seat]) return;
  m.pickQueues[seat] = m.pickQueues[seat].filter((idx) => m.taken[idx] === null);
}

function pickQueued(room, seat) {
  // Ya no hay cola por turnos: cada ficha tocada entra al momento.
  // Se conserva la función por compatibilidad interna.
  schedulePick(room);
  return false;
}

// Apartar fichas deslizando el dedo (o tocando fuera de turno): el servidor
// valida cada índice (libre, sin repetir, dentro del tapete) y solo guarda
// las primeras válidas hasta completar las que le faltan al jugador. La
// cola no salta turnos: cada ficha se coge cuando le toca en orden de
// asientos. Si es su turno, la primera se coge al instante.
function queuePicks(room, seat, indices) {
  const m = room.match;
  if (!m || room.phase !== 'picking') return false;
  if (Date.now() < (m.pickAnimUntil || 0)) return false; // dando agua: aún no se elige
  if (!Number.isInteger(seat) || seat < 0 || seat >= matchCount(room)) return false;
  const p = playerAtSeat(room, seat);
  if (!p || p.bot) return false;
  if (!Array.isArray(indices)) return false;
  pruneQueue(room, seat);
  const queue = m.pickQueues[seat] || (m.pickQueues[seat] = []);
  const remaining = handTarget(room) - m.hands[seat].length - queue.length;
  if (remaining <= 0) { pushState(room); return false; }
  const seen = new Set(queue);
  const valid = [];
  for (const raw of indices) {
    const idx = Number(raw);
    if (!Number.isInteger(idx) || idx < 0 || idx >= 55) continue;
    if (m.taken[idx] !== null || seen.has(idx)) continue;
    seen.add(idx); valid.push(idx);
    if (valid.length >= remaining) break; // más de las permitidas: solo las primeras
  }
  if (!valid.length) { pushState(room); return false; }
  m.pickStalled[seat] = false; // este jugador está eligiendo: se reinicia su espera del sistema
  // Todos a la vez: cada ficha tocada entra al momento en su mano,
  // sin esperar a que el rival coja las suyas.
  let picked = 0;
  for (const idx of valid) {
    if (room.phase !== 'picking') break;
    if (doPick(room, seat, idx, true)) picked++;
  }
  if (picked && room.phase === 'picking') {
    broadcast(room, { type: 'sound', sound: 'toc' });
    m.lastEvent = { type: 'pick', seat, count: m.hands[seat].length };
    pushState(room);
    schedulePick(room);
  }
  return picked > 0;
}

function botPick(room, seat) {
  const m = room.match;
  if (!m || room.phase !== 'picking') return;
  const p = playerAtSeat(room, seat);
  if (!p || !p.bot) { schedulePick(room); return; } // el asiento cambió: reprogramar según quién sea ahora
  const free = m.taken.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  if (!free.length) { schedulePick(room); return; }
  if (!doPick(room, seat, free[Math.floor(Math.random() * free.length)])) autoPick(room, seat);
}

function doPick(room, seat, idx, quiet = false) {
  const m = room.match;
  if (!m || room.phase !== 'picking') return false;
  if (!Number.isInteger(idx) || idx < 0 || idx >= 55 || m.taken[idx] !== null) return false;
  if (m.hands[seat].length >= handTarget(room)) return false;
  // Su reloj se rearma al coger: 20 s frescos para su próxima ficha.
  if (m.pickTimers && m.pickTimers[seat]) { clearTimeout(m.pickTimers[seat]); delete m.pickTimers[seat]; }
  if (m.pickAutoAtBySeat) delete m.pickAutoAtBySeat[seat];
  m.taken[idx] = seat;
  // La ficha cogida sale de todas las colas de apartadas.
  m.pickQueues = m.pickQueues.map((q) => q.filter((x) => x !== idx));
  m.hands[seat].push(m.deck[idx]);
  m.lastEvent = { type: 'pick', seat, count: m.hands[seat].length };
  if (!quiet) broadcast(room, { type: 'sound', sound: 'toc' });
  const target = handTarget(room);
  if (activeSeats(room).every((s2) => m.hands[s2].length >= target)) return finishPicking(room);
  m.pickTurn = m.hands.findIndex((h, s2) => !isAbandonedSeat(room, s2) && h.length < target);
  if (!quiet) { pushState(room); schedulePick(room); }
  return true;
}

function finishPicking(room) {
  const m = room.match;
  clearPickTimers(m);
  m.sleeping = m.deck.filter((_, i) => m.taken[i] === null);
  m.deck = []; m.taken = []; m.scatter = []; m.pickQueues = [];
  replayStartHand(room);
  if (isTasajo(room)) return tasajoSalida(room);
  // Cambio de 5+ dobles por dormidas, tras la elección (bots de una vez).
  m.swapOffer = m.hands.map((h, s) => (!isAbandonedSeat(room, s) && h.filter(G.isDouble).length >= 5 ? s : -1)).filter((s) => s >= 0);
  for (const s of [...m.swapOffer]) {
    const p = playerAtSeat(room, s);
    if (p && p.bot) doSwap(room, s);
  }
  if (isLongana(room)) {
    if (m.handNumber === 1 && m.rematchLeader !== null && m.rematchLeader !== undefined && !isAbandonedSeat(room, m.rematchLeader)) {
      // Revancha: sale el ganador del partido anterior al centro con
      // la ficha que quiera, como en el resto de su mesa.
      m.leader = m.rematchLeader; m.forcedTile = null;
      m.lastEvent = { type: 'rematchLead', seat: m.rematchLeader, longana: true };
    } else if (m.handNumber === 1) {
      // Primera mano: sale el doble más alto y va al centro de la
      // cruz. Sin ningún doble en mesa (todo en las dormidas), sale
      // la ficha más alta al centro (a veredicto de Renier).
      let best = null;
      m.hands.forEach((h, seat) => { if (isAbandonedSeat(room, seat)) return; h.forEach((t) => {
        if (G.isDouble(t) && (!best || t[0] > best.tile[0])) best = { seat, tile: t };
      }); });
      if (best) {
        m.leader = best.seat; m.forcedTile = G.tileId(best.tile);
        m.lastEvent = { type: 'longanaCantado', seat: best.seat, tile: best.tile, doble: best.tile[0] };
      } else {
        const lead = G.firstLeader(m.hands.map((h, s2) => (isAbandonedSeat(room, s2) ? [] : h)));
        m.leader = lead.seat; m.forcedTile = G.tileId(lead.tile);
        m.lastEvent = { type: 'longanaSinDoble', seat: lead.seat, tile: lead.tile };
      }
    } else {
      // Siguientes manos: sale el ganador de la mano anterior al
      // centro con la ficha que quiera (decisión a veredicto; en
      // empate de tranque repite quien salió, como la data doble).
      m.leader = (m.pendingLeader === null || m.pendingLeader === undefined || isAbandonedSeat(room, m.pendingLeader))
        ? nextTurnSeat(room, m.pendingLeader || 0) : m.pendingLeader;
      m.forcedTile = null;
      m.lastEvent = { type: 'newHand', seat: m.leader, handNumber: m.handNumber, longana: true };
    }
  } else if (isQuincena(room)) {
    if (m.handNumber === 1) {
      // Primera data: se canta doble nueve, doble ocho… hasta que
      // alguien tenga el doble cantado; ese sale con ese doble por
      // las 4 cabezas. (También en la revancha: la primera data de
      // La Quincena siempre se canta.)
      let best = null;
      m.hands.forEach((h, seat) => { if (isAbandonedSeat(room, seat)) return; h.forEach((t) => {
        if (G.isDouble(t) && (!best || t[0] > best.tile[0])) best = { seat, tile: t };
      }); });
      if (best) {
        m.leader = best.seat; m.forcedTile = G.tileId(best.tile);
        m.lastEvent = { type: 'quincenaCantado', seat: best.seat, tile: best.tile, doble: best.tile[0] };
      } else {
        // Sin ningún doble en la mesa (todo en las dormidas): sale
        // la ficha más alta, sin cruz. A veredicto de Renier.
        const lead = G.firstLeader(m.hands.map((h, s2) => (isAbandonedSeat(room, s2) ? [] : h)));
        m.leader = lead.seat; m.forcedTile = G.tileId(lead.tile);
        m.lastEvent = { type: 'quincenaSinDoble', seat: lead.seat, tile: lead.tile };
      }
    } else {
      // Siguiente data: salida libre, sin obligación de doble. Si la
      // salida no suma múltiplo de 5, no anota nada.
      m.leader = isAbandonedSeat(room, m.pendingLeader) ? nextTurnSeat(room, m.pendingLeader) : m.pendingLeader; m.forcedTile = null;
      m.lastEvent = { type: 'newHand', seat: m.pendingLeader, handNumber: m.handNumber, quincena: true };
    }
  } else if (m.handNumber === 1 && m.rematchLeader !== null && m.rematchLeader !== undefined) {
    // Revancha: sale el ganador del partido anterior con la ficha que
    // quiera (sin salida obligada por el doble más alto).
    m.leader = m.rematchLeader; m.forcedTile = null;
    m.lastEvent = { type: 'rematchLead', seat: m.rematchLeader };
  } else if (m.handNumber === 1) {
    const lead = G.firstLeader(m.hands.map((h, s2) => (isAbandonedSeat(room, s2) ? [] : h)));
    m.leader = lead.seat; m.forcedTile = G.tileId(lead.tile);
    m.lastEvent = { type: 'firstLead', seat: lead.seat, tile: lead.tile };
  } else {
    m.leader = isAbandonedSeat(room, m.pendingLeader) ? nextTurnSeat(room, m.pendingLeader) : m.pendingLeader;
    m.lastEvent = { type: 'newHand', seat: m.leader, handNumber: m.handNumber, dataDoble: m.dataDoble };
  }
  m.turn = m.leader;
  if (m.replayHand) m.replayHand.leader = m.leader;
  const polloAnnounced = maybeAnnouncePollo(room);
  maybeAnnounceStartJoke(room, polloAnnounced ? SIGN_LONG_MS : 0);
  room.phase = 'playing';
  pushState(room);
  scheduleTurn(room);
  return true;
}

// Broma de Renier (2026-12-22): la pollona que se acerca. Al arrancar
// una data en la que un bando está a tiro de cerrar el partido (a 50
// tantos o menos de la meta: una data buena lo cierra) y otro bando
// sigue a 0 tantos, se anuncia a toda la mesa una de sus dos frases,
// en rotación sin repetirse seguida. Vale en parejas, 1 contra 1 y
// sólo pa' sólo (quien esté a cero); no en Carga Tasajo (sin tantos)
// ni en La Quincena (sin pollona). Si la data no cierra el partido y
// el riesgo sigue en la siguiente, se anuncia otra vez con la otra
// frase.
function maybeAnnouncePollo(room) {
  const m = room.match;
  if (!m || isTasajo(room) || isQuincena(room)) return false;
  const ss = sideScores(room);
  const sides = G.sidesOf(room.settings.mode, isLongana(room) ? matchCount(room) : seatCountFor(room.settings.mode));
  const entries = Object.entries(ss);
  if (!entries.length) return false;
  const leaderScore = Math.max(...entries.map(([, v]) => v || 0));
  if (!(leaderScore > 0) || room.settings.target - leaderScore > 50) return false;
  const zeroSides = entries.filter(([, v]) => (v || 0) === 0).map(([sd]) => sd);
  if (!zeroSides.length) return false;
  m.polloCount = (m.polloCount || 0) + 1;
  const polloLevels = ['calienta', 'amarra'];
  m.polloLevel = drawPhrase('pollo', polloLevels);
  m.polloSeats = zeroSides.flatMap((sd) => sides[sd] || []);
  m.polloPhase = 1;
  if (m.lastEvent) {
    m.lastEvent = { ...m.lastEvent, polloLevel: m.polloLevel, polloSeq: m.polloCount, polloSeats: m.polloSeats.slice() };
  }
  clearTimeout(m.polloTimer);
  const seq = m.polloCount;
  m.polloTimer = setTimeout(() => {
    if (m.polloCount !== seq) return;
    m.polloSeats = []; m.polloLevel = null; m.polloPhase = 0;
    if (rooms.has(room.code)) pushState(room);
  }, fastMs(SIGN_LONG_MS, 300));
  return true;
}

// Respuestas a las frases de inicio (Renier, 2026-12-25): un rival
// contesta en diálogo de mesa, visible para todos, justo después de
// la frase de arranque y en cola sin taparla. Tres grupos:
// - A general, para cualquier arranque (incluye las del ciego/mudo
//   de siempre, que quedan en la rotación).
// - B para bajarle los humos al que presume: buena mano (5+ de un
//   número), «Tengo buena data», «Estoy en la playa», «Estoy en
//   África» y «Estoy en tanga» (incluye las respuestas de buena
//   mano de siempre al final de la rotación).
// - C para responder al que llora: «Estoy enyerbao» (y «estoy
//   gordo» / «tengo mala data» si algún día entran).
// La respuesta sale del grupo que toca y 1 de cada 3 es una general
// del A, para variar; cada grupo rota sin repetirse seguida y como
// los grupos no comparten frases, tampoco se repite el letrero.
const RESP_A = ['respA0', 'respA1', 'respA2', 'respA3', 'respA4', 'ciegomudo', 'mudo'];
const RESP_B = ['respB0', 'respB1', 'respB2', 'respB3', 'respB4', 'respB5', 'respB6',
  'suave', 'oso', 'toro', 'victoria'];
const RESP_C = ['respC0', 'respC1', 'respC2', 'respC3', 'respC4'];
function startTone(kind, level) {
  if (kind === 'buena') return 'humos';
  if (['buenadata', 'playaStart', 'africa', 'tanga'].includes(level)) return 'humos';
  if (['enyerbao', 'gordo', 'maladata'].includes(level)) return 'lloron';
  return 'general';
}
function pickStartReply(m, tone) {
  m.respCount = (m.respCount || 0) + 1;
  if (tone === 'general' || m.respCount % 3 === 0) {
    m.respACount = (m.respACount || 0) + 1;
    return drawPhrase('respA', RESP_A);
  }
  if (tone === 'lloron') {
    m.respCCount = (m.respCCount || 0) + 1;
    return drawPhrase('respC', RESP_C);
  }
  m.respBCount = (m.respBCount || 0) + 1;
  return drawPhrase('respB', RESP_B);
}

// Bromas de arranque de Renier (2026-12-22), en diálogo de dos
// letreros seguidos con nombres, como el de Kimbá. Vale en parejas,
// 1 contra 1 y sólo pa' sólo; no en Carga Tasajo ni en La Quincena.
// - Buena mano: si alguien cogió 5 o más fichas de un mismo número,
//   lo dice rotando y otro jugador le contesta rotando. La frase ya
//   insinúa la mano (es su mesa); no se revela ningún número.
// - Arranque extremo, de vez en cuando y NO muy seguido (criterio a
//   su veredicto): solo si una mano es extrema (gordo: 95+ puntos en
//   la mano; bajito: 45 o menos) y como mucho una vez cada 4 datas.
//   Dice en rotación general, sin repetirse seguida y sin atar la
//   frase a gordo/bajito: «Estoy en África», «Estoy en la playa» y
//   las tres de Renier del 2026-12-23, «Estoy enyerbao», «Tengo
//   buena data» y «Estoy en tanga». Un contrario le contesta con
//   las respuestas de Renier del 2026-12-25 (ver RESP_A/B/C).
// Si en la misma data hay buena mano, manda esa y África/playa espera.
function maybeAnnounceStartJoke(room, delayMs) {
  const m = room.match;
  if (!m || isTasajo(room) || isQuincena(room)) return false;
  const n = matchCount(room);
  const contraryOf = (seat) => {
    for (let i = 1; i <= n; i++) {
      const cand = (seat + i) % n;
      if (room.settings.mode !== 'parejas' || (cand % 2) !== (seat % 2)) return cand;
    }
    return (seat + 1) % n;
  };
  let joke = null;
  // Buena mano: 5+ fichas de un mismo número (la más cargada manda).
  let best = null;
  m.hands.forEach((hand, seat) => {
    const counts = Array(10).fill(0);
    hand.forEach((t) => { counts[t[0]]++; if (t[1] !== t[0]) counts[t[1]]++; });
    const top = Math.max(...counts);
    if (top >= 5 && (!best || top > best.top)) best = { seat, top };
  });
  if (best) {
    m.buenaCount = (m.buenaCount || 0) + 1;
    m.buenaReplyCount = (m.buenaReplyCount || 0) + 1;
    const buenaLevels = ['fidel', 'coquito', 'yegua'];
    const buenaLevel = drawPhrase('buena', buenaLevels);
    joke = {
      kind: 'buena', seat: best.seat, responder: contraryOf(best.seat),
      level: buenaLevel, tone: startTone('buena', buenaLevel),
      replyLevel: pickStartReply(m, startTone('buena', buenaLevel)),
    };
  } else if (m.handNumber - (m.lastAfricaHand === undefined ? -99 : m.lastAfricaHand) >= 4) {
    const points = m.hands.map((h) => G.handPoints(h));
    const gordoSeat = points.indexOf(Math.max(...points));
    const bajitoSeat = points.indexOf(Math.min(...points));
    let kind = null; let seat = null;
    if (points[gordoSeat] >= 95) { kind = 'africa'; seat = gordoSeat; }
    else if (points[bajitoSeat] <= 45) { kind = 'playaStart'; seat = bajitoSeat; }
    if (kind) {
      m.lastAfricaHand = m.handNumber;
      m.africaCount = (m.africaCount || 0) + 1;
      m.mudoCount = (m.mudoCount || 0) + 1;
      const startLevels = ['africa', 'playaStart', 'enyerbao', 'buenadata', 'tanga'];
      const startLevel = drawPhrase('arranque', startLevels);
      joke = {
        kind, seat, responder: contraryOf(seat),
        level: startLevel, tone: startTone(kind, startLevel),
        replyLevel: pickStartReply(m, startTone(kind, startLevel)),
      };
    }
  }
  if (!joke) return false;
  m.startSeq = (m.startSeq || 0) + 1;
  joke.seq = m.startSeq;
  joke.phase = delayMs ? 0 : 1;
  m.startJoke = joke;
  clearTimeout(m.startTimer); clearTimeout(m.startPhaseTimer);
  const seq = m.startSeq;
  const phaseAt = (phase, ms, fast) => setTimeout(() => {
    if (m.startSeq !== seq || !m.startJoke || m.startJoke.seq !== seq) return;
    if (phase === 0) m.startJoke = null; else m.startJoke.phase = phase;
    if (rooms.has(room.code)) pushState(room);
  }, fastMs(ms, fast));
  if (delayMs) m.startPhaseTimer = phaseAt(1, delayMs, 300);
  // Segunda fase (la respuesta) y limpieza, encadenadas tras la primera.
  const replyTimer = phaseAt(2, (delayMs || 0) + SIGN_MS, delayMs ? 550 : 250);
  const clearTimer = phaseAt(0, (delayMs || 0) + SIGN_MS * 2, delayMs ? 800 : 500);
  m.startTimer = clearTimer;
  m.startPhaseTimer = replyTimer;
  return true;
}

// Carga Tasajo: cada cual elige a mano una ficha del resto para discutir
// la salida (Renier: debe ser manual). Se elige por el dorso entre las
// fichas que quedaron en la mesa; cuando todos eligieron se viran a la
// vez y sale la más alta. En empate, los empatados eligen otra vez.
function tasajoSalida(room) {
  const m = room.match;
  m.sleeping = G.shuffle(m.sleeping);
  if (!m.sleeping.length) {
    m.leader = 0; m.turn = 0; m.forcedTile = null; m.salida = null;
    if (m.replayHand) m.replayHand.leader = 0;
    room.phase = 'playing';
    pushState(room);
    scheduleTurn(room);
    return true;
  }
  m.salida = { round: 1, contenders: Array.from({ length: matchCount(room) }, (_, s) => s), picks: {}, draws: null, winner: null };
  m.lastEvent = { type: 'salidaPick', round: 1 };
  room.phase = 'salida';
  pushState(room);
  tasajoSalidaSchedule(room);
  return true;
}

function tasajoSalidaSchedule(room) {
  const m = room.match;
  clearTimeout(m.salidaTimer);
  if (!m.salida || m.salida.draws) return;
  m.salida.endsAt = Date.now() + 20000;
  // Las máquinas eligen enseguida; a los humanos se les da su tiempo y
  // si se tardan el sistema elige por ellos (20 s).
  for (const seat of m.salida.contenders) {
    if (m.salida.picks[seat] !== undefined) continue;
    const p = playerAtSeat(room, seat);
    if (p && p.bot) {
      setTimeout(() => {
        if (!rooms.has(room.code) || room.phase !== 'salida' || !m.salida || m.salida.draws) return;
        const taken = new Set(Object.values(m.salida.picks));
        const free = m.sleeping.map((_, i) => i).filter((i) => !taken.has(i));
        if (free.length) tasajoSalidaPick(room, seat, free[Math.floor(Math.random() * free.length)]);
      }, 700 + Math.random() * 800);
    }
  }
  m.salidaTimer = setTimeout(() => {
    if (!rooms.has(room.code) || room.phase !== 'salida' || !m.salida || m.salida.draws) return;
    for (const seat of m.salida.contenders) {
      if (m.salida.picks[seat] === undefined) {
        const taken = new Set(Object.values(m.salida.picks));
        const free = m.sleeping.map((_, i) => i).filter((i) => !taken.has(i));
        if (free.length) m.salida.picks[seat] = free[Math.floor(Math.random() * free.length)];
      }
    }
    tasajoSalidaReveal(room);
  }, 20000);
}

function tasajoSalidaPick(room, seat, idx) {
  const m = room.match;
  if (!isTasajo(room) || room.phase !== 'salida' || !m.salida || m.salida.draws) return false;
  if (!m.salida.contenders.includes(seat) || m.salida.picks[seat] !== undefined) return false;
  if (!Number.isInteger(idx) || idx < 0 || idx >= m.sleeping.length) return false;
  if (Object.values(m.salida.picks).includes(idx)) return false;
  m.salida.picks[seat] = idx;
  broadcast(room, { type: 'sound', sound: 'toc' });
  if (m.salida.contenders.every((s) => m.salida.picks[s] !== undefined)) return tasajoSalidaReveal(room);
  pushState(room);
  return true;
}

function tasajoSalidaReveal(room) {
  const m = room.match;
  clearTimeout(m.salidaTimer);
  const draws = m.salida.contenders.map((seat) => ({ seat, tile: m.sleeping[m.salida.picks[seat]] || [0, 0] }));
  const val = (d) => G.tileSum(d.tile) * 10 + Math.max(d.tile[0], d.tile[1]);
  const best = Math.max(...draws.map(val));
  const winners = draws.filter((d) => val(d) === best);
  m.salida.draws = draws;
  if (winners.length > 1) {
    m.lastEvent = { type: 'salidaTie', draws, contenders: winners.map((d) => d.seat) };
    pushState(room);
    scheduleTransition(room, fastMs(2600, 200), () => {
      if (!rooms.has(room.code) || room.phase !== 'salida' || !m.salida || !m.salida.draws) return;
      m.sleeping = G.shuffle(m.sleeping);
      m.salida = { round: m.salida.round + 1, contenders: winners.map((d) => d.seat), picks: {}, draws: null, winner: null };
      m.lastEvent = { type: 'salidaPick', round: m.salida.round };
      pushState(room);
      tasajoSalidaSchedule(room);
    });
    return true;
  }
  m.leader = winners[0].seat; m.turn = m.leader; m.forcedTile = null;
  if (m.replayHand) m.replayHand.leader = m.leader;
  m.salida.winner = m.leader;
  m.lastEvent = { type: 'salida', seat: m.leader, draws };
  pushState(room);
  scheduleTransition(room, fastMs(3200, 250), () => {
    if (!rooms.has(room.code) || room.phase !== 'salida') return;
    room.phase = 'playing';
    m.salida = null;
    pushState(room);
    scheduleTurn(room);
  });
  return true;
}

function tasajoCanPlay(room, seat) { return G.legalMoves(room.match.hands[seat], room.match.ends).length > 0; }

function tasajoKindForPlace(place) {
  return place === 0 ? 'tasajoWin' : place === 1 ? 'tasajoSegundo' : place === 2 ? 'tasajoTercero' : 'tasajoLose';
}
// La victoria se cuenta en el momento de ganar el puesto: quien queda
// libre puede irse de la sala sin esperar al final y su triunfo ya
// quedó anotado. winsCounted evita contarla dos veces al cerrar.
function tasajoCountWin(room, seat) {
  const m = room.match;
  if (m.winsCounted.includes(seat)) return;
  m.winsCounted.push(seat);
  const p = playerAtSeat(room, seat);
  const snap = participantAtSeat(room, seat);
  if (snap && snap.bot) return;
  const name = (m.seatNames && m.seatNames[seat]) || (snap ? snap.name : null);
  if (name) room.wins[name] = (room.wins[name] || 0) + 1;
  // La Pulla en Carga Tasajo: 1.º 25, 2.º 15, 3.º 10 pullas.
  const place = m.exited.indexOf(seat);
  const amount = place === 0 ? 25 : place === 1 ? 15 : place === 2 ? 10 : 0;
  if (amount && snap && !snap.bot) {
    const w = snap.pid ? wallets.get(snap.pid) : null;
    if (w) w.wins += 1;
    if (p && !p.bot) awardPulla(p, amount, i18nMsg('k1045',{p0:((place === 0 ? i18nMsg('k0482') : place === 1 ? i18nMsg('k0483') : i18nMsg('k0484')))}));
    else if (w) { w.balance += amount; w.lifetime += amount; saveWalletsSoon(); }
  }
}

function tasajoExit(room, seat, reason) {
  const m = room.match;
  if (!m.exited.includes(seat)) m.exited.push(seat);
  replayEvent(room, { t: 'exit', seat });
  const place = m.exited.length - 1;
  m.lastEvent = { type: 'tasajoExit', seat, reason, place: m.exited.length };
  const remaining = activeSeats(room);
  if (remaining.length <= 1) return endTasajo(room, remaining[0]);
  // Renier (2026-12-21): «cuando gane el primer jugador: que salga
  // celebracion y el quede libre de la partida (afuera) para que no
  // este castigado esperando a que termine la partida y pueda seguir
  // jugando, cuando gane el segundo jugador lo mismo, y ya en la
  // mesa quedarian los dos ultimos siguen jugando». Al ganar su
  // puesto, el jugador celebra al momento, su asiento se libera y
  // puede irse a otra mesa sin esperar; la partida sigue con los
  // activos que quedan hasta que solo quede uno: el perdedor.
  tasajoCountWin(room, seat);
  m.celebrated.push(seat);
  const p = playerAtSeat(room, seat);
  if (p && p.bot) {
    room.players.delete(p.id); // la máquina ganadora sale de la mesa
  } else if (p) {
    p.freedSeat = seat; p.tasajoFree = true; p.seat = null;
    send(p, {
      type: 'celebrate', kind: tasajoKindForPlace(place), youWon: true, free: true, place: place + 1,
      marks: { tasajo: true, placements: m.exited.slice(), names: m.seatNames || [], loserSeat: null, pullaAward: place === 0 ? 25 : place === 1 ? 15 : place === 2 ? 10 : 0 },
    });
  }
  return false;
}

// Abandonar en Carga Tasajo: queda fuera como último y los demás
// siguen; si solo queda uno activo, ese gana su puesto y se cierra.
function tasajoAbandon(room, seat, reason) {
  const m = room.match;
  m.lastEvent = { type: 'abandonContinue', seat, reason: reason || 'abandono' };
  if (room.phase === 'salida' && m.salida) {
    m.salida.contenders = m.salida.contenders.filter((x) => x !== seat);
    delete m.salida.picks[seat];
  }
  const remaining = activeSeats(room);
  if (remaining.length <= 1) {
    if (remaining.length === 1 && !m.exited.includes(remaining[0])) {
      m.exited.push(remaining[0]);
      tasajoCountWin(room, remaining[0]);
    }
    return endTasajo(room, seat);
  }
  if (room.phase === 'picking') {
    if (m.pickTimers && m.pickTimers[seat]) { clearTimeout(m.pickTimers[seat]); delete m.pickTimers[seat]; }
    if (m.pickAutoAtBySeat) delete m.pickAutoAtBySeat[seat];
    const target = handTarget(room);
    if (remaining.every((s2) => m.hands[s2].length >= target)) return finishPicking(room);
    pushState(room); schedulePick(room);
    return true;
  }
  if (room.phase === 'salida' && m.salida && !m.salida.draws) {
    if (m.salida.contenders.every((s2) => m.salida.picks[s2] !== undefined)) return tasajoSalidaReveal(room);
    pushState(room); tasajoSalidaSchedule(room);
    return true;
  }
  if (room.phase === 'playing' && (m.turn === seat || m.passingSeat === seat)) {
    clearTimeout(m.timer); clearTimeout(m.botTimer); clearTimeout(m.passTimer);
    m.passingSeat = null;
    m.turn = nextTurnSeat(room, seat);
    pushState(room); scheduleTurn(room);
    return true;
  }
  pushState(room);
  return true;
}
function endTasajo(room, loserSeat) {
  room.rematchProposal = null;
  const m = room.match;
  clearTimeout(m.timer); clearTimeout(m.botTimer); clearTimeout(m.passTimer); clearTimeout(m.thinkTimer); clearTimeout(m.thinkPhaseTimer);
  clearIdle(room); clearCancelVote(room);
  // placements lleva solo los puestos ganados; el último va en
  // loserSeat y quien abandonó en abandonSeat (queda último).
  const placements = m.exited.slice();
  const winnerSeats = placements.slice();
  m.result = { tasajo: true, placements, loserSeat, winnerSeats, names: m.seatNames || [], abandonSeat: m.abandonSeat !== undefined ? m.abandonSeat : null };
  m.result.replay = replayFinish(room, { placements, loserSeat, abandonSeat: m.result.abandonSeat });
  room.prevWinnerSeat = placements[0] !== undefined ? placements[0] : null;
  room.phase = 'matchEnd';
  // Quien quedó libre ya contó su victoria al salir; aquí solo se
  // cuenta a quien gana su puesto con el cierre de la mesa.
  winnerSeats.forEach((seat) => tasajoCountWin(room, seat));
  for (const p of room.players.values()) {
    // Pantallas por puesto (Renier): al ganador su celebración de
    // ganador; al segundo «Segundo Lugar»; al tercero «Tercer Lugar»;
    // al último «Perdiste». Quien quedó libre ya celebró al salir y
    // no se le repite; el espectador ve el fin neutro.
    const seat = p.seat !== null && p.seat !== undefined ? p.seat
      : (p.freedSeat !== null && p.freedSeat !== undefined ? p.freedSeat : null);
    if (seat !== null && m.celebrated.includes(seat)) continue;
    const place = seat !== null ? placements.indexOf(seat) : -1;
    const isLoser = seat !== null && (seat === loserSeat || isAbandonedSeat(room, seat));
    const youWon = seat !== null ? (place >= 0 && !isLoser) : null;
    const kind = isLoser ? 'tasajoLose' : place >= 0 ? tasajoKindForPlace(place) : 'fin';
    send(p, { type: 'celebrate', kind, youWon, marks: isMatchParticipant(room, p) ? m.result : (({ replay, ...rest }) => rest)(m.result) });
  }
  m.lastEvent = { type: 'matchEnd', tasajo: true, loserSeat, placements };
  pushState(room);
  return true;
}

// Robar una ficha de la mesa (con el sonido del pase, su toc toc).
// Renier (2026-12-22): el jugador elige él mismo qué ficha robar de las
// que quedan a la vista por el dorso, una a una hasta que lleve; nada
// automático. Sin índice válido (máquinas, Exprés al acabarse el tiempo)
// se roba la primera.
function tasajoDraw(room, seat, idx) {
  const m = room.match;
  if (!isTasajo(room) || room.phase !== 'playing' || m.turn !== seat) return false;
  if (tasajoCanPlay(room, seat) || !m.sleeping.length) return false;
  const i = Number.isInteger(idx) && idx >= 0 && idx < m.sleeping.length ? idx : 0;
  const drawnTile = m.sleeping.splice(i, 1)[0];
  m.hands[seat].push(drawnTile);
  replayEvent(room, { t: 'draw', seat, tile: drawnTile.slice() });
  m.lastEvent = { type: 'draw', seat, count: m.hands[seat].length, boneyard: m.sleeping.length };
  broadcast(room, { type: 'sound', sound: 'toctoc' });
  pushState(room);
  scheduleTurn(room, true); // mismo turno: el reloj de 20 s sigue corriendo
  return true;
}

// Robarle una ficha a ciegas al de la derecha cuando la mesa se acabó.
function tasajoSteal(room, seat, idx) {
  const m = room.match;
  if (!isTasajo(room) || room.phase !== 'playing' || m.turn !== seat) return false;
  if (tasajoCanPlay(room, seat) || m.sleeping.length) return false;
  const victim = tasajoStealVictim(room, seat);
  if (victim === null || !m.hands[victim].length) return false;
  const i = Number.isInteger(idx) && idx >= 0 && idx < m.hands[victim].length ? idx : Math.floor(Math.random() * m.hands[victim].length);
  const tile = m.hands[victim].splice(i, 1)[0];
  m.hands[seat].push(tile);
  replayEvent(room, { t: 'steal', seat, victim, tile: tile.slice() });
  m.lastEvent = { type: 'steal', seat, victim, count: m.hands[seat].length };
  broadcast(room, { type: 'sound', sound: 'toctoc' });
  if (!m.hands[victim].length) {
    // Lo dejaste sin fichas: ya ganó y sale; sigues robando al siguiente.
    if (tasajoExit(room, victim, 'robado')) return true;
  }
  pushState(room);
  scheduleTurn(room, true); // mismo turno: el reloj de 20 s sigue corriendo
  return true;
}

// Red de seguridad: bloqueo total rarísimo (las dos cabezas agotadas en la
// cadena). Renier: «no existe tranque»; si pasara, pierde el más cargado.
function tasajoDeadlocked(room) {
  const m = room.match;
  if (m.sleeping.length) return false;
  for (const s of activeSeats(room)) {
    if (tasajoCanPlay(room, s)) return false;
  }
  return true;
}

function tasajoBotStep(room) {
  const m = room.match;
  if (!m || room.phase !== 'playing') return;
  const seat = m.turn;
  const p = playerAtSeat(room, seat);
  if (!p || !p.bot) return;
  if (tasajoCanPlay(room, seat)) {
    const mv = G.botChooseMove(m.hands[seat], m.ends);
    if (mv && playTile(room, seat, mv.idx, mv.end, true)) return;
    tasajoAuto(room); // la elegida no entró: robar/jugar a la fuerza
    return;
  }
  const ok = m.sleeping.length ? tasajoDraw(room, seat) : tasajoSteal(room, seat, -1);
  if (!ok) tasajoAuto(room);
}

function doSwap(room, seat) {
  const m = room.match;
  const hand = m.hands[seat];
  const doubles = hand.filter(G.isDouble);
  if (doubles.length < 5 || !m.swapOffer.includes(seat)) return false;
  const rest = hand.filter((t) => !G.isDouble(t));
  const draw = m.sleeping.splice(0, doubles.length);
  m.hands[seat] = rest.concat(draw);
  replayEvent(room, { t: 'swap', seat, out: replayCloneTiles(doubles), in: replayCloneTiles(draw) });
  m.sleeping = G.shuffle(m.sleeping.concat(doubles));
  m.swapOffer = m.swapOffer.filter((s) => s !== seat);
  m.lastEvent = { type: 'swap', seat, count: doubles.length };
  // Si la ficha de salida obligada salió en el cambio, se recalcula la salida.
  if (m.forcedTile && !m.hands[m.leader].some((t) => G.tileId(t) === m.forcedTile)) {
    const lead = G.firstLeader(m.hands.map((h, s2) => (isAbandonedSeat(room, s2) ? [] : h)));
    m.leader = lead.seat; m.forcedTile = G.tileId(lead.tile); m.turn = lead.seat;
    m.lastEvent = isQuincena(room)
      ? { type: 'quincenaCantado', seat: lead.seat, tile: lead.tile, doble: lead.tile[0] }
      : isLongana(room)
        ? { type: 'longanaCantado', seat: lead.seat, tile: lead.tile, doble: lead.tile[0] }
        : { type: 'firstLead', seat: lead.seat, tile: lead.tile };
  }
  return true;
}

// Jugadas que el jugador en turno puede hacer de verdad (con salida obligada).
function playableMoves(room, seat) {
  const m = room.match;
  if (!m || !Array.isArray(m.hands[seat])) return [];
  const moves = isQuincena(room) ? qLegalMoves(m.hands[seat], m.qBoard) : isLongana(room) ? lLegalMoves(m.hands[seat], m.lBoard, seat) : G.legalMoves(m.hands[seat], m.ends);
  return m.forcedTile ? moves.filter((x) => G.tileId(m.hands[seat][x.idx]) === m.forcedTile) : moves;
}


// Transiciones de fase con red de seguridad: la función queda guardada
// y si su reloj se pierde, el vigilante la ejecuta al vencer de sobra.
function scheduleTransition(room, ms, fn) {
  const m = room.match;
  if (!m) return;
  clearTimeout(m.transitionTimer);
  m.transitionAt = Date.now() + ms;
  m.transitionFn = fn;
  m.transitionTimer = setTimeout(() => {
    if (m.transitionFn !== fn) return;
    m.transitionFn = null;
    try { fn(); } catch (e) { console.error('transición:', e); }
  }, ms);
}
function clearTransition(m) {
  if (!m) return;
  clearTimeout(m.transitionTimer); m.transitionTimer = null; m.transitionFn = null; m.transitionAt = null;
}

// Elegir jugada automática respetando la salida obligada. Antes la
// máquina clásica elegía sin mirar la ficha forzada: si salía ella
// con el doble más alto y elegía otra, el servidor rechazaba la
// jugada, nadie reintentaba y en Clásica (sin reloj) la mesa se
// paraba para siempre en su turno (Damaris, 2026-12-22).
function chooseAutoMove(room, seat) {
  const m = room.match;
  if (isQuincena(room)) return qBotChoose(room, seat);
  if (isLongana(room)) return lBotChoose(room, seat);
  const moves = playableMoves(room, seat);
  if (!moves.length) return null;
  const hand = m.hands[seat];
  let best = null;
  for (const mv of moves) {
    const t = hand[mv.idx];
    let score = G.tileSum(t) * 2;
    if (G.isDouble(t)) score += 3;
    if (m.ends) {
      const other = t[0] === (mv.end === 'L' ? m.ends[0] : m.ends[1]) ? t[1] : t[0];
      const rest = hand.filter((_, i) => i !== mv.idx);
      if (rest.some((x) => x[0] === other || x[1] === other)) score += 4;
      if (rest.length === 0 && ((t[0] === m.ends[0] && t[1] === m.ends[1]) || (t[1] === m.ends[0] && t[0] === m.ends[1]))) score += 20;
    }
    score += Math.random() * 2;
    if (!best || score > best.score) best = { ...mv, score };
  }
  return best;
}

// Resolver a la fuerza el turno en curso: jugar la primera válida
// que entre o pasarse. En Carga Tasajo, robar hasta llevar y jugar.
function forceTurn(room) {
  const m = room.match;
  if (!m || room.phase !== 'playing') return false;
  if (m.passingSeat !== null) return forceAdvancePass(room);
  const seat = m.turn;
  if (isTasajo(room)) { tasajoAuto(room); return true; }
  for (const mv of playableMoves(room, seat)) {
    try { if (playTile(room, seat, mv.idx, mv.end, true)) return true; } catch (e) { console.error('forceTurn:', e); }
  }
  if (autoPass(room, seat)) return true;
  // Red de seguridad final (Renier, 2026-12-22: mesa parada con el
  // reloj a 0): si había jugadas pero ninguna entró, el turno avanza
  // igual. Una mesa que sigue vale más que una mesa congelada.
  console.error('forceTurn: ninguna jugada entró; avanza el turno', room.code, seat);
  m.turn = nextTurnSeat(room, seat);
  pushState(room);
  scheduleTurn(room);
  return true;
}

// Pase colgado (su reloj se perdió): avanzar el turno como haría el
// reloj del pase.
function forceAdvancePass(room) {
  const m = room.match;
  if (!m || room.phase !== 'playing' || m.passingSeat === null) return false;
  const seat = m.passingSeat;
  clearTimeout(m.passTimer);
  m.passingSeat = null; m.jokeSeat = null; m.passJokeLevel = null; m.enemyJoke = null; m.cagandoSeat = null;
  if (isQuincena(room)) {
    if (isBlockedActive(room)) return endHand(room, { quincenaTranque: true });
  } else if (isLongana(room)) {
    if (isBlockedActive(room)) return endHand(room, { longanaTranque: true });
  } else if (!isTasajo(room) && isBlockedActive(room)) return endHand(room, { blocked: true });
  m.turn = nextTurnSeat(room, seat);
  pushState(room);
  scheduleTurn(room);
  return true;
}

function watchSignature(room) {
  const m = room.match;
  if (!m) return room.phase;
  return [
    room.phase, m.handNumber, m.turn, m.passingSeat,
    m.chain ? m.chain.length : 0,
    (m.hands || []).map((h) => h.length).join(','),
    (m.sleeping || []).length,
    m.taken ? m.taken.filter((v) => v !== null).length : 0,
    m.salida ? Object.keys(m.salida.picks || {}).length + (m.salida.draws ? 'd' : '') + (m.salida.winner !== null && m.salida.winner !== undefined ? 'w' : '') : '',
    m.saleTu ? m.saleTu.chooserSeat : '',
    (m.exited || []).join(','),
  ].join('|');
}

// El vigilante: cada segundo mira las mesas. Si el estado no avanza
// en BOT_STUCK_MS y lo que espera es una máquina (o un asiento vacío,
// o una transición vencida), lo resuelve. El humano en Clásica puede
// pensar lo que quiera: a él no se le toca el turno.
function watchdogRoom(room, now) {
  const m = room.match;
  if (!m || room.phase === 'lobby' || room.phase === 'matchEnd') { if (m) { m.watchSig = null; m.watchSince = null; } return; }
  // Reloj vencido (Exprés/Quincena/Tasajo): se destraba en cuanto vence
  // de sobra, sin esperar a que el estado lleve BOT_STUCK_MS sin cambiar.
  // Antes, si la firma cambiaba (letreros, bromas) el vigilante podía
  // tardar y Renier veía el reloj a 0 con la mesa parada (2026-12-22),
  // p. ej. con la elección de lado pendiente en su turno.
  if (room.phase === 'playing' && m.passingSeat === null && m.timerEnds && now > m.timerEnds + 1000) {
    m.watchSig = null; m.watchSince = now;
    return forceTurn(room);
  }
  // Estados imposibles y plazos absolutos (Renier, 2026-12-24:
  // «Se volvió a bloquear» en plena jugada contra bots). La firma
  // puede cambiar por letreros y bromas y reiniciar la cuenta; estos
  // plazos no dependen de la firma. Al humano en Clásica no se le
  // juega el turno: solo se resuelve lo que no tiene jugada posible.
  if (m.watchPhase !== room.phase) { m.watchPhase = room.phase; m.watchPhaseSince = now; }
  const phaseFor = now - (m.watchPhaseSince || now);
  if (m.transitionFn && now > (m.transitionAt || 0) + BOT_STUCK_MS) {
    const fn = m.transitionFn;
    clearTransition(m);
    m.watchSig = null; m.watchSince = now;
    fn();
    return true;
  }
  if (room.phase === 'playing' && !isTasajo(room) && !isQuincena(room)) {
    const n = matchCount(room);
    if (!Number.isInteger(m.turn) || m.turn < 0 || m.turn >= n || !Array.isArray(m.hands[m.turn])) {
      m.turn = 0; m.passingSeat = null;
      pushState(room); scheduleTurn(room);
      return true;
    }
    // Salida obligada que ya no está en la mano del que sale (p. ej.
    // salió en un cambio de dobles): sin esto nadie puede jugar.
    if (m.forcedTile && (!m.chain || !m.chain.length)
        && !(m.hands[m.leader] || []).some((t) => G.tileId(t) === m.forcedTile)) {
      const lead = G.firstLeader(m.hands.map((h, s2) => (isAbandonedSeat(room, s2) ? [] : h)));
      if (lead) {
        m.leader = lead.seat; m.forcedTile = G.tileId(lead.tile); m.turn = lead.seat; m.passingSeat = null;
        pushState(room); scheduleTurn(room);
        return true;
      }
      m.forcedTile = null;
    } else if (m.forcedTile && m.chain && m.chain.length) {
      m.forcedTile = null; // la salida ya se jugó: no obliga a nadie
      pushState(room);
    }
    // Mano vacía o mesa trancada sin cerrar la data: se cierra.
    if (m.chain && m.chain.length && m.passingSeat === null) {
      const emptySeat = m.hands.findIndex((h, s2) => !isAbandonedSeat(room, s2) && Array.isArray(h) && h.length === 0);
      if (emptySeat >= 0) return endHand(room, { dominoSeat: emptySeat, capicua: false });
      if (isBlockedActive(room)) return endHand(room, { blocked: true });
    }
    // Turno sin ficha que case y sin pase en curso: pase directo,
    // sea humano o máquina (en Clásica también: no hay jugada).
    if (m.passingSeat === null && !playableMoves(room, m.turn).length) {
      return autoPass(room, m.turn);
    }
  }
  if (room.phase === 'playing' && m.idle && now > m.idle.deadline + 1000) {
    return voluntaryAbandon(room, m.idle.seat, 'inactividad');
  }
  if (room.phase === 'playing' && m.passingSeat !== null
      && m.passSince && now - m.passSince > Math.max(6000, BOT_STUCK_MS * 2)) {
    return forceAdvancePass(room); // pase colgado de sobra
  }
  if (room.phase === 'playing' && m.passingSeat === null && m.turnSince
      && m.turnSeatWatch === m.turn && now - m.turnSince > BOT_STUCK_MS * 2 + 1000) {
    const p = playerAtSeat(room, m.turn);
    if (!p || p.bot) return forceTurn(room); // máquina parada, firme la firma o no
  }
  if (room.phase === 'handEnd' && phaseFor > Math.max(12000, BOT_STUCK_MS * 3)) {
    if (m.transitionFn) {
      const fn = m.transitionFn; clearTransition(m); fn(); return true;
    }
    startPicking(room, m.pendingLeader !== null && m.pendingLeader !== undefined ? m.pendingLeader : m.leader);
    return true;
  }
  if (room.phase === 'saleTu' && m.saleTu && phaseFor > 20000) {
    resolveSaleTu(room, m.saleTu.chooserSeat);
    return true;
  }
  if (room.phase === 'picking' && phaseFor > 15000) {
    // Elección parada de sobra: a la máquina se le completa y al
    // humano sin reloj vivo también (su reloj normal es 20 s + 4 s
    // por ficha; esto solo salta si ese reloj se perdió).
    let actedPick = false;
    const target = handTarget(room);
    for (let seat = 0; seat < matchCount(room); seat++) {
      if (!m.hands[seat] || m.hands[seat].length >= target) continue;
      const p = playerAtSeat(room, seat);
      if (!p || p.bot) { botPick(room, seat); actedPick = true; }
      else if ((!m.pickTimers || !m.pickTimers[seat])
        && (!m.pickAutoAtBySeat || !m.pickAutoAtBySeat[seat] || now > m.pickAutoAtBySeat[seat] + BOT_STUCK_MS)) {
        autoPick(room, seat); actedPick = true;
      }
    }
    if (actedPick) { m.watchSig = null; m.watchSince = now; return true; }
  }
  const sig = watchSignature(room);
  if (sig !== m.watchSig) { m.watchSig = sig; m.watchSince = now; return; }
  const stuckFor = now - (m.watchSince || now);
  if (stuckFor < BOT_STUCK_MS) return;
  let acted = false;
  if (room.phase === 'playing') {
    if (m.passingSeat !== null) acted = forceAdvancePass(room);
    else {
      const p = playerAtSeat(room, m.turn);
      if (!p || p.bot) acted = forceTurn(room);
      else if (m.timerEnds && now > m.timerEnds + BOT_STUCK_MS) acted = forceTurn(room); // reloj Exprés/Quincena/Tasajo perdido
    }
  } else if (room.phase === 'picking') {
    const target = handTarget(room);
    for (let seat = 0; seat < matchCount(room); seat++) {
      if (!m.hands[seat] || m.hands[seat].length >= target) continue;
      const p = playerAtSeat(room, seat);
      if (!p || p.bot) { botPick(room, seat); acted = true; }
      else if (m.pickAutoAtBySeat && m.pickAutoAtBySeat[seat] && now > m.pickAutoAtBySeat[seat] + BOT_STUCK_MS) { autoPick(room, seat); acted = true; }
    }
  } else if (room.phase === 'salida' && m.salida && !m.salida.draws) {
    for (const seat of m.salida.contenders) {
      if (m.salida.picks[seat] !== undefined) continue;
      const p = playerAtSeat(room, seat);
      if (!p || p.bot) {
        const taken = new Set(Object.values(m.salida.picks));
        const free = m.sleeping.map((_, i) => i).filter((i) => !taken.has(i));
        if (free.length) { tasajoSalidaPick(room, seat, free[Math.floor(Math.random() * free.length)]); acted = true; }
      }
    }
    if (!acted && m.salida.endsAt && now > m.salida.endsAt + BOT_STUCK_MS) {
      for (const seat of m.salida.contenders) {
        if (m.salida.picks[seat] === undefined) {
          const taken = new Set(Object.values(m.salida.picks));
          const free = m.sleeping.map((_, i) => i).filter((i) => !taken.has(i));
          if (free.length) m.salida.picks[seat] = free[Math.floor(Math.random() * free.length)];
        }
      }
      tasajoSalidaReveal(room);
      acted = true;
    }
  } else if (room.phase === 'saleTu' && m.saleTu) {
    const chooser = playerAtSeat(room, m.saleTu.chooserSeat);
    if (!chooser || chooser.bot) { resolveSaleTu(room, m.saleTu.chooserSeat); acted = true; }
    else if (stuckFor > 15000 + BOT_STUCK_MS) { resolveSaleTu(room, m.saleTu.chooserSeat); acted = true; }
  } else if (room.phase === 'handEnd' && !m.transitionFn && stuckFor > 6000 + BOT_STUCK_MS) {
    startPicking(room, m.pendingLeader !== null && m.pendingLeader !== undefined ? m.pendingLeader : m.leader);
    acted = true;
  }
  // Reintentar solo tras otro rato colgado: nada de bucles.
  m.watchSig = null; m.watchSince = now;
  return acted;
}
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    try { watchdogRoom(room, now); } catch (e) { console.error('vigilante:', e); }
  }
}, fastMs(1000, 150)).unref();

// Bromas de Renier: a los 20 s pensando sale una frase que rota
// en el partido para no repetirse: el ajedrez, Martí, el mañana,
// los 15 de Yaquelin, Espabila, el diálogo de Kimbá (un contrario
// pregunta «¿Quién va?» y el compañero responde «Kimbá es una
// vieja loca»; sin parejas responde otro jugador de la mesa) y
// las dos nuevas del 2026-12-25 (el rancho y el chivo loco).
// Les sale a los demás jugadores y a quien piensa no (corrección
// de Renier, 2026-12-25): que vea la mesa sin distracción.
function scheduleThinkJoke(room, thinkingSeat) {
  const m = room.match;
  if (!m) return;
  m.thinkTimer = setTimeout(() => {
    if (!rooms.has(room.code) || room.phase !== 'playing' || m.turn !== thinkingSeat || m.passingSeat !== null) return;
    m.thinkCount = (m.thinkCount || 0) + 1;
    m.thinkLevel = drawPhrase('pensar', ['ajedrez', 'marti', 'manana', 'yaquelin', 'espabila', 'kimba', 'rancho', 'chivoloco']);
    m.thinkJokeSeat = thinkingSeat;
    m.thinkAskSeat = null; m.thinkAnswerSeat = null; m.thinkPhase = 0;
    if (m.thinkLevel === 'kimba') {
      const n = matchCount(room);
      m.thinkAskSeat = (thinkingSeat + 1) % n;
      m.thinkAnswerSeat = room.settings.mode === 'parejas'
        ? (thinkingSeat + 2) % n
        : (n > 2 ? (thinkingSeat + 2) % n : (thinkingSeat + 1) % n);
      m.thinkPhase = 1;
      const seq = m.thinkCount;
      clearTimeout(m.thinkPhaseTimer);
      m.thinkPhaseTimer = setTimeout(() => {
        if (!rooms.has(room.code) || room.phase !== 'playing' || m.turn !== thinkingSeat || m.thinkCount !== seq || m.thinkLevel !== 'kimba') return;
        m.thinkPhase = 2;
        pushState(room);
      }, THINK_PHASE_MS);
    }
    pushState(room);
  }, THINK_MS);
}

function scheduleTurn(room, keepDeadline = false) {
  const m = room.match;
  if (!m || room.phase !== 'playing') return;
  // En plena pausa del pase no se toca nada: borrar su reloj dejaba
  // el pase colgado para siempre (p. ej. un cambio de dobles ajeno).
  if (m.passingSeat !== null) return;
  clearIdle(room);
  if (isAbandonedSeat(room, m.turn) || (isTasajo(room) && m.exited.includes(m.turn))) m.turn = nextTurnSeat(room, m.turn);
  clearTimeout(m.timer); clearTimeout(m.botTimer); clearTimeout(m.passTimer); clearTimeout(m.thinkTimer); clearTimeout(m.thinkPhaseTimer);
  m.thinkJokeSeat = null;
  m.turnSince = Date.now(); m.turnSeatWatch = m.turn;
  const p = playerAtSeat(room, m.turn);
  if (!p) { pushState(room); return; } // asiento vacío: el vigilante juega por él
  if (isTasajo(room)) {
    if (tasajoDeadlocked(room)) {
      let loser = m.turn; let most = -1;
      for (let s = 0; s < matchCount(room); s++) {
        if (!m.exited.includes(s) && m.hands[s].length > most) { most = m.hands[s].length; loser = s; }
      }
      // Los demás activos ganan: salen antes que el más cargado.
      for (let s = 0; s < matchCount(room); s++) {
        if (s !== loser && !m.exited.includes(s)) m.exited.push(s);
      }
      endTasajo(room, loser);
      return;
    }
    // Carga Tasajo es Exprés sí o sí (Renier): 20 segundos por turno;
    // al cumplirse, el sistema roba hasta llevar y juega por ti.
    // Robar fichas dentro del mismo turno NO reinicia el reloj:
    // son 20 s para todo el turno, robos incluidos.
    let remaining = 20000;
    if (keepDeadline && m.timerSeat === m.turn && m.timerEnds && m.timerEnds > Date.now()) {
      remaining = m.timerEnds - Date.now();
    } else {
      m.timerEnds = Date.now() + 20000;
      m.timerSeat = m.turn;
    }
    m.timer = setTimeout(() => { tasajoAuto(room); }, remaining);
    if (p.bot) m.botTimer = setTimeout(() => { try { tasajoBotStep(room); } catch (e) { console.error('tasajoBotStep:', e); forceTurn(room); } }, 800 + Math.random() * 600);
    pushState(room);
    return;
  }
  // Sin ficha que case no se espera a nadie: pase directo con su toc toc.
  if (!playableMoves(room, m.turn).length) { autoPass(room, m.turn); return; }
  maybeAnnouncePegue(room);
  // La Quincena es 1 minuto por turno sí o sí (Renier, 2026-12-22):
  // ritmo fijo de la modalidad, ignorando el selector de Ritmo;
  // al vencer, el sistema juega (o se pasa) por el jugador.
  if (isQuincena(room)) {
    m.timerEnds = Date.now() + 60000;
    m.timerSeat = m.turn;
    const qSeat = m.turn; m.timer = setTimeout(() => { if (room.phase === 'playing' && m.turn === qSeat && m.passingSeat === null) autoMove(room); }, 60000);
  } else if (room.settings.pace === 'expres') {
    m.timerEnds = Date.now() + 30000;
    const eSeat = m.turn; m.timer = setTimeout(() => { if (room.phase === 'playing' && m.turn === eSeat && m.passingSeat === null) autoMove(room); }, 30000);
  } else m.timerEnds = null;
  // La broma de pensar se programa igual para humano y máquina: si
  // la máquina se demora, la ven los humanos de la mesa.
  scheduleThinkJoke(room, m.turn);
  if (p.bot) m.botTimer = setTimeout(() => { try { botTurn(room); } catch (e) { console.error('botTurn:', e); forceTurn(room); } }, fastMs(900 + Math.random() * 700, 30));
  else scheduleIdle(room);
  pushState(room);
}

// Broma de Renier (2026-12-22): al que le queda una sola ficha y la
// tiene puesta, antes de jugar anuncia que se pega, en rotación sin
// repetirse seguida. No en Carga Tasajo (ahí se roba hasta llevar).
function maybeAnnouncePegue(room) {
  const m = room.match;
  if (!m || isTasajo(room) || room.phase !== 'playing') return false;
  const seat = m.turn;
  if (!m.hands[seat] || m.hands[seat].length !== 1 || !m.chain || !m.chain.length) return false;
  if (!playableMoves(room, seat).length) return false;
  const key = m.handNumber + '|' + seat + '|' + m.chain.length;
  if (m.pegueKey === key) return false;
  m.pegueKey = key;
  m.pegueCount = (m.pegueCount || 0) + 1;
  const levels = ['mepegue', 'clases', 'noganaagua', 'maternidad'];
  m.pegueLevel = drawPhrase('pegue', levels);
  m.pegueSeat = seat; m.peguePhase = 1;
  clearTimeout(m.pegueTimer);
  const seq = m.pegueCount;
  m.pegueTimer = setTimeout(() => {
    if (m.pegueCount !== seq) return;
    m.pegueSeat = null; m.pegueLevel = null; m.peguePhase = 0;
    if (rooms.has(room.code)) pushState(room);
  }, fastMs(SIGN_MS, 320));
  return true;
}

// Broma de Renier (2026-12-22): cuando a un jugador le queda una sola
// ficha, el que está arriba de él (el siguiente en turno) le dice
// «Dame esa, que me pego» y variantes, en rotación sin repetirse
// seguida. Una vez por jugador y data. No en Carga Tasajo.
function maybeAnnounceUna(room, seat) {
  const m = room.match;
  if (!m || isTasajo(room) || room.phase !== 'playing') return false;
  if (!m.hands[seat] || m.hands[seat].length !== 1) return false;
  if (!m.unaUsed) m.unaUsed = [false, false, false, false];
  if (m.unaUsed[seat]) return false;
  m.unaUsed[seat] = true;
  m.unaCount = (m.unaCount || 0) + 1;
  const levels = ['dameesa', 'venconesta', 'dameesta', 'espaldaenjabonao'];
  m.unaLevel = drawPhrase('una', levels);
  m.unaSeat = seat;
  m.unaSpeaker = nextTurnSeat(room, seat);
  m.unaPhase = 1;
  clearTimeout(m.unaTimer); clearTimeout(m.unaPhaseTimer);
  const seq = m.unaCount;
  m.unaTimer = setTimeout(() => {
    if (m.unaCount !== seq) return;
    m.unaSeat = null; m.unaSpeaker = null; m.unaLevel = null; m.unaPhase = 0;
    if (rooms.has(room.code)) pushState(room);
  }, fastMs(SIGN_MS, 320));
  return true;
}

// Pase automático: suena el toc toc, se ve «Pasa» junto a su nombre durante
// una pausa breve y el turno pasa solo al siguiente jugador.
function autoPass(room, seat) {
  const m = room.match;
  if (!m || room.phase !== 'playing' || m.turn !== seat || m.passingSeat !== null) return false;
  if (playableMoves(room, seat).length > 0) return false;
  clearIdle(room);
  m.passingSeat = seat;
  m.passSince = Date.now();
  m.prevSungNumber = null; // quien se pasa no cantó número: el siguiente puede cantarlo
  if (m.lastPassAction) m.lastPassAction[seat] = true; // para cazar al agachao
  m.passCounts[seat]++; m.handPasses++;
  // Broma de Renier: tercer pase seguido del mismo jugador → letrero
  // «¿Qué cogiste, números o letras?» y pausa un poco más larga para leerlo.
  m.passStreak[seat] = (m.passStreak[seat] || 0) + 1;
  if (m.playStreak) m.playStreak[seat] = 0; // pasarse corta la racha del taladro
  const joke = m.passStreak[seat] >= 3;
  if (joke) { m.jokeSeat = seat; m.passStreak[seat] = 0; }
  // Cada pase lleva su broma en rotación (24 frases de Renier: las
  // 13 de antes y 11 nuevas del 2026-12-25), sin repetirse seguidas
  // dentro del partido. Solo la ve quien se pasa.
  m.passJokeCount = (m.passJokeCount || 0) + 1;
  m.passJokeLevel = drawPhraseIndex('pase', 24);
  // Broma del enemigo en parejas: el compañero cambió una cabeza que el
  // afectado tenía en la mano (le mató la ficha) y ahora se pasa.
  let enemyJoke = false;
  if (room.settings.mode === 'parejas' && m.lastPlayBySeat && !m.enemyJokeUsed[seat]) {
    const partner = (seat + 2) % 4;
    const lp = m.lastPlayBySeat[partner];
    if (lp && lp.endsBefore && lp.endsAfter) {
      // Solo cuenta si la jugada del compañero, por sí sola, dejó al
      // afectado sin jugada: antes de esa jugada tenía qué poner y
      // después ya no. Así no se culpa al compañero de lo que cerró
      // un contrario después.
      const hadMove = G.legalMoves(m.hands[seat], lp.endsBefore).length > 0;
      const leftWithNone = G.legalMoves(m.hands[seat], lp.endsAfter).length === 0;
      if (hadMove && leftWithNone) { enemyJoke = true; m.enemyJokeCount = (m.enemyJokeCount || 0) + 1; m.enemyJoke = { affected: seat, partner, level: drawPhraseIndex('enemigo', 3), seq: m.enemyJokeCount }; m.enemyJokeUsed[seat] = true; }
    }
  }
  // Broma de Renier (2026-12-22): si el contrario se pasa a tu
  // salida (justo tras la ficha de salida), quien salió le dice
  // «¡Te cogí cagando!». No en Carga Tasajo.
  m.cagandoSeat = null;
  if (!isTasajo(room) && m.chain && m.chain.length === 1 && m.leader !== null && m.leader !== undefined && m.leader !== seat
      && (room.settings.mode !== 'parejas' || (m.leader % 2) !== (seat % 2))) {
    m.cagandoCount = (m.cagandoCount || 0) + 1;
    m.cagandoSeat = m.leader;
  }
  // La Longana: al pasarte, tu brazo queda abierto pa' que los
  // demás descarguen en él hasta que tú juegues en él.
  let brazoAbierto = null;
  if (isLongana(room) && m.lBoard) {
    const arm = m.lBoard.arms.find((a) => a.owner === seat);
    if (arm && !arm.abierto) { arm.abierto = true; brazoAbierto = seat; }
    else if (arm) brazoAbierto = seat;
  }
  replayEvent(room, { t: 'pass', seat });
  m.lastEvent = { type: 'pass', seat, auto: true, joke, passJokeLevel: m.passJokeLevel, passJokeSeq: m.passJokeCount, cagandoSeat: m.cagandoSeat, cagandoSeq: m.cagandoCount || 0, brazoAbierto };
  broadcast(room, { type: 'sound', sound: 'toctoc' });
  pushState(room);
  m.passTimer = setTimeout(() => {
    m.passingSeat = null; m.jokeSeat = null; m.passJokeLevel = null; m.enemyJoke = null; m.cagandoSeat = null;
    if (!rooms.has(room.code) || room.phase !== 'playing') return;
    if (isQuincena(room)) {
      if (isBlockedActive(room)) return endHand(room, { quincenaTranque: true });
    } else if (isLongana(room)) {
      if (isBlockedActive(room)) return endHand(room, { longanaTranque: true });
    } else if (isBlockedActive(room)) return endHand(room, { blocked: true });
    m.turn = nextTurnSeat(room, seat);
    pushState(room);
    scheduleTurn(room);
  }, fastMs((joke || enemyJoke) ? SIGN_MS : NUMBER_SIGN_MS, 60)); // intervalo del toc toc: se oye el golpe y se lee la broma del pase
  return true;
}

function tasajoAuto(room) {
  const m = room.match;
  if (!m || room.phase !== 'playing') return;
  let guard = 0;
  while (!tasajoCanPlay(room, m.turn) && guard++ < 80) {
    if (m.sleeping.length) { if (!tasajoDraw(room, m.turn)) break; }
    else if (!tasajoSteal(room, m.turn, -1)) break;
    if (room.phase !== 'playing') return;
  }
  const mv = G.botChooseMove(m.hands[m.turn], m.ends);
  if (mv && playTile(room, m.turn, mv.idx, mv.end, true)) return;
  for (const alt of G.legalMoves(m.hands[m.turn], m.ends)) {
    if (playTile(room, m.turn, alt.idx, alt.end, true)) return;
  }
}

function autoMove(room) {
  const m = room.match;
  if (!m || room.phase !== 'playing') return false;
  const move = chooseAutoMove(room, m.turn);
  if (move && playTile(room, m.turn, move.idx, move.end, true)) return true;
  // La elegida no entró (o no había): primera válida que entre o pase.
  return forceTurn(room);
}

function botTurn(room) {
  const m = room.match;
  if (!m || room.phase !== 'playing') return;
  const p = playerAtSeat(room, m.turn);
  if (!p || !p.bot) return;
  const seat = m.turn;
  if (!autoMove(room) && room.phase === 'playing' && m.turn === seat && m.passingSeat === null) forceTurn(room);
}

// Corrección de Renier (2026-12-23): las frases de cada número
// salen al jugar ese número en cualquier ficha (la cabeza nueva),
// elegidas al azar de su lista sin repetirse seguida («cuando se
// juega los numeros decir sus frases aleatorias», 2026-12-23).
// Al doble no le sale frase de número: solo la de acostarse,
// salvo en la salida, donde anuncia su número y no se acuesta
// (triggerPlayJokes). Las
// listas son las mismas de siempre, solo cambia el disparador.
// El letrero es cortico (NUMBER_SIGN_MS) y espera en cola tras las demás
// bromas de la jugada (delayMs) para no taparlas; si llega otra
// jugada antes de que le toque, manda la nueva.
// Privado (Renier, 2026-12-25): solo lo ve el jugador al que le toca
// jugar a continuación (numForSeat, el siguiente asiento activo tras
// quien jugó); a los demás el servidor ni les manda el nivel.
const NUMBER_LEVELS = [
  ['blanquizal', 'blanquita', 'pesa', 'carcel', 'nieve', 'hueso', 'coco', 'fantasma', 'pela', 'cajadeleche', 'blanquitasricas', 'whiteparaguay', 'bajita'],
  ['lunar', 'buey', 'una', 'pulla', 'chicharo', 'palito', 'fosforo', 'clavito', 'puntilla', 'caballo', 'puntapregunta', 'unarrascas', 'puntoandabuscando', 'unicoremedio'],
  ['dulce', 'copelia', 'dulcinea', 'duque', 'patico', 'cisne', 'parejita', 'dueto', 'duquesne', 'pato', 'dulcecoco', 'maridoelda', 'dondesino', 'perramanolo', 'jimaguas', 'duquesaexpresa', 'duquebuckingham', 'duduloco'],
  ['tribilin', 'tripita', 'trio', 'triquiti', 'teresa', 'cuello', 'tristeza', 'tridente', 'trespatines', 'triangulo', 'trilogia', 'teresamimujer', 'horalola', 'tristejosejose', 'trenzapelo', 'teresadulcera', 'trenmejor', 'trinosinsonte', 'tristecamino', 'trestristestigres', 'teresitaniurka', 'tripacorazon'],
  ['tula', 'cuatrero', 'bomberos', 'gato', 'murieron', 'escuelas', 'mesa', 'silla', 'cuarteto', 'cuatroesquinas', 'tulacandela', 'cuartelmoncada', 'cuacara', 'cuarticoigualito', 'corralpuerco', 'murieronpanduro', 'cuatraca', 'cuatropatasmesa'],
  ['comer', 'curvas', 'quintin', 'monja', 'murieron5', 'quincena', 'manita', 'quinteto', 'cincoesquinas', 'cincomentarios', 'sincolapatos', 'sinculorabuses', 'quinque', 'cincolatinos', 'sincolapez', 'mojatelospies', 'kikitomas'],
  ['loco', 'sixto', 'ceiba', 'aceite', 'murieron6', 'mediadocena', 'sexteto', 'seisdeenero', 'septetopinero', 'sextolanina', 'sextetosantiaguero', 'ceibamocha', 'hombresierra', 'sehizopanoir', 'seisseismatematicas', 'aceiteagua', 'sevillaespana', 'serviliochofer'],
  ['septiembre', 'sucio', 'nadie', 'murieron7', 'septeto', 'sietecolores', 'semana', 'suerte', 'septimoarte', 'apestoso', 'harryelsucio', 'quenoseda'],
  ['ochoa', 'octavio', 'oshun', 'octeto', 'ochocalles', 'infinito', 'gafas', 'octaviotabo', 'horchatafria'],
  ['pesa9', 'puerca', 'gorda', 'novena', 'none', 'nuevecito', 'nuevitas', 'noventa', 'nuevevidas', 'nuevemeses', 'nueveesquinas', 'cajadelager', 'nuevoenbarrio', 'noviembre', 'lanegra', 'eltanque', 'gordamanteca', 'cajacerezas', 'novenasinfonia', 'novenoinning', 'nananina', 'novatropin']
];
function triggerNumberJoke(room, seat, number, delayMs) {
  const m = room.match;
  if (number === null || number === undefined || number < 0 || number > 9) return false;
  if (!m.numCounts) m.numCounts = Array(10).fill(0);
  if (!m.numLastIdx) m.numLastIdx = Array(10).fill(-1);
  m.numCounts[number] = (m.numCounts[number] || 0) + 1;
  const levels = NUMBER_LEVELS[number];
  // Baraja por número: no se repite ninguna frase de ese número
  // hasta que salgan todas (y nunca la ya cantada por el anterior,
  // que ya se excluye en triggerPlayJokes con prevSungNumber).
  m.numLevel = drawPhrase('numero' + number, levels);
  m.numCount = (m.numCount || 0) + 1;
  m.numSeat = seat; m.numForSeat = nextTurnSeat(room, seat); m.numNumber = number; m.numPhase = delayMs ? 0 : 1;
  clearTimeout(m.numTimer); clearTimeout(m.numPhaseTimer);
  const seq = m.numCount;
  if (delayMs) {
    m.numPhaseTimer = setTimeout(() => {
      if (m.numCount !== seq || m.numSeat === null) return;
      m.numPhase = 1;
      if (rooms.has(room.code)) pushState(room);
    }, fastMs(delayMs, 640));
  }
  m.numTimer = setTimeout(() => {
    if (m.numCount !== seq) return;
    m.numSeat = null; m.numForSeat = null; m.numLevel = null; m.numNumber = null; m.numPhase = 0;
    if (rooms.has(room.code)) pushState(room);
  }, fastMs((delayMs || 0) + NUMBER_SIGN_MS, 720));
  return true;
}

// Bromas de Renier (2026-12-22): Salida Casino, el que se va a doblar,
// el agachao, matar su salida/ficha dura y el pajarito apretado. Se
// ordenan para leerse sin taparse: primero la Salida Casino (1,6 s),
// después la frase de doblarse (1,4 s, solo al doble que no sale),
// el agachao
// (SIGN_MS), la de matar la salida, la del pajarito y
// al final la frase del número jugado (NUMBER_SIGN_MS, corrección del
// 2026-12-23: en cualquier ficha que no sea doble, por la cabeza
// nueva, y también al salir con un doble, anunciando su número sin
// frase de acostarse; en Carga Tasajo no sale, como antes los
// nombres). Cada una
// rota en el partido sin repetirse seguida.
//
// Criterio de «mata su salida o su ficha dura» (decisión a su
// veredicto, anotada en la hoja de prueba): en los modos de dos
// cabezas (parejas, 1 contra 1 y sólo pa' sólo; no en Carga Tasajo
// ni La Quincena), se cuenta cuántas veces en la data ha respondido
// cada jugador a cada número de cabeza. Si responde por tercera vez
// o más al mismo número, con esa jugada se le acaba ese número en la
// mano (era su última ficha con él) y la cabeza queda muerta (ninguna
// de las dos cabezas sigue siendo ese número), sale la frase. Es su
// salida si el número es uno de los de su ficha de salida y su ficha
// dura si al salir tenía 3+ fichas con ese número; la frase sale
// igual cuando se le acaba el número tras las repeticiones, aunque
// no fuera su salida ni su dura.
function triggerPlayJokes(room, seat, tile, opts) {
  const m = room.match;
  const opening = !!(opts && opts.opening);
  const casino = opening && tile[0] <= 2 && tile[1] <= 2;
  // Salida con doble (Renier, 2026-12-23): anuncia el número, sin
  // frase de acostarse. El doble en jugada normal sí se acuesta.
  const dobla = !isTasajo(room) && !opening && G.isDouble(tile);
  let agachao = false;
  if (room.settings.mode === 'parejas' && !opening && opts && (opts.end === 'L' || opts.end === 'R')
      && m.lastPassAction && m.lastPassAction[(seat + 2) % 4] && m.endOwners) {
    const otherEnd = opts.end === 'L' ? 'R' : 'L';
    const otherOwner = m.endOwners[otherEnd === 'L' ? 0 : 1];
    // No mata la cabeza del contrario pudiendo hacerlo, y su
    // compañero se está pasando: tremendo agachao.
    agachao = otherOwner !== null && otherOwner !== undefined && (otherOwner % 2) !== (seat % 2)
      && (opts.movesBefore || []).some((mv) => mv.end === otherEnd);
  }
  let mata = false;
  if (!opening && opts && opts.headNum !== null && opts.headNum !== undefined && !isTasajo(room) && !isQuincena(room)) {
    if (!m.mataResp || !m.mataResp[seat]) m.mataResp = Array.from({ length: matchCount(room) }, () => Array(10).fill(0));
    m.mataResp[seat][opts.headNum] = (m.mataResp[seat][opts.headNum] || 0) + 1;
    const remaining = (m.hands[seat] || []).filter((t) => t[0] === opts.headNum || t[1] === opts.headNum).length;
    const headDead = !(opts.endsAfter || []).includes(opts.headNum);
    mata = m.mataResp[seat][opts.headNum] >= 3 && remaining === 0 && headDead;
  }
  // Broma de Renier (2026-12-22): lo aprietan y se ve obligado a
  // jugar una bajita (blanco-pulla [0|1] o doble blanco [0|0])
  // porque era su única ficha jugable en ese turno. Si tenía otra
  // jugable y eligió la bajita, no sale; tampoco en la salida de la
  // data. Vale en parejas, 1 contra 1 y sólo pa' sólo; no en Carga
  // Tasajo ni en La Quincena, como las demás bromas clásicas.
  // «Única jugable» se cuenta por ficha: si la bajita casa por las
  // dos cabezas sigue siendo una sola ficha y cuenta como obligado.
  const bajita = (tile[0] === 0 && tile[1] === 1) || (tile[0] === 1 && tile[1] === 0)
    || (tile[0] === 0 && tile[1] === 0);
  const playableTiles = new Set(((opts && opts.movesBefore) || []).map((mv) => mv.idx));
  const pajarito = !opening && !isTasajo(room) && !isQuincena(room) && bajita && playableTiles.size === 1;
  // Broma de Renier (2026-12-22): jugar el 7/1 por un siete (la
  // ficha [7|1] casando por la cabeza 7) es «La pulla por el siete».
  const pullaSiete = !opening && !isTasajo(room) && !isQuincena(room)
    && ((tile[0] === 7 && tile[1] === 1) || (tile[0] === 1 && tile[1] === 7))
    && opts && opts.headNum === 7;
  let delay = 0;
  if (casino) {
    m.casinoCount = (m.casinoCount || 0) + 1;
    m.casinoSeat = seat; m.casinoPhase = 1;
    clearTimeout(m.casinoTimer);
    const seq = m.casinoCount;
    m.casinoTimer = setTimeout(() => {
      if (m.casinoCount !== seq) return;
      m.casinoSeat = null; m.casinoPhase = 0;
      if (rooms.has(room.code)) pushState(room);
    }, fastMs(1600, 120));
    delay += 1600;
  }
  if (dobla) {
    m.doblaCount = (m.doblaCount || 0) + 1;
    const doblaLevels = ['lager', 'dormir', 'te', 'tabaco', 'pueblo', 'jorobo', 'quedo'];
    m.doblaLevel = drawPhrase('dobla', doblaLevels);
    // Privada como la del número (Renier, 2026-12-25): solo la ve el
    // jugador al que le toca jugar a continuación.
    m.doblaSeat = seat; m.doblaForSeat = nextTurnSeat(room, seat); m.doblaPhase = casino ? 0 : 1;
    clearTimeout(m.doblaTimer); clearTimeout(m.doblaPhaseTimer);
    const seq = m.doblaCount;
    if (casino) {
      m.doblaPhaseTimer = setTimeout(() => {
        if (m.doblaCount !== seq || m.doblaSeat === null) return;
        m.doblaPhase = 1;
        if (rooms.has(room.code)) pushState(room);
      }, fastMs(1600, 120));
    }
    m.doblaTimer = setTimeout(() => {
      if (m.doblaCount !== seq) return;
      m.doblaSeat = null; m.doblaForSeat = null; m.doblaLevel = null; m.doblaPhase = 0;
      if (rooms.has(room.code)) pushState(room);
    }, fastMs(delay + 1400, 200));
    delay += 1400; // solo la frase de acostarse: al doble ya no le sigue el nombre del número
  }
  if (agachao) {
    m.agachaoCount = (m.agachaoCount || 0) + 1;
    const agachaoLevels = ['tremendo', 'cucarachas', 'feo', 'debajomesa', 'nogana'];
    m.agachaoLevel = drawPhrase('agachao', agachaoLevels);
    m.agachaoSeat = seat; m.agachaoPhase = delay ? 0 : 1;
    clearTimeout(m.agachaoTimer); clearTimeout(m.agachaoPhaseTimer);
    const seq = m.agachaoCount;
    if (delay) {
      m.agachaoPhaseTimer = setTimeout(() => {
        if (m.agachaoCount !== seq || m.agachaoSeat === null) return;
        m.agachaoPhase = 1;
        if (rooms.has(room.code)) pushState(room);
      }, fastMs(delay, 240));
    }
    m.agachaoTimer = setTimeout(() => {
      if (m.agachaoCount !== seq) return;
      m.agachaoSeat = null; m.agachaoLevel = null; m.agachaoPhase = 0;
      if (rooms.has(room.code)) pushState(room);
    }, fastMs(delay + SIGN_MS, 320));
    broadcast(room, { type: 'sound', sound: 'trompetilla' });
  }
  if (mata) {
    m.mataCount = (m.mataCount || 0) + 1;
    const mataLevels = ['pajaro', 'piedra', 'montolio', 'mojon'];
    m.mataLevel = drawPhrase('mata', mataLevels);
    const mataDelay = delay + (agachao ? SIGN_MS : 0);
    m.mataSeat = seat; m.mataPhase = mataDelay ? 0 : 1;
    clearTimeout(m.mataTimer); clearTimeout(m.mataPhaseTimer);
    const seq = m.mataCount;
    if (mataDelay) {
      m.mataPhaseTimer = setTimeout(() => {
        if (m.mataCount !== seq || m.mataSeat === null) return;
        m.mataPhase = 1;
        if (rooms.has(room.code)) pushState(room);
      }, fastMs(mataDelay, 280));
    }
    m.mataTimer = setTimeout(() => {
      if (m.mataCount !== seq) return;
      m.mataSeat = null; m.mataLevel = null; m.mataPhase = 0;
      if (rooms.has(room.code)) pushState(room);
    }, fastMs(mataDelay + SIGN_MS, 360));
  }
  if (pajarito) {
    m.pajaritoCount = (m.pajaritoCount || 0) + 1;
    const pajaritoLevels = ['pajarito', 'laguna'];
    m.pajaritoLevel = drawPhrase('pajarito', pajaritoLevels);
    const pajaritoDelay = delay + (agachao ? SIGN_MS : 0) + (mata ? SIGN_MS : 0);
    m.pajaritoSeat = seat; m.pajaritoPhase = pajaritoDelay ? 0 : 1;
    clearTimeout(m.pajaritoTimer); clearTimeout(m.pajaritoPhaseTimer);
    const seq = m.pajaritoCount;
    if (pajaritoDelay) {
      m.pajaritoPhaseTimer = setTimeout(() => {
        if (m.pajaritoCount !== seq || m.pajaritoSeat === null) return;
        m.pajaritoPhase = 1;
        if (rooms.has(room.code)) pushState(room);
      }, fastMs(pajaritoDelay, 400));
    }
    m.pajaritoTimer = setTimeout(() => {
      if (m.pajaritoCount !== seq) return;
      m.pajaritoSeat = null; m.pajaritoLevel = null; m.pajaritoPhase = 0;
      if (rooms.has(room.code)) pushState(room);
    }, fastMs(pajaritoDelay + SIGN_MS, 480));
  }
  if (pullaSiete) {
    m.pullaSieteCount = (m.pullaSieteCount || 0) + 1;
    const pullaSieteDelay = delay + (agachao ? SIGN_MS : 0) + (mata ? SIGN_MS : 0) + (pajarito ? SIGN_MS : 0);
    m.pullaSieteSeat = seat; m.pullaSietePhase = pullaSieteDelay ? 0 : 1;
    clearTimeout(m.pullaSieteTimer); clearTimeout(m.pullaSietePhaseTimer);
    const seq = m.pullaSieteCount;
    if (pullaSieteDelay) {
      m.pullaSietePhaseTimer = setTimeout(() => {
        if (m.pullaSieteCount !== seq || m.pullaSieteSeat === null) return;
        m.pullaSietePhase = 1;
        if (rooms.has(room.code)) pushState(room);
      }, fastMs(pullaSieteDelay, 520));
    }
    m.pullaSieteTimer = setTimeout(() => {
      if (m.pullaSieteCount !== seq) return;
      m.pullaSieteSeat = null; m.pullaSietePhase = 0;
      if (rooms.has(room.code)) pushState(room);
    }, fastMs(pullaSieteDelay + SIGN_MS, 600));
  }
  // Frase del número jugado (2026-12-23): cualquier ficha que no
  // sea doble anuncia su cabeza nueva, y la salida con doble
  // anuncia su número; solo si ese número entra
  // nuevo a la mesa: si ya lo cantó el jugador anterior o ya estaba
  // de cabeza en la mesa, no se repite («no hay que repetir por Ej:
  // el dulce porque ya lo canto el jugador anterior», y «esto va
  // para todas las jugadas»). Espera tras las demás bromas
  // de la jugada para no taparlas (Casino, agachao, mata, pajarito,
  // pulla por el siete, y también una/taladro/bota/pegue si están
  // en pantalla o van a salir con esta jugada).
  const numero = !isTasajo(room) && (!G.isDouble(tile) || opening) && opts && opts.newHead !== null && opts.newHead !== undefined
    && opts.newHead !== m.prevSungNumber && !opts.headAlreadyOnTable;
  if (numero) {
    const unaViene = !isTasajo(room) && m.hands[seat] && m.hands[seat].length === 1 && !(m.unaUsed && m.unaUsed[seat]);
    const numDelay = (casino ? 1600 : 0) + (agachao ? SIGN_MS : 0) + (mata ? SIGN_MS : 0)
      + (pajarito ? SIGN_MS : 0) + (pullaSiete ? SIGN_MS : 0) + (unaViene ? SIGN_MS : 0)
      + (m.drillSeat !== null && m.drillSeat !== undefined ? SIGN_MS : 0)
      + (m.botaSeat !== null && m.botaSeat !== undefined ? SIGN_MS : 0)
      + (m.pegueSeat !== null && m.pegueSeat !== undefined ? SIGN_MS : 0);
    triggerNumberJoke(room, seat, opts.newHead, numDelay);
  }
  // Lo cantado en esta jugada manda para la siguiente (también el
  // número anunciado al salir con doble): si esta no cantó número
  // (doble que no sale, repetido o ya en mesa), la próxima puede
  // cantar ese número otra vez.
  m.prevSungNumber = numero ? opts.newHead : null;
  return { casino, dobla, agachao, mata, pajarito, pullaSiete, numero };
}

function playTile(room, seat, idx, end, auto = false) {
  const m = room.match;
  if (!m || room.phase !== 'playing' || m.turn !== seat || m.passingSeat !== null) return false;
  const hand = m.hands[seat];
  const tile = hand[idx];
  if (!tile) return false;
  if (m.forcedTile && G.tileId(tile) !== m.forcedTile) return false;
  const movesBefore = isQuincena(room) ? qLegalMoves(hand, m.qBoard) : isLongana(room) ? lLegalMoves(hand, m.lBoard, seat) : G.legalMoves(hand, m.ends);
  const openingPlay = !m.chain || m.chain.length === 0;
  if (m.lastPassAction) m.lastPassAction[seat] = false; // jugar corta su pase
  if (isQuincena(room)) {
    const qHeadsBefore = m.qBoard ? m.qBoard.arms.map((a) => a.open) : [];
    const resQ = qApply(m.qBoard, tile, end || 'E');
    if (!resQ) return false;
    hand.splice(idx, 1);
    if (m.passStreak) m.passStreak[seat] = 0;
    clearTimeout(m.thinkTimer); clearTimeout(m.thinkPhaseTimer); m.thinkJokeSeat = null; m.thinkLevel = null; m.thinkAskSeat = null; m.thinkAnswerSeat = null; m.thinkPhase = 0;
    triggerPlayJokes(room, seat, tile, { opening: openingPlay, end, movesBefore, newHead: resQ.placed[1], headAlreadyOnTable: qHeadsBefore.includes(resQ.placed[1]) });
    m.qBoard = resQ.board;
    m.chain.push({ tile: tile.slice(), end: resQ.armDir, placed: resQ.placed });
    m.ends = m.qBoard.arms.map((a) => a.open);
    m.forcedTile = null; m.swapOffer = [];
    const sum = qSum(m.qBoard);
    const pegado = hand.length === 0;
    // Pegarse: +10 y lo que sumen los extremos si es múltiplo de 5.
    const score = pegado ? 10 + qScoreForSum(sum) : qScoreForSum(sum);
    m.scores[seat] += score;
    if (!m.qHandScores) m.qHandScores = Array(matchCount(room)).fill(0);
    m.qHandScores[seat] += score;
    if (m.qReachedSeat === null && m.scores[seat] >= room.settings.target) m.qReachedSeat = seat;
    m.qSum = sum;
    m.qLast = { seat, sum, score, pegado };
    replayEvent(room, { t: 'play', seat, tile: tile.slice(), end: resQ.armDir, placed: resQ.placed.slice(), score, sum });
    m.lastPlayInfo = { seat, tile, movesBefore: movesBefore.length };
    m.lastEvent = { type: 'play', seat, tile, end: resQ.armDir, auto, quincena: { sum, score, pegado } };
    const blockedQ = !pegado && isBlockedActive(room);
    broadcast(room, { type: 'sound', sound: blockedQ ? 'fichaTranque' : 'ficha' });
    if (pegado) return endHand(room, { quincenaPegado: seat });
    maybeAnnounceUna(room, seat);
    if (blockedQ) return endHand(room, { quincenaTranque: true, tileSound: true });
    m.turn = nextTurnSeat(room, seat);
    pushState(room);
    scheduleTurn(room);
    return true;
  }
  if (isLongana(room)) {
    if (!m.lBoard) {
      // Salida al centro de la cruz: de ahí nace el brazo de cada
      // jugador. Solo sale quien tiene el turno (doble más alto en
      // la primera mano, ganador anterior en las siguientes).
      hand.splice(idx, 1);
      if (m.passStreak) m.passStreak[seat] = 0;
      clearTimeout(m.thinkTimer); clearTimeout(m.thinkPhaseTimer); m.thinkJokeSeat = null; m.thinkLevel = null; m.thinkAskSeat = null; m.thinkAnswerSeat = null; m.thinkPhase = 0;
      m.lBoard = lNewBoard(tile, matchCount(room), abandonedSeats(room));
      m.chain = [{ tile: tile.slice(), end: 'C', placed: tile.slice() }];
      m.ends = lCenterValues(m.lBoard);
      m.forcedTile = null; m.swapOffer = [];
      triggerPlayJokes(room, seat, tile, { opening: true, end: 'C', movesBefore, newHead: tile[1], headAlreadyOnTable: false });
      replayEvent(room, { t: 'play', seat, tile: tile.slice(), end: 'C', placed: tile.slice() });
      m.lastPlayInfo = { seat, tile, movesBefore: movesBefore.length };
      m.lastEvent = { type: 'play', seat, tile, end: 'C', auto, longana: { centro: true } };
      broadcast(room, { type: 'sound', sound: 'ficha' });
      if (hand.length === 0) return endHand(room, { longanaPegado: seat });
      m.turn = nextTurnSeat(room, seat);
      pushState(room);
      scheduleTurn(room);
      return true;
    }
    const headsBefore = m.lBoard.arms.flatMap((a) => lArmHeads(m.lBoard, a));
    const resL = lApply(m.lBoard, tile, end, seat);
    if (!resL) return false;
    hand.splice(idx, 1);
    if (m.passStreak) m.passStreak[seat] = 0;
    clearTimeout(m.thinkTimer); clearTimeout(m.thinkPhaseTimer); m.thinkJokeSeat = null; m.thinkLevel = null; m.thinkAskSeat = null; m.thinkAnswerSeat = null; m.thinkPhase = 0;
    const headsAfter = m.lBoard.arms.flatMap((a) => lArmHeads(m.lBoard, a));
    triggerPlayJokes(room, seat, tile, { opening: false, end: resL.armDir, movesBefore, headNum: resL.head, endsAfter: headsAfter, newHead: resL.placed[1], headAlreadyOnTable: headsBefore.includes(resL.placed[1]) });
    m.chain.push({ tile: tile.slice(), end: resL.armDir, placed: resL.placed, arm: resL.owner });
    replayEvent(room, { t: 'play', seat, tile: tile.slice(), end: resL.armDir, placed: resL.placed.slice(), arm: resL.owner });
    m.ends = headsAfter;
    m.forcedTile = null; m.swapOffer = [];
    m.lastPlayInfo = { seat, tile, movesBefore: movesBefore.length };
    m.lastEvent = { type: 'play', seat, tile, end, auto, longana: { arm: resL.owner, dir: resL.armDir } };
    const pegado = hand.length === 0;
    const blockedL = !pegado && isBlockedActive(room);
    broadcast(room, { type: 'sound', sound: blockedL ? 'fichaTranque' : 'ficha' });
    if (pegado) return endHand(room, { longanaPegado: seat });
    maybeAnnounceUna(room, seat);
    if (blockedL) return endHand(room, { longanaTranque: true, tileSound: true });
    m.turn = nextTurnSeat(room, seat);
    pushState(room);
    scheduleTurn(room);
    return true;
  }
  if (isTasajo(room)) {
    const resT = G.applyMove(m.chain, m.ends, tile, end || 'L');
    if (!resT) return false;
    hand.splice(idx, 1);
    clearTimeout(m.thinkTimer); clearTimeout(m.thinkPhaseTimer); m.thinkJokeSeat = null; m.thinkLevel = null; m.thinkAskSeat = null; m.thinkAnswerSeat = null; m.thinkPhase = 0;
    triggerPlayJokes(room, seat, tile, { opening: openingPlay, end: end || 'L', movesBefore });
    m.endOwners = openingPlay ? [seat, seat] : ((end || 'L') === 'L' ? [seat, (m.endOwners || [null, null])[1]] : [(m.endOwners || [null, null])[0], seat]);
    m.chain = resT.chain; m.ends = resT.ends; m.forcedTile = null; m.swapOffer = [];
    replayEvent(room, { t: 'play', seat, tile: tile.slice(), end: end || 'L', placed: (resT.chain.find((c) => G.tileId(c.tile) === G.tileId(tile)) || { placed: tile }).placed.slice() });
    m.lastPlayInfo = { seat, tile, movesBefore: movesBefore.length };
    m.lastEvent = { type: 'play', seat, tile, end: end || 'L', auto };
    broadcast(room, { type: 'sound', sound: 'ficha' });
    if (hand.length === 0) {
      if (tasajoExit(room, seat, 'domino')) return true;
      m.turn = nextActiveSeat(room, seat);
      pushState(room);
      scheduleTurn(room);
      return true;
    }
    m.turn = nextActiveSeat(room, seat);
    pushState(room);
    scheduleTurn(room);
    return true;
  }
  // Bota gorda: ficha alta (12+) tirada pudiendo tirar una más baja.
  const tileSum = tile[0] + tile[1];
  const botaHigh = tileSum >= 12 && movesBefore.some((mv) => hand[mv.idx] && (hand[mv.idx][0] + hand[mv.idx][1]) < tileSum);
  const endsBefore = m.ends ? m.ends.slice() : null;
  const res = G.applyMove(m.chain, m.ends, tile, end || 'L');
  if (!res) return false;
  hand.splice(idx, 1);
  if (m.lastPlayBySeat) m.lastPlayBySeat[seat] = { endsBefore, endsAfter: res.ends ? res.ends.slice() : null };
  if (m.passStreak) m.passStreak[seat] = 0; // jugar corta la racha de pases
  clearTimeout(m.thinkTimer); clearTimeout(m.thinkPhaseTimer); m.thinkJokeSeat = null; m.thinkLevel = null; m.thinkAskSeat = null; m.thinkAnswerSeat = null; m.thinkPhase = 0;
  // Broma del taladro: 6 turnos seguidos jugando sin pasarse
  // (Renier lo subió de 4 a 6 el 2026-12-20), con tres frases que
  // rotan en el partido para no repetirse: el taladro, la lata de
  // pintura con su pincel y llevar de todo como en botica.
  if (m.playStreak) {
    m.playStreak[seat] = (m.playStreak[seat] || 0) + 1;
    if (m.playStreak[seat] >= 6) {
      m.playStreak[seat] = 0;
      m.drillCount = (m.drillCount || 0) + 1;
      m.drillLevel = drawPhrase('taladro', ['taladro', 'pintura', 'botica']);
      m.drillSeat = seat;
      clearTimeout(m.drillTimer);
      m.drillTimer = setTimeout(() => { m.drillSeat = null; m.drillLevel = null; if (rooms.has(room.code)) pushState(room); }, SIGN_MS);
    }
  }
  // Broma del bota gorda: tirar una ficha alta (12+) pudiendo tirar una
  // más baja; a la tercera en la mano sale el letrero.
  if (m.botaCount && !m.botaUsed[seat]) {
    if (botaHigh) {
      m.botaCount[seat] = (m.botaCount[seat] || 0) + 1;
      if (m.botaCount[seat] >= 3) {
        m.botaSeq = (m.botaSeq || 0) + 1;
        m.botaUsed[seat] = true;
        m.botaSeat = seat;
        clearTimeout(m.botaTimer);
        m.botaTimer = setTimeout(() => { m.botaSeat = null; if (rooms.has(room.code)) pushState(room); }, SIGN_MS);
      }
    }
  }
  // Para la broma de matar la salida: al salir se guarda quién salió
  // y con qué números, y los números duros de cada mano (3+ fichas
  // con ese número). La cabeza respondida es la del extremo jugado.
  if (openingPlay) {
    m.mataSalida = { seat, numbers: [tile[0], tile[1]] };
    m.mataHard = m.hands.map((h, s2) => {
      const counts = Array(10).fill(0);
      const full = s2 === seat ? h.concat([tile]) : h;
      full.forEach((t) => { counts[t[0]]++; if (t[1] !== t[0]) counts[t[1]]++; });
      return counts.map((c, num) => (c >= 3 ? num : null)).filter((x) => x !== null);
    });
  }
  const headNum = !openingPlay && endsBefore ? endsBefore[(end || 'L') === 'L' ? 0 : 1] : null;
  triggerPlayJokes(room, seat, tile, { opening: openingPlay, end: end || 'L', movesBefore, headNum, endsAfter: res.ends ? res.ends.slice() : null, newHead: openingPlay ? tile[1] : res.ends[(end || 'L') === 'L' ? 0 : 1], headAlreadyOnTable: !openingPlay && !!endsBefore && endsBefore.includes(res.ends[(end || 'L') === 'L' ? 0 : 1]) });
  m.endOwners = openingPlay ? [seat, seat] : ((end || 'L') === 'L' ? [seat, (m.endOwners || [null, null])[1]] : [(m.endOwners || [null, null])[0], seat]);
  m.chain = res.chain; m.ends = res.ends; m.forcedTile = null;
  m.swapOffer = [];
  replayEvent(room, { t: 'play', seat, tile: tile.slice(), end: end || 'L', placed: (res.chain.find((c) => G.tileId(c.tile) === G.tileId(tile)) || { placed: tile }).placed.slice() });
  m.lastPlayInfo = { seat, tile, movesBefore: movesBefore.length };
  m.lastEvent = { type: 'play', seat, tile, end: end || 'L', auto };
  const blockedNow = hand.length > 0 && isBlockedActive(room);
  broadcast(room, { type: 'sound', sound: blockedNow ? 'fichaTranque' : 'ficha' });
  if (hand.length === 0) return endHand(room, { dominoSeat: seat, capicua: res.capicua });
  if (blockedNow) return endHand(room, { blocked: true, tileSound: true });
  maybeAnnounceUna(room, seat);
  m.turn = nextTurnSeat(room, seat);
  pushState(room);
  scheduleTurn(room);
  return true;
}

// Pase manual (botón): en dominó cubano no se pasa teniendo ficha que casa.
// Sin jugada, el pase ya lo hace solo el servidor (autoPass); este camino
// queda como respaldo y respeta la misma regla.
function passTurn(room, seat, auto = false) {
  const m = room.match;
  if (!m || room.phase !== 'playing' || m.turn !== seat) return false;
  if (playableMoves(room, seat).length > 0) return false;
  return autoPass(room, seat);
}

// Cola de letreros de fin de data: se anuncian uno a uno en la mesa
// (capicúa en grande primero si coincide con otra broma).
function queueEndJokes(room, jokes) {
  const m = room.match;
  m.endJokeQueue = (jokes || []).slice();
  const showNext = () => {
    if (!rooms.has(room.code)) return;
    const next = m.endJokeQueue.shift();
    m.endJoke = next || null;
    if (next) {
      clearTimeout(m.endJokeTimer);
      m.endJokeTimer = setTimeout(showNext, fastMs(next.dur || END_SIGN_MS, 400));
    }
    pushState(room);
  };
  showNext();
}

function endHand(room, outcome) {
  const m = room.match;
  clearTimeout(m.timer); clearTimeout(m.botTimer); clearTimeout(m.passTimer); clearPickTimers(m); clearTimeout(m.thinkTimer); clearTimeout(m.thinkPhaseTimer); clearTimeout(m.drillTimer); clearTimeout(m.botaTimer); clearTimeout(m.numTimer); clearTimeout(m.numPhaseTimer); clearTimeout(m.mataTimer); clearTimeout(m.mataPhaseTimer); clearTimeout(m.pajaritoTimer); clearTimeout(m.pajaritoPhaseTimer); clearTimeout(m.polloTimer); clearTimeout(m.unaTimer); clearTimeout(m.unaPhaseTimer); clearTimeout(m.pegueTimer); clearTimeout(m.endJokeTimer); clearTimeout(m.startTimer); clearTimeout(m.startPhaseTimer); clearTimeout(m.pullaSieteTimer); clearTimeout(m.pullaSietePhaseTimer); clearIdle(room);
  m.passingSeat = null; m.jokeSeat = null; m.passJokeLevel = null; m.thinkJokeSeat = null; m.thinkLevel = null; m.thinkAskSeat = null; m.thinkAnswerSeat = null; m.thinkPhase = 0; m.drillSeat = null; m.drillLevel = null; m.botaSeat = null; m.numSeat = null; m.numForSeat = null; m.numLevel = null; m.numNumber = null; m.numPhase = 0; m.agachaoSeat = null; m.agachaoLevel = null; m.agachaoPhase = 0; m.doblaSeat = null; m.doblaForSeat = null; m.doblaLevel = null; m.doblaPhase = 0; m.casinoSeat = null; m.casinoPhase = 0; m.mataSeat = null; m.mataLevel = null; m.mataPhase = 0; m.pajaritoSeat = null; m.pajaritoLevel = null; m.pajaritoPhase = 0; m.polloSeats = []; m.polloLevel = null; m.polloPhase = 0; m.unaSeat = null; m.unaSpeaker = null; m.unaLevel = null; m.unaPhase = 0; m.pegueSeat = null; m.pegueLevel = null; m.peguePhase = 0; m.cagandoSeat = null; m.startJoke = null; m.pullaSieteSeat = null; m.pullaSietePhase = 0; m.endJoke = null; m.endJokeQueue = [];
  const mode = room.settings.mode;
  if (isLongana(room)) {
    // Fin de mano de La Longana: pegarse o tranque (gana la mano más
    // bajita). El ganador suma los tantos que les quedaron a los
    // demás activos (el abandonado ni gana ni paga). Empate a
    // bajita: nadie suma y la siguiente mano cuenta doble, como la
    // data empatada de su mesa (decisión a veredicto de Renier).
    const pegadoSeat = outcome.longanaPegado !== undefined ? outcome.longanaPegado
      : outcome.dominoSeat !== undefined ? outcome.dominoSeat : null;
    const individual = m.hands.map(G.handPoints);
    const act = activeSeats(room);
    let winnerSeat = pegadoSeat;
    if (winnerSeat === null) {
      const min = Math.min(...act.map((s2) => individual[s2]));
      const minSeats = act.filter((s2) => individual[s2] === min);
      if (minSeats.length > 1) {
        const wasDataDoble = m.dataDoble;
        m.dataDoble = true;
        m.handHistory.push({ hand: m.handNumber, winSide: null, points: 0, kind: 'tie', longana: true, dataDoble: wasDataDoble, passes: m.handPasses, running: sideScores(room), individual });
        replayHandEnd(room);
        m.conclusionesCount = (m.conclusionesCount || 0) + 1;
        const endJokes = [{ kind: 'conclusiones', seats: [], level: drawCierrePhraseIndex(), seq: m.conclusionesCount, dur: END_SIGN_MS }];
        queueEndJokes(room, endJokes);
        m.lastEvent = { type: 'tie', longana: true, message: i18nMsg('k1046'), endJokes, individual };
        if (!outcome.tileSound) broadcast(room, { type: 'sound', sound: 'tranque' });
        room.phase = 'handEnd';
        pushState(room);
        scheduleTransition(room, fastMs(6000, 300), () => { if (rooms.has(room.code) && room.phase === 'handEnd') startPicking(room, m.leader); });
        return true;
      }
      winnerSeat = minSeats[0];
    }
    const kind = pegadoSeat !== null ? 'longanaPegado' : 'longanaTranque';
    const wasDataDoble = m.dataDoble;
    m.dataDoble = false;
    let points = 0;
    act.forEach((s2) => { if (s2 !== winnerSeat) points += individual[s2]; });
    if (wasDataDoble) points *= 2;
    m.scores[winnerSeat] += points;
    const loserSeats = act.filter((s2) => s2 !== winnerSeat);
    const endJokes = [];
    if (pegadoSeat === null) {
      m.conclusionesCount = (m.conclusionesCount || 0) + 1;
      endJokes.push({ kind: 'conclusiones', seats: [], level: drawCierrePhraseIndex(), seq: m.conclusionesCount, dur: END_SIGN_MS });
      m.bajitoCount = (m.bajitoCount || 0) + 1;
      endJokes.push({ kind: 'bajito', seats: [winnerSeat], level: drawCierrePhraseIndex(), seq: m.bajitoCount, dur: END_SIGN_MS });
    } else {
      const con9 = loserSeats.filter((s2) => (m.hands[s2] || []).some((t) => t[0] === 9 && t[1] === 9));
      if (con9.length) {
        m.queda9Count = (m.queda9Count || 0) + 1;
        endJokes.push({ kind: 'queda9', seats: con9, level: drawPhrase('queda9', ['lechona', 'puerca']), seq: m.queda9Count, dur: END_SIGN_MS });
      }
      const con6 = loserSeats.filter((s2) => (m.hands[s2] || []).some((t) => t[0] === 6 && t[1] === 6));
      if (con6.length) {
        m.queda6Count = (m.queda6Count || 0) + 1;
        endJokes.push({ kind: 'queda6', seats: con6, seq: m.queda6Count, dur: END_SIGN_MS });
      }
    }
    queueEndJokes(room, endJokes);
    m.mayoralCount = (m.mayoralCount || 0) + 1;
    const mayoralLevel = drawPhrase('mayoral', ['mayoral', 'guaguero', 'brazo']);
    m.handHistory.push({
      hand: m.handNumber, winSide: winnerSeat, points, kind, longana: true,
      tranque: pegadoSeat === null, dataDoble: wasDataDoble, winnerSeat,
      passes: m.handPasses, running: sideScores(room), individual,
    });
    replayHandEnd(room);
    m.lastEvent = {
      type: 'handEnd', kind, longana: true, winnerSeat, points, individual,
      tranque: pegadoSeat === null, dataDoble: wasDataDoble, endJokes,
      mayoralSeats: loserSeats, mayoralLevel, mayoralSeq: m.mayoralCount,
      guardaSeats: loserSeats.filter((s2) => (m.hands[s2] || []).length >= 5),
    };
    if (pegadoSeat !== null) broadcast(room, { type: 'sound', sound: 'capicua' });
    else if (!outcome.tileSound) broadcast(room, { type: 'sound', sound: 'tranque' });
    if (m.scores[winnerSeat] >= room.settings.target) return endMatch(room);
    room.phase = 'handEnd';
    pushState(room);
    // Conteo con las fichas viradas y después sale el ganador.
    scheduleTransition(room, fastMs(6000, 300), () => { if (rooms.has(room.code) && room.phase === 'handEnd') startPicking(room, winnerSeat); });
    return true;
  }
  if (isQuincena(room)) {
    // Fin de la data de La Quincena: los tantos ya se anotaron jugada
    // a jugada. Pegarse da la salida de la siguiente data; en el
    // tranque sale la mano más bajita y no se anota nada por él.
    const pegadoSeat = outcome.quincenaPegado !== undefined ? outcome.quincenaPegado : null;
    const individual = m.hands.map(G.handPoints);
    let nextLeader = pegadoSeat;
    if (nextLeader === null || isAbandonedSeat(room, nextLeader)) {
      const act = activeSeats(room);
      nextLeader = act[0];
      for (const s2 of act) {
        if (individual[s2] < individual[nextLeader] ||
            (individual[s2] === individual[nextLeader] && m.hands[s2].length < m.hands[nextLeader].length)) nextLeader = s2;
      }
    }
    const kind = pegadoSeat !== null ? 'quincenaPegado' : 'quincenaTranque';
    m.handHistory.push({
      hand: m.handNumber, winSide: nextLeader, points: (m.qHandScores || [])[nextLeader] || 0,
      kind, winnerSeat: nextLeader, passes: m.handPasses, running: sideScores(room),
      quincenaHandScores: (m.qHandScores || []).slice(),
    });
    replayHandEnd(room);
    m.lastEvent = {
      type: 'handEnd', kind, quincena: true, winnerSeat: nextLeader,
      points: (m.qHandScores || [])[nextLeader] || 0,
      handScores: (m.qHandScores || []).slice(), individual,
      sum: m.qSum || 0, last: m.qLast || null,
      // Broma de Renier: quedarse con muchas fichas (5+) al final.
      guardaSeats: m.hands.map((h, s2) => (s2 !== nextLeader && !isAbandonedSeat(room, s2) && h.length >= 5 ? s2 : null)).filter((x) => x !== null),
    };
    if (pegadoSeat !== null) broadcast(room, { type: 'sound', sound: 'capicua' });
    else if (!outcome.tileSound) broadcast(room, { type: 'sound', sound: 'tranque' });
    if (activeSeats(room).some((s2) => m.scores[s2] >= room.settings.target)) return endMatch(room);
    room.phase = 'handEnd';
    pushState(room);
    scheduleTransition(room, fastMs(6000, 300), () => { if (rooms.has(room.code) && room.phase === 'handEnd') startPicking(room, nextLeader); });
    return true;
  }
  let scored;
  if (outcome.dominoSeat !== undefined) {
    scored = G.scoreDomino(m.hands.map((h, s2) => (isAbandonedSeat(room, s2) ? [] : h)), outcome.dominoSeat, mode, outcome.capicua, m.dataDoble);
    scored.winnerSeat = outcome.dominoSeat;
    if (outcome.capicua) broadcast(room, { type: 'sound', sound: 'capicua' });
  } else if (abandonedSeats(room).length) {
    // DATA con un abandonado fuera: su mano no cuenta ni para ganar
    // la data ni para pagar tantos.
    const individual = m.hands.map(G.handPoints);
    const act = activeSeats(room);
    const min = Math.min(...act.map((s2) => individual[s2]));
    const minSeats = act.filter((s2) => individual[s2] === min);
    const minSides = [...new Set(minSeats.map((s2) => G.sideOf(s2, mode)))];
    if (minSides.length > 1) {
      scored = { tie: true, points: 0, winSide: null, kind: 'blocked', individual };
    } else {
      const winSide = minSides[0];
      let losers = 0;
      act.forEach((s2) => { if (G.sideOf(s2, mode) !== winSide) losers += individual[s2]; });
      scored = { tie: false, winSide, points: m.dataDoble ? losers * 2 : losers, kind: 'blocked', individual };
    }
    scored.winnerSeat = scored.tie ? null : minSeats[0];
    scored.tranque = !scored.tie && m.lastPlayInfo && m.lastPlayInfo.movesBefore > 1;
    if (!outcome.tileSound) broadcast(room, { type: 'sound', sound: scored.tranque ? 'tranque' : 'cierre' });
    scored.playa = [];
  } else {
    scored = G.scoreBlocked(m.hands, mode, m.dataDoble);
    scored.winnerSeat = scored.tie ? null : scored.individual.indexOf(Math.min(...scored.individual));
    scored.tranque = !scored.tie && m.lastPlayInfo && m.lastPlayInfo.movesBefore > 1;
    if (!outcome.tileSound) broadcast(room, { type: 'sound', sound: scored.tranque ? 'tranque' : 'cierre' });
    // Broma de la playa: virarse con el doble blanco o con muy pocos
    // tantos (≤9, o doble blanco con ≤15). Primera vez en el partido:
    // «Ñoo, estás en la playa»; si repite: «Y no escampa».
    scored.playa = [];
    m.hands.forEach((hand, seat) => {
      const sum = scored.individual[seat];
      const hasDoubleBlank = hand.some((tile) => tile[0] === 0 && tile[1] === 0);
      if (sum <= 9 || (hasDoubleBlank && sum <= 15)) {
        m.playaCount[seat] = (m.playaCount[seat] || 0) + 1;
        // Cuatro frases que rotan para no repetirse: playa → no escampa →
        // dale Juana con la palangana → siempre anda en bikini → y vuelta.
        const levels = ['playa', 'noescampa', 'palangana', 'bikini'];
        scored.playa.push({ seat, level: drawPhrase('playa', levels) });
      }
    });
  }
  const wasDataDoble = m.dataDoble;
  if (scored.tie) {
    m.dataDoble = true;
    m.handHistory.push({ hand: m.handNumber, winSide: null, points: 0, kind: 'tie', dataDoble: wasDataDoble, passes: m.handPasses, running: sideScores(room) });
    replayHandEnd(room);
    // Broma de Renier (2026-12-22): al trancarse o cerrarse el
    // dominó, «Se trancó el dominó, saque usted sus propias
    // conclusiones» (también en el empate por cierre/tranque).
    m.conclusionesCount = (m.conclusionesCount || 0) + 1;
    scored.endJokes = [{ kind: 'conclusiones', seats: [], level: drawCierrePhraseIndex(), seq: m.conclusionesCount, dur: END_SIGN_MS }];
    queueEndJokes(room, scored.endJokes);
    m.lastEvent = { type: 'tie', message: i18nMsg('k1046'), playa: scored.playa || [], endJokes: scored.endJokes };
    room.phase = 'handEnd';
    pushState(room);
    // Pausa de conteo: todos viran sus fichas y se ven los puntos de cada
    // mano antes de dar agua otra vez.
    scheduleTransition(room, fastMs(6000, 300), () => { if (rooms.has(room.code) && room.phase === 'handEnd') startPicking(room, m.leader); });
    return true;
  }
  m.dataDoble = false;
  // Sumar al primer asiento del bando ganador (el marcador por bando se deriva).
  const sides = G.sidesOf(mode, seatCountFor(mode));
  // Broma de Renier al terminar la data: a los perdedores les toca dar
  // agua: «Da agua tú, que Mayoral no pica caña».
  scored.mayoralSeats = [];
  Object.keys(sides).forEach((sd) => { if (Number(sd) !== Number(scored.winSide)) scored.mayoralSeats.push(...sides[sd].filter((s2) => !isAbandonedSeat(room, s2))); });
  // Y rotan sin repetirse seguida (2026-12-22): Mayoral → revuelve
  // pa' que el guagüero te vea → van a coger brazo aquí dando agua.
  m.mayoralCount = (m.mayoralCount || 0) + 1;
  const mayoralLevels = ['mayoral', 'guaguero', 'brazo'];
  scored.mayoralLevel = drawPhrase('mayoral', mayoralLevels);
  scored.mayoralSeq = m.mayoralCount;
  // Broma de Renier (2026-12-22): si el contrario se queda con
  // muchas fichas al final de la data (5 o más, criterio a su
  // veredicto), «Guárdalas pa' la data que viene».
  scored.guardaSeats = [];
  Object.keys(sides).forEach((sd) => {
    if (Number(sd) !== Number(scored.winSide)) {
      sides[sd].forEach((s2) => { if (!isAbandonedSeat(room, s2) && m.hands[s2] && m.hands[s2].length >= 5) scored.guardaSeats.push(s2); });
    }
  });
  // Bromas de fin de data de Renier (2026-12-22), en cola de
  // letreros para toda la mesa y también en el conteo:
  // - capicúa en grande: «¡CAPICÚA!» (antes solo sonaba y salía en
  //   el texto del conteo);
  // - cierre o tranque ganado porque el ganador está bajito (menos
  //   puntos en la mano al virar): «¡A comer aquí!» y variantes
  //   rotando, dichas por el ganador;
  // - trancar pensando que va a ganar y perder la data: seis frases
  //   en rotación (quien jugó la última ficha que trancó, si su
  //   bando perdió);
  // - pegarse el contrario y quedarse con el doble 9: «Te quedaste
  //   con la lechona echada» / «Te quedaste con la puerca» rotando;
  // - lo mismo con el doble 6: «Te quedaste con la caja del muerto».
  scored.endJokes = [];
  if (outcome.dominoSeat === undefined) {
    // Cierre o tranque: primero el anuncio de Renier, después las
    // demás bromas de fin de data en la misma cola.
    m.conclusionesCount = (m.conclusionesCount || 0) + 1;
    scored.endJokes.push({ kind: 'conclusiones', seats: [], level: drawCierrePhraseIndex(), seq: m.conclusionesCount, dur: END_SIGN_MS });
  }
  if (outcome.dominoSeat !== undefined && outcome.capicua) {
    m.capicuaCount = (m.capicuaCount || 0) + 1;
    scored.endJokes.push({ kind: 'capicua', seats: [outcome.dominoSeat], seq: m.capicuaCount, dur: SIGN_LONG_MS });
  }
  if (outcome.dominoSeat === undefined && scored.winnerSeat !== null && scored.winnerSeat !== undefined) {
    // Cierre o tranque (no empate: ese sale antes): gana la mano más
    // bajita, y el ganador lo anuncia en rotación sin repetirse seguida.
    m.bajitoCount = (m.bajitoCount || 0) + 1;
    scored.endJokes.push({ kind: 'bajito', seats: [scored.winnerSeat], level: drawCierrePhraseIndex(), seq: m.bajitoCount, dur: END_SIGN_MS });
  }
  if (scored.tranque && m.lastPlayInfo) {
    const tranqueSeat = m.lastPlayInfo.seat;
    const tranqueSide = Object.keys(sides).find((sd) => sides[sd].includes(tranqueSeat));
    if (Number(tranqueSide) !== Number(scored.winSide)) {
      m.tranqueJokeCount = (m.tranqueJokeCount || 0) + 1;
      const tranqueLevels = ['quintopiso', 'trenandando', 'rueda', 'potrero', 'pichon', 'gavilan'];
      scored.endJokes.push({ kind: 'tranquePerdio', seats: [tranqueSeat], level: drawPhrase('tranquePerdio', tranqueLevels), seq: m.tranqueJokeCount, dur: END_SIGN_MS });
    }
  }
  if (outcome.dominoSeat !== undefined) {
    const loserSeats = [];
    Object.keys(sides).forEach((sd) => { if (Number(sd) !== Number(scored.winSide)) loserSeats.push(...sides[sd].filter((s2) => !isAbandonedSeat(room, s2))); });
    const con9 = loserSeats.filter((s2) => (m.hands[s2] || []).some((t) => t[0] === 9 && t[1] === 9));
    if (con9.length) {
      m.queda9Count = (m.queda9Count || 0) + 1;
      scored.endJokes.push({ kind: 'queda9', seats: con9, level: drawPhrase('queda9', ['lechona', 'puerca']), seq: m.queda9Count, dur: END_SIGN_MS });
    }
    const con6 = loserSeats.filter((s2) => (m.hands[s2] || []).some((t) => t[0] === 6 && t[1] === 6));
    if (con6.length) {
      m.queda6Count = (m.queda6Count || 0) + 1;
      scored.endJokes.push({ kind: 'queda6', seats: con6, seq: m.queda6Count, dur: END_SIGN_MS });
    }
  }
  // Broma de Renier (2026-12-22): bando a cero con el contrario a
  // tiro de cerrar (riesgo de pollona) que anota por primera vez y
  // se salva del pollo: «La gallina tenía dientes».
  const preScores = sideScores(room);
  const leaderPre = Math.max(0, ...Object.values(preScores).map((v) => v || 0));
  if ((preScores[scored.winSide] || 0) === 0 && scored.points > 0 && leaderPre > 0 && room.settings.target - leaderPre <= 50) {
    m.gallinaDientesCount = (m.gallinaDientesCount || 0) + 1;
    scored.endJokes.unshift({ kind: 'gallinaDientes', seats: (sides[scored.winSide] || []).slice(), seq: m.gallinaDientesCount, dur: SIGN_LONG_MS });
  }
  m.scores[sides[scored.winSide][0]] += scored.points;
  queueEndJokes(room, scored.endJokes);
  const ss = sideScores(room);
  m.handHistory.push({ hand: m.handNumber, winSide: Number(scored.winSide), points: scored.points, kind: scored.kind, capicua: !!scored.capicua, tranque: !!scored.tranque, dataDoble: wasDataDoble, winnerSeat: scored.winnerSeat, passes: m.handPasses, running: ss });
  replayHandEnd(room);
  m.lastEvent = { type: 'handEnd', ...scored };
  if (Object.values(ss).some((v) => v >= room.settings.target)) return endMatch(room);
  room.phase = 'handEnd';
  pushState(room);
  // Pausa de conteo (6 s): las fichas de todos viradas boca arriba con
  // los puntos de cada mano, como en la mesa real, antes de la siguiente.
  // «Sale tú»: en parejas el bando ganador elige quién sale, tras el conteo.
  if (mode === 'parejas') {
    const chooserSeat = scored.winnerSeat;
    const partnerSeat = sides[scored.winSide].find((s) => s !== chooserSeat);
    scheduleTransition(room, fastMs(6000, 300), () => {
      if (!rooms.has(room.code) || room.phase !== 'handEnd') return;
      const chooser = playerAtSeat(room, chooserSeat);
      m.saleTu = { chooserSeat, options: [chooserSeat, partnerSeat] };
      room.phase = 'saleTu';
      pushState(room);
      if (chooser && chooser.bot) {
        m.saleTimer = setTimeout(() => resolveSaleTu(room, Math.random() < 0.5 ? chooserSeat : partnerSeat), fastMs(1200, 100));
      } else {
        m.saleTimer = setTimeout(() => resolveSaleTu(room, chooserSeat), 15000);
      }
    });
  } else {
    scheduleTransition(room, fastMs(6000, 300), () => { if (rooms.has(room.code) && room.phase === 'handEnd') startPicking(room, scored.winnerSeat); });
  }
  return true;
}

function resolveSaleTu(room, leaderSeat) {
  const m = room.match;
  if (!m || room.phase !== 'saleTu') return;
  clearTimeout(m.saleTimer);
  m.saleTu = null;
  m.lastEvent = { type: 'saleTu', seat: leaderSeat };
  startPicking(room, leaderSeat);
}

// Categoría de la frase final del ganador (Renier, noche del
// 2026-12-25/26): pollona primero; si no, cómo terminó la última
// data ganada por el vencedor del partido (capicúa, o tranque/
// cierre); si no, la general. Por abandono o en La Quincena, la
// general. Solo elige frase: no toca la cuenta de tantos.
function finalKindFor(marks, handHistory, opts) {
  if (marks.pollonaSides && marks.pollonaSides.length) return 'pollona';
  if (opts && (opts.quincena || opts.forced || opts.abandoned)) return 'general';
  const lh = handHistory && handHistory[handHistory.length - 1];
  if (lh && String(lh.winSide) === String(marks.winnerSide)) {
    if (lh.capicua) return 'capicua';
    if (lh.kind === 'blocked') return 'tranque';
  }
  return 'general';
}

// Baraja de frases finales del ganador (Renier, 2026-12-26: «se
// repiten las mismas frases»): la elección vive en el SERVIDOR, no
// en el localStorage de cada aparato (que arrancaba siempre en la
// primera frase y se reiniciaba). Por categoría se baraja la lista
// y se reparte una a una sin reposición hasta agotarla; al
// rebarajar, la primera no puede ser la última que salió. Así
// ninguna frase se repite hasta que salgan todas, juegue quien
// juegue y desde el aparato que sea. Los tamaños deben coincidir
// con las listas FRASES_FINAL_* de public/client.js.
const FINAL_PHRASE_COUNTS = { general: 16, pollona: 4, capicua: 3, tranque: CIERRE_PHRASE_COUNT };
function pickFinalPhraseIndex(kind) {
  // Tranque/cierre: misma baraja única de cierre que el anuncio y
  // la broma bajito, para que ninguna frase se repita entre
  // superficies hasta agotar las 16.
  if (kind === 'tranque') return drawCierrePhraseIndex();
  const n = FINAL_PHRASE_COUNTS[kind] || FINAL_PHRASE_COUNTS.general;
  return drawPhraseIndex('final:' + kind, n);
}
function resetFinalPhraseDecks() {
  for (const k of Object.keys(phraseDecks)) if (k.startsWith('final:')) delete phraseDecks[k];
  savePhraseDecksSoon();
}

function endMatch(room, forced) {
  room.rematchProposal = null;
  const m = room.match;
  const mode = room.settings.mode;
  clearTransition(m); clearPickTimers(m); clearAllAbandon(room); clearIdle(room); clearCancelVote(room); clearTimeout(m.timer); clearTimeout(m.botTimer); clearTimeout(m.passTimer); clearTimeout(m.saleTimer); clearTimeout(m.salidaTimer);
  let marks;
  if (isQuincena(room)) {
    // La Quincena: sin capicúa, pollona, zapato ni Culillo (decisión
    // por defecto a veredicto de Renier). Gana quien más tantos tenga
    // al cerrar la data; en empate, quien llegó primero a la meta.
    const n = matchCount(room);
    const sideScoresQ = {};
    for (let s2 = 0; s2 < n; s2++) sideScoresQ[s2] = m.scores[s2] || 0;
    const actQ = activeSeats(room).map(String);
    const top = Math.max(...actQ.map((sd) => sideScoresQ[sd]));
    const tied = actQ.filter((sd) => sideScoresQ[sd] === top);
    const winnerSide = tied.length > 1 && m.qReachedSeat !== null && tied.includes(String(m.qReachedSeat))
      ? String(m.qReachedSeat) : tied[0];
    marks = { winnerSide, sideScores: sideScoresQ, pollonaSides: [], zapatoSides: [], culillo: null, quincena: true };
  } else {
    marks = G.matchMarks(m.scores, room.settings.target, m.handHistory, mode, isLongana(room) ? matchCount(room) : seatCountFor(mode));
  }
  if ((!forced || forced.winnerSide === undefined) && abandonedSeats(room).length && !isQuincena(room)) {
    // Fin natural tras un abandono individual: gana el activo con más
    // tantos y no se inventan pollona/zapato/Culillo.
    const act = activeSeats(room);
    const bestSeat = act.reduce((a, b) => ((m.scores[a] || 0) >= (m.scores[b] || 0) ? a : b), act[0]);
    marks.winnerSide = String(G.sideOf(bestSeat, mode));
    marks.pollonaSides = []; marks.zapatoSides = []; marks.culillo = null;
    const ap2 = participantAtSeat(room, m.abandonSeat);
    marks.abandon = { seat: m.abandonSeat, name: (m.seatNames && m.seatNames[m.abandonSeat]) || (ap2 ? ap2.name : i18nMsg('k1049')), continued: true };
  }
  if (forced && forced.winnerSide !== undefined) {
    // Victoria por abandono: sin pollona/zapato/culillo, el marcador
    // queda como iba y gana quien sigue sentado en la mesa.
    marks.winnerSide = String(forced.winnerSide);
    marks.pollonaSides = []; marks.zapatoSides = []; marks.culillo = null;
    const ap = playerAtSeat(room, forced.abandonSeat);
    marks.abandon = { seat: forced.abandonSeat, name: (m.seatNames && m.seatNames[forced.abandonSeat]) || (ap ? ap.name : i18nMsg('k1049')), voluntary: !!forced.voluntary, reason: forced.reason || null };
  }
  // Serie: cada partido suma 1 al bando ganador, pollona incluida
  // (en la serie vale 1; el 2 de la pollona es solo del marcador
  // de sala, más abajo). Al llegar a 2 en mejor de 3 se cierra la
  // serie y la revancha abre una nueva; el partido único sí queda
  // sin revancha. Salir no castiga nada.
  if (serieMode(room) !== 'libre' && !m.seriesCounted) {
    m.seriesCounted = true;
    if (!room.series) resetSeries(room);
    room.series.wins[marks.winnerSide] = (room.series.wins[marks.winnerSide] || 0) + 1;
    room.series.played = (room.series.played || 0) + 1;
    if (serieMode(room) === 'uno') room.series.done = true;
    else if (room.series.wins[marks.winnerSide] >= 2) {
      room.series.done = true;
      room.series.champion = String(marks.winnerSide);
    }
  }
  marks.serie = serieInfo(room);
  marks.finalKind = finalKindFor(marks, m.handHistory, {
    quincena: isQuincena(room), forced: !!forced, abandoned: abandonedSeats(room).length > 0,
  });
  // Frase final elegida por el servidor (baraja sin reposición):
  // todos los ganadores de este partido ven la misma.
  marks.finalPhraseIndex = pickFinalPhraseIndex(marks.finalKind);
  // Para la tarjeta final protagonista y Últimos resultados:
  // nombres por asiento, meta del partido e id único (sin duplicar
  // al reconectar).
  marks.names = (m.seatNames || []).slice();
  marks.target = room.settings.target;
  if (!marks.matchId) marks.matchId = room.code + '-' + pullaNow() + '-' + crypto.randomBytes(6).toString('hex');
  // Resumen del partido para la pantalla final: datos curiosos verificables
  // contra el historial mano a mano.
  const hist = m.handHistory;
  const best = hist.reduce((b, h) => (h.points > (b ? b.points : -1) ? h : b), null);
  marks.summary = {
    handsPlayed: hist.length,
    totalPasses: m.passCounts.reduce((s, v) => s + v, 0),
    passesBySeat: m.passCounts.slice(),
    capicuas: hist.filter((h) => h.capicua).length,
    bestHand: best ? { hand: best.hand, points: best.points, winnerSeat: best.winnerSeat, winSide: best.winSide } : null,
    finalScores: marks.sideScores,
  };
  marks.replay = replayFinish(room, {
    winnerSide: marks.winnerSide, sideScores: marks.sideScores,
    abandonSeat: marks.abandon ? marks.abandon.seat : null,
  });
  m.result = marks;
  // Para la revancha: sale el ganador de este partido (quien ganó la
  // última mano, que es del bando ganador).
  const lastHand = hist[hist.length - 1];
  room.prevWinnerSeat = isQuincena(room) ? Number(marks.winnerSide)
    : lastHand && lastHand.winnerSeat !== null && lastHand.winnerSeat !== undefined
    ? lastHand.winnerSeat : G.sidesOf(mode, isLongana(room) ? matchCount(room) : seatCountFor(mode))[marks.winnerSide][0];
  room.phase = 'matchEnd';
  // Pollona cuenta como dos partidas ganadas.
  const sides = G.sidesOf(mode, (isQuincena(room) || isLongana(room)) ? matchCount(room) : seatCountFor(mode));
  const winSeats = sides[marks.winnerSide];
  const gain = marks.pollonaSides.length ? 2 : 1;
  winSeats.forEach((seat) => {
    const p = participantAtSeat(room, seat);
    if (p && !p.bot) room.wins[p.name] = (room.wins[p.name] || 0) + gain;
  });
  if (!m.statsRecorded) { m.statsRecorded = true; recordMatchStats(room, marks); }
  recordCampeonesWin(room, marks);
  marks.pullaAward = awardMatchPullas(room, marks, forced);
  // Ranking y respaldo al día para todos los humanos de la mesa,
  // también para quien perdió (su copia del aparato guarda la
  // perdida y sobrevive a un redespliegue).
  for (const p of room.players.values()) if (!p.bot) sendPulla(p);
  // Pantallas finales por jugador: la victoria solo le sale al ganador;
  // a cada perdedor su «Perdiste» con su marca (gallina si quedó a cero,
  // bota si es zapato, culillo si le remontaron). Nada de celebrar victoria
  // a quien perdió.
  for (const p of room.players.values()) {
    const scr = G.endScreenFor(marks, mode, (isQuincena(room) || isLongana(room)) ? matchCount(room) : seatCountFor(mode), p.seat);
    send(p, { type: 'celebrate', kind: scr.kind, youWon: scr.youWon, marks: isMatchParticipant(room, p) ? marks : (({ replay, ...rest }) => rest)(marks) });
  }
  m.lastEvent = forced && forced.abandonSeat !== undefined
    ? { type: 'abandonWin', seat: forced.abandonSeat, winnerSide: marks.winnerSide, marks }
    : { type: 'matchEnd', marks };
  pushState(room);
}

// ---------- WebSocket ----------
// Latido (Renier, 2026-12-24: mesa bloqueada en plena jugada): en el
// móvil un socket puede morir en silencio (cambio de red, app
// minimizada) y nadie se entera: el cliente toca y no pasa nada, y
// en Clásica el turno humano espera para siempre. El servidor manda
// un ping cada 10 s; si un socket no responde en 30 s se cierra y
// el cliente reconecta y se reincorpora a su asiento.
const HEARTBEAT_MS = Number(process.env.DOMINO_HEARTBEAT_MS) > 0 ? Number(process.env.DOMINO_HEARTBEAT_MS) : 10000;
setInterval(() => {
  const now = Date.now();
  for (const client of wss.clients) {
    if (client.readyState !== 1) continue;
    if (client.lastSeen && now - client.lastSeen > HEARTBEAT_MS * 3) {
      try { client.terminate(); } catch (e) { /* ya cerrado */ }
      continue;
    }
    try { client.ping(); } catch (e) { /* el cierre lo resuelve */ }
    try { client.send(JSON.stringify({ type: 'ping', build: BUILD, at: now })); } catch (e) { /* idem */ }
  }
}, HEARTBEAT_MS).unref();
// Una excepción suelta en un reloj o mensaje no debe tumbar el
// servidor ni perder todas las salas: se anota y la mesa sigue; el
// vigilante destraba la sala que haya quedado a medias.
if (require.main === module) {
  process.on('uncaughtException', (e) => { console.error('excepción no capturada (la mesa sigue):', e); });
  process.on('unhandledRejection', (e) => { console.error('promesa rechazada (la mesa sigue):', e); });
}

wss.on('connection', (ws) => {
  let me = null; let room = null;
  // Reto directo aceptado: el servidor sienta a los dos en una sala
  // 1 contra 1 nueva y actualiza el contexto de cada socket.
  ws._setDominoContext = (newMe, newRoom) => { me = newMe; room = newRoom; };
  ws.lastSeen = Date.now();
  ws.on('pong', () => { ws.lastSeen = Date.now(); });
  ws.on('message', (raw) => {
   try {
    ws.lastSeen = Date.now();
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (msg.type === 'pong') return;
    // Socket viejo ya sustituido por una reconexión: sus mensajes
    // no mandan (el cierre tardío del socket anterior dejaba al
    // nuevo sin recibir estados y la mesa se congelaba).
    if (me && me.ws && me.ws !== ws && !['join', 'joinPublic', 'watchPublic', 'create', 'hello', 'challenge', 'challengeReply', 'randomChallenge', 'randomChallengeCancel', 'invitePartner', 'partnerReply', 'friendRequest', 'friendReply', 'friendRemove', 'friendUnblock', 'socioAvisoVisto', 'socioElegirTapete'].includes(msg.type)) {
      // Si el socket guardado ya murió, este es la reconexión buena:
      // se adopta y el mensaje manda (antes se tragaba en silencio y
      // «Rellenar con máquinas» marcado no llegaba nunca, Renier
      // 2026-12-28). Si el otro sigue vivo, manda el más nuevo y
      // este socket viejo sigue sin mandar, como hasta ahora.
      if (me.ws.readyState !== 1) { me.ws = ws; me.connected = true; }
      else return;
    }
    if (msg.type === 'recoverCode') {
      // Recuperar historial con el código de jugador, solo desde la
      // sala general. Si el código no existe, error claro y no se
      // toca nada del aparato. Intentos limitados por conexión.
      const now = Date.now();
      ws._recoverAttempts = (ws._recoverAttempts || []).filter((t) => now - t < 600000);
      if (ws._recoverAttempts.length >= 8) {
        ws.send(JSON.stringify({ type: 'recoverResult', ok: false, message: i18nMsg('k1050') }));
        return;
      }
      ws._recoverAttempts.push(now);
      const wRaw = walletByPlayerCode(msg.code);
      const w = resolveMergedWallet(wRaw);
      if (!w || (w.mergedIntoPid && w === wRaw)) {
        ws.send(JSON.stringify({ type: 'recoverResult', ok: false, message: w ? i18nMsg('k1051',{p0:((w.mergedIntoName || i18nMsg('k1139')))}) : i18nMsg('k1052') }));
        return;
      }
      ensureStats(w); ensureVersus(w); ensureStreaks(w); ensurePlayerCode(w); ensureSocioFundador(w);
      ws.send(JSON.stringify({
        type: 'recoverResult', ok: true, pid: w.pid, name: w.name,
        playerCode: w.playerCode, avatar: validAvatar(w.avatar),
        backup: pullaPayload(w).backup,
        message: i18nMsg('k1053',{p0:(w.name)}),
      }));
      return;
    }
    if (msg.type === 'hello') {
      // Sala general: sin entrar en ninguna sala, el jugador pide su
      // cartera y el ranking de la mesa para verlos en la pantalla
      // inicial. No crea sala ni asiento.
      const visita = { name: censor(msg.name || '').trim().slice(0, 20), bot: false, ws, avatar: validAvatar(msg.avatar) };
      attachWallet(visita, msg);
      registerPresence(ws, msg, visita, null);
      sendPulla(visita);
      broadcastPresence(true);
      return;
    }
    if (!room && ['claimDaily', 'buyRack', 'buyPhrase', 'buySticker', 'buyTapete', 'buyMarco', 'selectMarco', 'buyCosmetico', 'selectCosmetico', 'selectRack', 'pullaRefresh', 'socioElegirTapete'].includes(msg.type)) {
      // Tienda desde la sala general (Renier, 2026-12-27: «deberia
      // haber una pestaña tienda»): misma compra Pulla de siempre,
      // con la identidad de cartera, sin entrar en ninguna sala.
      const visita = { name: censor(msg.name || '').trim().slice(0, 20), bot: false, ws, avatar: validAvatar(msg.avatar) };
      const myWallet = attachWallet(visita, msg);
      registerPresence(ws, msg, visita, null);
      if (!myWallet) return;
      if (msg.type === 'claimDaily') claimDaily(visita);
      else if (msg.type === 'buyRack') buyRack(visita, String(msg.rack || ''));
      else if (msg.type === 'buyPhrase') buyPhrase(visita, String(msg.phrase || ''));
      else if (msg.type === 'buySticker') buySticker(visita, String(msg.sticker || ''));
      else if (msg.type === 'buyTapete') buyTapete(visita, String(msg.tapete || ''));
      else if (msg.type === 'buyMarco') buyMarco(visita, String(msg.marco || ''));
      else if (msg.type === 'selectMarco') selectMarco(visita, String(msg.marco || ''));
      else if (msg.type === 'buyCosmetico') buyCosmetico(visita, String(msg.kind||''), String(msg.id||''));
      else if (msg.type === 'selectCosmetico') selectCosmetico(visita, String(msg.kind||''), String(msg.id||''));
      else if (msg.type === 'selectRack') selectRack(visita, String(msg.rack || ''));
      else if (msg.type === 'socioElegirTapete') elegirSocioTapete(visita, String(msg.tapete || ''));
      else sendPulla(visita);
      return;
    }
    if (msg.type === 'mergePreview' || msg.type === 'mergeAccounts') {
      // Unificar cuentas por código secreto, en dos pasos: revisar
      // qué se suma y confirmar. Intentos limitados por conexión,
      // como recuperar historial. Código falso no une nada.
      const resultType = msg.type === 'mergePreview' ? 'mergePreviewResult' : 'mergeResult';
      const now = Date.now();
      ws._mergeAttempts = (ws._mergeAttempts || []).filter((t) => now - t < 600000);
      if (ws._mergeAttempts.length >= 8) {
        ws.send(JSON.stringify({ type: resultType, ok: false, message: i18nMsg('k1054') }));
        return;
      }
      ws._mergeAttempts.push(now);
      const visita = { name: censor(msg.name || '').trim().slice(0, 20), bot: false, ws, avatar: validAvatar(msg.avatar) };
      const current = attachWallet(visita, msg);
      registerPresence(ws, msg, me || visita, room);
      if (!current) {
        ws.send(JSON.stringify({ type: resultType, ok: false, message: i18nMsg('k1055') }));
        return;
      }
      ensureMerged(current);
      if (current.mergedIntoPid) {
        ws.send(JSON.stringify({ type: resultType, ok: false, message: i18nMsg('k1056',{p0:((current.mergedIntoName || i18nMsg('k1139')))}) }));
        return;
      }
      const sourceRaw = walletByPlayerCode(msg.code);
      if (!sourceRaw) {
        ws.send(JSON.stringify({ type: resultType, ok: false, message: i18nMsg('k1057') }));
        return;
      }
      const source = resolveMergedWallet(sourceRaw);
      if (sourceRaw.pid === current.pid || source.pid === current.pid || current.mergedFromPids.includes(sourceRaw.pid)) {
        ws.send(JSON.stringify({ type: resultType, ok: false, already: true, message: i18nMsg('k1058',{p0:(current.name)}) }));
        return;
      }
      if (source.mergedIntoPid && source === sourceRaw) {
        ws.send(JSON.stringify({ type: resultType, ok: false, message: i18nMsg('k1059',{p0:((source.mergedIntoName || i18nMsg('k1139')))}) }));
        return;
      }
      if (msg.type === 'mergePreview') {
        ws.send(JSON.stringify({
          type: resultType, ok: true,
          current: mergeSummary(current), source: mergeSummary(source),
          message: i18nMsg('k1060'),
        }));
        return;
      }
      const sourceName = source.name;
      mergeWallets(current, source, msg.newName);
      // Presencias al día con el nombre unido, y el aparato de la
      // cuenta origen pasa a la unida sin resucitar datos.
      for (const entry of presence.values()) {
        if (entry.pid === current.pid || entry.pid === source.pid) {
          entry.pid = current.pid; entry.name = current.name;
        }
      }
      const sourceEntry = presence.get('pid:' + source.pid);
      if (sourceEntry && sourceEntry.ws !== ws) {
        sendToPresence(sourceEntry, { type: 'mergeNotice', text: i18nMsg('k1061',{p0:(sourceName),p1:(current.name)}) });
        sendToPresence(sourceEntry, pullaPayload(current));
      }
      ws.send(JSON.stringify({
        type: resultType, ok: true, name: current.name, summary: mergeSummary(current),
        message: i18nMsg('k1062',{p0:(current.name)}),
      }));
      sendPulla(visita);
      broadcastPresence(true);
      return;
    }
    if (msg.type === 'socioAvisoVisto') {
      // Aviso de agradecimiento Socio Fundador visto: se marca en
      // la cartera (y su respaldo) pa' que no salga otra vez, ni
      // en otro aparato con su código de jugador.
      const visita = { name: censor(msg.name || '').trim().slice(0, 20), bot: false, ws, avatar: validAvatar(msg.avatar) };
      const myWallet = attachWallet(visita, msg);
      if (myWallet) { const g = ensureSocio(myWallet); myWallet.socioAvisoVisto = true; if (g) g.avisoEleccionVisto = true; myWallet.updatedAt = pullaNow(); saveWalletsSoon(); }
      sendPulla(visita);
      return;
    }

    if (['mailSend', 'mailRead', 'mailReadAll', 'mailDelete', 'generalChatSend', 'privateChatSend', 'privateRead'].includes(msg.type)) {
      // Correo interno y chat de la sala general: misma identidad
      // de cartera, sin salir del juego y sin email externo.
      const visita = { name: censor(msg.name || '').trim().slice(0, 20), bot: false, ws, avatar: validAvatar(msg.avatar) };
      const myWallet = attachWallet(visita, msg);
      registerPresence(ws, msg, me || visita, room);
      if (!myWallet) return;
      if (msg.type === 'mailSend') {
        const res = sendInternalMail(myWallet, msg);
        ws.send(JSON.stringify({ type: 'mailResult', ok: !!res.ok, text: res.message }));
        sendPulla(visita);
      } else if (msg.type === 'privateChatSend') {
        const res = sendPrivateChat(myWallet, msg.targetId, msg.text);
        if (!res.ok && res.message) ws.send(JSON.stringify({ type: 'generalChatNotice', text: res.message }));
        sendPulla(visita);
      } else if (msg.type === 'privateRead') {
        markPrivateRead(myWallet, sanitizePublicId(msg.withId));
        sendPulla(visita);
      } else if (msg.type === 'generalChatSend') {
        const res = sendGeneralChat(myWallet, msg.text);
        if (!res.ok && res.message) ws.send(JSON.stringify({ type: 'generalChatNotice', text: res.message }));
      } else {
        if (msg.type === 'mailRead') markMailRead(myWallet, msg.id, false);
        else if (msg.type === 'mailReadAll') markMailRead(myWallet, null, true);
        else deleteMail(myWallet, msg.id);
        sendPulla(visita);
      }
      return;
    }
    if (['friendRequest', 'friendReply', 'friendRemove', 'friendUnblock'].includes(msg.type)) {
      // Amistades desde la sala general (conectados, ranking, cara
      // a cara y Mis amigos): misma identidad de cartera de
      // siempre, sin entrar en ninguna sala.
      const visita = { name: censor(msg.name || '').trim().slice(0, 20), bot: false, ws, avatar: validAvatar(msg.avatar) };
      const myWallet = attachWallet(visita, msg);
      registerPresence(ws, msg, me || visita, room);
      if (!myWallet) { ws.send(JSON.stringify({ type: 'friendNotice', text: i18nMsg('k1063') })); return; }
      if (msg.type === 'friendRequest') requestFriend(myWallet, msg.targetId);
      else if (msg.type === 'friendReply') replyFriend(myWallet, msg.targetId, !!msg.accept);
      else if (msg.type === 'friendRemove') removeFriend(myWallet, msg.targetId);
      else unblockFriend(myWallet, msg.targetId);
      return;
    }
    if (msg.type === 'challenge' || msg.type === 'challengeReply') {
      const entry = registerPresence(ws, msg, me, room);
      if (msg.type === 'challenge') createDirectChallenge(entry, msg.targetId, msg.settings);
      else replyDirectChallenge(entry, msg.id, !!msg.accept);
      return;
    }
    if (msg.type === 'randomChallenge' || msg.type === 'randomChallengeCancel') {
      // Nueva partida (Renier, 2026-12-31): tu reto sale aleatorio
      // a un jugador libre y, si no acepta, sigue a otros hasta
      // que alguien acepte. Cancelar apaga la búsqueda y retira
      // el reto que estuviera esperando respuesta.
      const entry = registerPresence(ws, msg, me, room);
      if (msg.type === 'randomChallenge') startRandomChallenge(entry, msg.settings);
      else { cancelRandomChallenge(entry.key, true); broadcastPresence(true); }
      return;
    }
    if (msg.type === 'partnerReply') {
      // Respuesta del invitado a ser compañero: está libre en la
      // sala general, sin sala propia todavía.
      const entry = registerPresence(ws, msg, me, room);
      replyPartnerInvite(entry, msg.id, !!msg.accept);
      return;
    }
    if (msg.type === 'watchPublic') {
      // Entrar a ver una partida en curso (Renier, 2026-12-28): salas
      // que nacieron como reto libre público o Mesa de los Campeones
      // (aunque no sea reto libre) y están jugando.
      // El espectador entra sin asiento: ve la cadena y los dorsos
      // con las fichas restantes, nunca manos ajenas, y sale cuando
      // quiera sin que cuente abandono. En la mesa sale el aviso
      // discreto «👁️ X está mirando».
      const targetRoom = [...rooms.values()].find((r) => r.publicId === String(msg.challengeId || ''));
      if (!targetRoom || !(targetRoom.settings.publicChallenge || targetRoom.settings.campeones)) {
        ws.send(JSON.stringify({ type: 'error', message: i18nMsg('k1064') }));
        broadcastPresence(true);
        return;
      }
      if (targetRoom.phase === 'lobby') {
        ws.send(JSON.stringify({ type: 'error', message: i18nMsg('k1065') }));
        broadcastPresence(true);
        return;
      }
      if (!ACTIVE_PHASES.includes(targetRoom.phase)) {
        ws.send(JSON.stringify({ type: 'error', message: i18nMsg('k1066') }));
        broadcastPresence(true);
        return;
      }
      const name = censor(msg.name || '').trim().slice(0, 20);
      if (!name) { ws.send(JSON.stringify({ type: 'error', message: i18nMsg('k1067') })); return; }
      room = targetRoom;
      const existing = existingPlayerInRoom(room, msg);
      if (existing) {
        const oldWs = existing.ws;
        me = existing; me.ws = ws; me.connected = true; if (msg.token) me.token = msg.token; if (msg.name) me.name = censor(msg.name).trim().slice(0, 20) || me.name;
        if (oldWs && oldWs !== ws) { try { oldWs.close(); } catch (e) { /* ya cerrado */ } }
        if (msg.avatar !== undefined) me.avatar = validAvatar(msg.avatar);
        if (!me.pid) attachWallet(me, msg);
        if (me.seat === null || me.seat === undefined) me.watching = true;
        registerPresence(ws, msg, me, room);
        send(me, { type: 'joined', code: room.code, token: me.token, id: me.id, rejoined: true, watching: !!me.watching });
        sendPulla(me);
        pushState(room);
        return;
      }
      if (spectatorsOf(room).length >= SPECTATOR_MAX) {
        ws.send(JSON.stringify({ type: 'error', message: i18nMsg('k1068') }));
        room = null;
        return;
      }
      me = { id: 'p' + nextPlayerId++, name, token: msg.token || ('t' + Math.random().toString(36).slice(2)), seat: null, watching: true, connected: true, ws, bot: false, blocked: new Set(), muted: false, avatar: validAvatar(msg.avatar) };
      attachWallet(me, msg);
      room.players.set(me.id, me);
      registerPresence(ws, msg, me, room);
      send(me, { type: 'joined', code: room.code, token: me.token, id: me.id, watching: true });
      sendPulla(me);
      pushState(room);
      return;
    }
    if (msg.type === 'create') {
      me = { id: 'p' + nextPlayerId++, name: (typeof msg.name === 'string' && censor(msg.name).trim() ? censor(msg.name).slice(0, 20) : i18nMsg('k0009')), token: msg.token || ('t' + Math.random().toString(36).slice(2)), seat: 0, connected: true, ws, bot: false, blocked: new Set(), muted: false, avatar: validAvatar(msg.avatar) };
      attachWallet(me, msg);
      room = newRoom(me);
      room.settings.publicChallenge = !!msg.publicChallenge;
      room.players.set(me.id, me);
      registerPresence(ws, msg, me, room);
      send(me, { type: 'joined', code: room.code, token: me.token, id: me.id });
      sendPulla(me);
      pushState(room);
      return;
    }
    if (msg.type === 'join' || msg.type === 'joinPublic') {
      room = msg.type === 'joinPublic'
        ? [...rooms.values()].find((r) => r.publicId === String(msg.challengeId || ''))
        : rooms.get(String(msg.code || '').toUpperCase());
      if (!room) {
        ws.send(JSON.stringify({ type: 'error', code: msg.type === 'joinPublic' ? 'reto-no-espera' : 'sala-no-existe', message: msg.type === 'joinPublic' ? i18nMsg('k1069') : i18nMsg('k1070') }));
        // Sala guardada muerta tras una subida (Renier, 2026-12-30:
        // a su hija no le llegó el correo): la app se reincorpora
        // sola a esa sala, falla en silencio y nunca pedía su
        // cartera, así que ni correo ni distintivo. Se le manda
        // igual su cartera con la bandeja, como en el hello.
        const visita = { name: censor(msg.name || '').trim().slice(0, 20), bot: false, ws, avatar: validAvatar(msg.avatar) };
        attachWallet(visita, msg);
        registerPresence(ws, msg, visita, null);
        sendPulla(visita);
        broadcastPresence(true); return;
      }
      const existing = existingPlayerInRoom(room, msg);
      if (msg.type === 'joinPublic' && !existing
        && (!room.settings.publicChallenge || room.phase !== 'lobby' || seatCapacity(room) - seatedPlayers(room).length <= 0)) {
        ws.send(JSON.stringify({ type: 'error', message: i18nMsg('k1069') }));
        broadcastPresence(true);
        return;
      }
      if (existing) {
        const oldWs = existing.ws;
        me = existing; me.ws = ws; me.connected = true; if (msg.token) me.token = msg.token; if (msg.name) me.name = censor(msg.name).trim().slice(0, 20) || me.name;
        if (oldWs && oldWs !== ws) { try { oldWs.close(); } catch (e) { /* ya cerrado */ } }
        if (msg.avatar !== undefined) me.avatar = validAvatar(msg.avatar);
        if (!me.pid) attachWallet(me, msg);
        else { const w = walletOf(me); if (w) { ensureStats(w); if (msg.avatar !== undefined) w.avatar = validAvatar(msg.avatar); } }
        // Reincorporación: vuelve a su asiento y a su mano tal cual
        // estaban; su cuenta de abandono se cancela.
        if (me.seat !== null && me.seat !== undefined) {
          clearAbandonWatch(room, me.seat);
          if (room.match && ACTIVE_PHASES.includes(room.phase)) room.match.lastEvent = { type: 'rejoin', seat: me.seat };
          if (room.phase === 'picking') schedulePick(room);
          if (room.phase === 'playing' && room.match && !room.match.idle) scheduleIdle(room);
        }
        registerPresence(ws, msg, me, room);
        send(me, { type: 'joined', code: room.code, token: me.token, id: me.id, rejoined: true });
        sendPulla(me);
        pushState(room);
        return;
      }
      me = { id: 'p' + nextPlayerId++, name: (typeof msg.name === 'string' && censor(msg.name).trim() ? censor(msg.name).slice(0, 20) : i18nMsg('k0009')), token: msg.token || ('t' + Math.random().toString(36).slice(2)), seat: null, connected: true, ws, bot: false, blocked: new Set(), muted: false, avatar: validAvatar(msg.avatar) };
      attachWallet(me, msg);
      // Asiento libre si la partida no empezó. Sin elegir
      // compañero, el emparejamiento sigue como hasta ahora:
      // se sienta quien entre, en el primer asiento libre que
      // no esté reservado pa' un compañero invitado esperando.
      if (room.phase === 'lobby') {
        const n = seatCapacity(room);
        for (let s = 0; s < n; s++) if (!playerAtSeat(room, s) && !pendingPartnerForSeat(room.code, s)) { me.seat = s; break; }
      }
      if (me.seat === null || me.seat === undefined) me.watching = true;
      room.players.set(me.id, me);
      registerPresence(ws, msg, me, room);
      send(me, { type: 'joined', code: room.code, token: me.token, id: me.id, watching: !!me.watching });
      sendPulla(me);
      pushState(room);
      tasajoCountdownCheck(room);
      return;
    }
    if (!me || !room) return;
    room.lastActivity = Date.now();
    const isHost = me.id === room.hostId;
    switch (msg.type) {
      case 'settings':
        if (!isHost || room.phase !== 'lobby') break;
        room.settings.mode = ['parejas', '1v1', 'solo', 'tasajo', 'quincena', 'longana'].includes(msg.mode) ? msg.mode : room.settings.mode;
        if (room.settings.mode === 'quincena' || room.settings.mode === 'tasajo' || room.settings.mode === 'longana') room.settings.campeones = false;
        room.settings.target = room.settings.campeones ? 100
          : room.settings.mode === 'longana' ? 100
          : room.settings.mode === 'quincena' ? ([150, 200].includes(msg.target) ? msg.target : 150)
          : ([100, 150, 200].includes(msg.target) ? msg.target : room.settings.target);
        room.settings.pace = room.settings.mode === 'tasajo' ? 'expres' : room.settings.mode === 'quincena' ? 'minuto' : (msg.pace === 'expres' ? 'expres' : 'clasica');
        // «Sin máquinas» manda: con él activo los bots nunca rellenan.
        room.settings.sinMaquinas = msg.sinMaquinas !== undefined ? !!msg.sinMaquinas : !msg.fillBots;
        room.settings.fillBots = !!msg.fillBots && !room.settings.sinMaquinas;
        if ([2, 3, 4].includes(Number(msg.players))) room.settings.players = Number(msg.players);
        if (msg.campeones !== undefined && room.settings.mode !== 'quincena' && room.settings.mode !== 'tasajo' && room.settings.mode !== 'longana') { room.settings.campeones = !!msg.campeones; if (room.settings.campeones) room.settings.target = 100; }
        if (msg.publicChallenge !== undefined) room.settings.publicChallenge = !!msg.publicChallenge;
        // Serie: solo el anfitrión, en la sala de espera, y solo en
        // modos de tantos sin Mesa de los Campeones; si no, libre.
        if (msg.serie !== undefined) {
          const serieNueva = ['uno', 'mejor3'].includes(msg.serie)
            && room.settings.mode !== 'tasajo' && room.settings.mode !== 'quincena' && !room.settings.campeones
            ? msg.serie : 'libre';
          if (serieNueva !== room.settings.serie) { room.settings.serie = serieNueva; resetSeries(room); }
        }
        if (room.settings.mode === 'tasajo' || room.settings.mode === 'quincena' || room.settings.campeones) {
          if (room.settings.serie !== 'libre') { room.settings.serie = 'libre'; resetSeries(room); }
        }
        if (!room.settings.campeones && room.campeonesState) room.campeonesState.queue = [];
        if (!room.publicId) room.publicId = 'reto' + Math.random().toString(36).slice(2, 12);
        // Si la sala deja de ser Dos Pa' Dos, la invitación de
        // compañero ya no tiene sentido: caduca limpia.
        if (room.settings.mode !== 'parejas') cancelPartnerInvitesForRoom(room, i18nMsg('k1071'));
        // Reasignar asientos si cambió el tamaño de la mesa.
        { const n = seatCapacity(room);
          for (const p of room.players.values()) if (!p.bot && p.seat !== null && p.seat >= n) { p.seat = null; p.watching = true; } }
        pushState(room);
        tasajoCountdownCheck(room);
        break;
      case 'chooseSeat': {
        if (room.phase !== 'lobby') break;
        const seat = Number(msg.seat);
        if (!Number.isInteger(seat) || seat < 0 || seat >= seatCapacity(room)) break;
        const occupant = playerAtSeat(room, seat);
        if (occupant && occupant.id !== me.id && !occupant.bot) break;
        // Asiento reservado pa' un compañero invitado: no se roba.
        const reserva = pendingPartnerForSeat(room.code, seat);
        if (reserva && reserva.fromPlayerId !== me.id) {
          send(me, { type: 'partnerNotice', text: i18nMsg('k1072',{p0:(reserva.toName),p1:(reserva.fromName)}) });
          break;
        }
        if (occupant && occupant.bot) room.players.delete(occupant.id);
        // Si yo tenía una invitación esperando y me cambio de
        // asiento, caduca: mi compañero iba enfrente de donde estaba.
        for (const inv of [...pendingPartnerInvites.values()]) {
          if (inv.roomCode === room.code && inv.fromPlayerId === me.id && seat !== inv.fromSeat) {
            finishPartnerInvite(inv, {
              from: i18nMsg('k1073',{p0:(inv.toName)}),
              to: i18nMsg('k0927',{p0:(inv.fromName)}),
            }, { noPush: true });
          }
        }
        me.seat = seat; me.watching = false;
        pushState(room);
        tasajoCountdownCheck(room);
        break;
      }
      case 'invitePartner': {
        const entry = registerPresence(ws, msg, me, room);
        createPartnerInvite(entry, room, me, msg.targetId);
        break;
      }
      case 'start': {
        if (!isHost) break;
        // Al empezar, cualquier invitación de compañero esperando
        // caduca: la mesa arranca con los sentados (y máquinas si
        // el anfitrión rellenó), como hasta ahora.
        cancelPartnerInvitesForRoom(room, i18nMsg('k1074'));
        const r = startMatch(room);
        if (r.waiting) send(me, { type: 'waiting', missing: r.missing });
        else if (r.error) send(me, { type: 'error', message: r.error });
        break;
      }
      case 'play': {
        if (me.seat === null || me.seat === undefined) break;
        const m = room.match;
        const idx = m && Array.isArray(m.hands[me.seat]) ? m.hands[me.seat].findIndex((t) => G.tileId(t) === msg.tileId) : -1;
        if (idx >= 0) playTile(room, me.seat, idx, msg.end);
        break;
      }
      case 'pass': if (me.seat !== null && me.seat !== undefined) passTurn(room, me.seat); break;
      case 'draw': if (me.seat !== null && me.seat !== undefined) tasajoDraw(room, me.seat, Number(msg.index)); break;
      case 'steal': if (me.seat !== null && me.seat !== undefined) tasajoSteal(room, me.seat, Number(msg.index)); break;
      case 'salidaPick': if (me.seat !== null && me.seat !== undefined) tasajoSalidaPick(room, me.seat, Number(msg.index)); break;
      case 'pick': if (me.seat !== null && me.seat !== undefined) queuePicks(room, me.seat, [Number(msg.index)]); break;
      case 'pickBatch': if (me.seat !== null && me.seat !== undefined) queuePicks(room, me.seat, Array.isArray(msg.indices) ? msg.indices.slice(0, 55) : []); break;
      case 'swap': if (me.seat !== null && me.seat !== undefined && doSwap(room, me.seat)) { pushState(room); scheduleTurn(room); } break;
      case 'saleTu': {
        const m = room.match;
        if (m && m.saleTu && m.saleTu.chooserSeat === me.seat && m.saleTu.options.includes(Number(msg.seat))) resolveSaleTu(room, Number(msg.seat));
        break;
      }
      case 'rematch': {
        // Proponer revancha: el otro (o los otros, en mesa de 4)
        // reciben la propuesta y deciden; no arranca solo.
        proposeRematch(room, me);
        break;
      }
      case 'rematchAccept': {
        acceptRematch(room, me);
        break;
      }
      case 'campeonesQueue': {
        // Cola de retadores de la Mesa de los Campeones: quien está
        // en la grada se apunta y entra en orden cuando un asiento
        // quede libre (los perdedores salen a la grada y pueden
        // volver a apuntarse al final).
        if (!room.settings.campeones || me.bot) break;
        const st = campeonesState(room);
        if (msg.join) {
          if (me.seat !== null && me.seat !== undefined) break;
          if (!st.queue.includes(me.id)) st.queue.push(me.id);
          seatCampeonesChallengers(room);
        } else {
          st.queue = st.queue.filter((id) => id !== me.id);
        }
        pushState(room);
        break;
      }
      case 'campeonesReaction': {
        // Espectadores en directo: reacciones y aplausos de la
        // grada, solo lista blanca, solo sin asiento y con
        // antispam; sale a toda la mesa como letrero y queda en
        // el chat (reportable/bloqueable como un mensaje).
        const texto = CAMPEONES_REACCIONES[String(msg.reaccion || '')];
        if (!room.settings.campeones || !texto || me.bot) break;
        if (me.seat !== null && me.seat !== undefined) break;
        if (me.muted) { send(me, { type: 'chatNotice', text: i18nMsg('k1075') }); break; }
        const now = Date.now();
        if (me.lastCampeonesReactionAt && now - me.lastCampeonesReactionAt < 2000) break;
        me.lastCampeonesReactionAt = now;
        const gradaMsg = { type: 'chat', id: room.nextChatId++, fromId: me.id, name: me.name, text: texto, reaccion: 'grada-' + String(msg.reaccion), seat: null, at: now };
        for (const p of room.players.values()) {
          if (p.bot) continue;
          if (p.blocked && p.blocked.has(me.id)) continue;
          send(p, gradaMsg);
        }
        break;
      }
      case 'campeonesFavorite': {
        if (!room.settings.campeones || me.bot) break;
        const w = walletOf(me);
        const id = String(msg.id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
        if (!w || !id || !campeonesArchive.some((e) => e.id === id)) break;
        const favs = ensureCampeonesFavoritas(w);
        w.campeonesFavoritas = favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id].slice(-30);
        w.updatedAt = pullaNow();
        saveWalletsSoon();
        sendPulla(me);
        pushState(room);
        break;
      }
      case 'campeonesReplay': {
        if (!room.settings.campeones || me.bot) break;
        const entry = campeonesArchive.find((e) => e.id === String(msg.id || ''));
        if (!entry || !entry.replay) { send(me, { type: 'chatNotice', text: i18nMsg('k1076') }); break; }
        send(me, { type: 'campeonesReplay', id: entry.id, replay: entry.replay });
        break;
      }
      case 'chat': {
        const text = QUICK_CHAT_KEYS.includes(msg.quickKey) ? i18nMsg(msg.quickKey) : censor(msg.text);
        if (typeof text === 'string' && !text.trim()) break;
        if (me.muted) { send(me, { type: 'chatNotice', text: i18nMsg('k1075') }); break; }
        const chatMsg = { type: 'chat', id: room.nextChatId++, fromId: me.id, name: me.name, text, seat: me.seat, at: Date.now() };
        // Cada quien recibe el chat salvo de las personas que haya bloqueado.
        for (const p of room.players.values()) {
          if (p.bot) continue;
          if (p.blocked && p.blocked.has(me.id)) continue;
          send(p, chatMsg);
        }
        break;
      }
      case 'sticker': {
        const sticker = String(msg.sticker || '');
        if (!Object.prototype.hasOwnProperty.call(STICKERS, sticker)) break;
        const stickerTienda = STICKERS_TIENDA.find((t) => t.id === sticker);
        if (stickerTienda && !stickersEfectivos(walletOf(me)).includes(sticker)) { send(me, { type: 'chatNotice', text: i18nMsg('k1490',{p0:(stickerTienda.price)}) }); break; }
        if (me.muted) { send(me, { type: 'chatNotice', text: i18nMsg('k1075') }); break; }
        const now = Date.now();
        if (me.lastStickerAt && now - me.lastStickerAt < 2000) break; // antispam: 1 cada 2 s
        me.lastStickerAt = now;
        const stickerMsg = { type: 'chat', id: room.nextChatId++, fromId: me.id, name: me.name, text: i18nMsg('k1077',{p0:(STICKERS[sticker])}), sticker, seat: me.seat, at: now };
        for (const p of room.players.values()) {
          if (p.bot) continue;
          if (p.blocked && p.blocked.has(me.id)) continue;
          send(p, stickerMsg);
        }
        break;
      }
      case 'reaccion': {
        // Desahogo del perdedor: solo ids de la lista blanca y solo
        // si aplican a su caso; sale a toda la mesa como letrero y
        // queda en el chat (reportable/bloqueable como un mensaje).
        const reaccion = String(msg.reaccion || '');
        const esPerdedor = Object.prototype.hasOwnProperty.call(REACCIONES_PERDEDOR, reaccion);
        const esMesa = Object.prototype.hasOwnProperty.call(REACCIONES_MESA, reaccion);
        const esFinal = Object.prototype.hasOwnProperty.call(REACCIONES_FINAL, reaccion);
        if (!esPerdedor && !esMesa && !esFinal) break;
        if (esPerdedor && !reaccionesPerdedor(room, me.seat).includes(reaccion)) break;
        if (esMesa && !reaccionesMesa(room, me.seat).includes(reaccion)) break;
        if (esFinal && !reaccionesFinal(room, me.seat).includes(reaccion)) break;
        if (esFinal && reaccion in FRASES_PREMIUM && !frasesPremiumEfectivas(walletOf(me)).includes(reaccion)) { send(me, { type: 'chatNotice', text: i18nMsg('k1078',{p0:(FRASES_PREMIUM[reaccion])}) }); break; }
        if (me.muted) { send(me, { type: 'chatNotice', text: i18nMsg('k1075') }); break; }
        const now = Date.now();
        if (me.lastReaccionAt && now - me.lastReaccionAt < 3000) break; // antispam: 1 cada 3 s
        me.lastReaccionAt = now;
        const reaccionMsg = { type: 'chat', id: room.nextChatId++, fromId: me.id, name: me.name, text: esFinal ? REACCIONES_FINAL[reaccion].text : esPerdedor ? REACCIONES_PERDEDOR[reaccion] : REACCIONES_MESA[reaccion], reaccion, seat: me.seat, at: now };
        for (const p of room.players.values()) {
          if (p.bot) continue;
          if (p.blocked && p.blocked.has(me.id)) continue;
          send(p, reaccionMsg);
        }
        break;
      }
      case 'report': {
        // Reporte de un mensaje o de un jugador: se guarda en la sala y, si
        // dos personas distintas reportan al mismo jugador, su chat se
        // silencia en esta sala (acción de moderación automática).
        const target = room.players.get(String(msg.targetId || ''));
        if (!target || target.bot || target.id === me.id) break;
        const reason = ['insulto', 'acoso', 'sexual', 'spam', 'otro'].includes(msg.reason) ? msg.reason : 'otro';
        room.reports.push({ by: me.id, byName: me.name, targetId: target.id, targetName: target.name, chatId: Number(msg.chatId) || null, text: censor(msg.text || '').slice(0, 300), reason, at: Date.now() });
        if (room.reports.length > 200) room.reports.splice(0, room.reports.length - 200);
        send(me, { type: 'chatNotice', text: i18nMsg('k1079') });
        const distinctReporters = new Set(room.reports.filter((r) => r.targetId === target.id).map((r) => r.by));
        if (distinctReporters.size >= 2 && !target.muted) {
          target.muted = true;
          send(target, { type: 'chatNotice', text: i18nMsg('k1080') });
          const host = room.players.get(room.hostId);
          if (host && host.id !== target.id) send(host, { type: 'chatNotice', text: i18nMsg('k1081',{p0:(target.name)}) });
        }
        break;
      }
      case 'block': {
        const target = room.players.get(String(msg.targetId || ''));
        if (!target || target.id === me.id) break;
        if (!me.blocked) me.blocked = new Set();
        if (msg.unblock) me.blocked.delete(target.id); else me.blocked.add(target.id);
        // El bloqueo también queda en la cartera (amistades): quien
        // está bloqueado no puede pedirte amistad ni recibir la
        // tuya, y si eran amigos la amistad se corta. Desbloquear
        // en la mesa o en Mis amigos lo levanta; la amistad no
        // vuelve sola, hay que pedirla otra vez.
        const myWallet = walletOf(me);
        const targetWallet = !target.bot && target.pid ? wallets.get(target.pid) : null;
        if (myWallet && targetWallet) {
          ensureFriends(myWallet); ensureFriends(targetWallet);
          if (msg.unblock) {
            myWallet.blockedFriends = withoutFriendEntry(myWallet.blockedFriends, targetWallet.pid, ensurePublicId(targetWallet));
          } else {
            myWallet.blockedFriends = [...withoutFriendEntry(myWallet.blockedFriends, targetWallet.pid, ensurePublicId(targetWallet)),
              { pid: targetWallet.pid, id: ensurePublicId(targetWallet), name: targetWallet.name, at: Date.now() }].slice(-FRIENDS_MAX);
            removeFriendPair(myWallet, targetWallet, false);
          }
          saveWalletsSoon();
          sendPulla(me);
          sendPullaToWallet(targetWallet);
          broadcastPresence(true);
        }
        send(me, { type: 'chatNotice', text: msg.unblock ? ('Desbloqueaste a ' + target.name + '.') : (i18nCat(i18nCat('Bloqueaste a ', target.name), i18nMsg('k1082'))) });
        break;
      }
      case 'avatar': {
        // Cambiar o quitar mi foto estando en la sala: se valida igual
        // que al entrar y la mesa la ve al momento.
        me.avatar = validAvatar(msg.avatar);
        { const entry = presenceEntryForWs(ws); if (entry) entry.avatar = me.avatar; }
        { const w = walletOf(me); if (w) { w.avatar = me.avatar; saveWalletsSoon(); } }
        pushState(room);
        break;
      }
      case 'claimDaily': claimDaily(me); break;
      case 'buyRack': buyRack(me, String(msg.rack || '')); pushState(room); break;
      case 'buyPhrase': buyPhrase(me, String(msg.phrase || '')); pushState(room); break;
      case 'buySticker': buySticker(me, String(msg.sticker || '')); pushState(room); break;
      case 'buyTapete': buyTapete(me, String(msg.tapete || '')); pushState(room); break;
      case 'socioElegirTapete': elegirSocioTapete(me, String(msg.tapete || '')); pushState(room); break;
      case 'buyMarco': buyMarco(me, String(msg.marco || '')); pushState(room); break;
      case 'selectMarco': selectMarco(me, String(msg.marco || '')); pushState(room); break;
      case 'buyCosmetico': buyCosmetico(me,String(msg.kind||''),String(msg.id||'')); pushState(room); break;
      case 'selectCosmetico': selectCosmetico(me,String(msg.kind||''),String(msg.id||'')); pushState(room); break;
      case 'setTapete': {
        const tp = String(msg.tapete || '');
        me.tapete = tapetesEfectivos(walletOf(me)).includes(tp) ? tp : null;
        pushState(room); break;
      }
      case 'selectRack': selectRack(me, String(msg.rack || '')); pushState(room); break;
      case 'pullaRefresh': sendPulla(me); break;
      case 'abandon': {
        // Botón Abandonar (confirmado en el cliente): cuenta como
        // derrota; en individual queda fuera y los demás siguen.
        if (me.seat !== null && me.seat !== undefined) voluntaryAbandon(room, me.seat, 'abandono');
        break;
      }
      case 'cancelRequest': requestCancel(room, me); break;
      case 'cancelVote': voteCancel(room, me, !!msg.accept); break;
      case 'cancelRoom': {
        // Antes de empezar: si cancela quien creó la sala, los demás
        // reciben aviso y vuelven a la sala general.
        if (room.phase !== 'lobby' || !isHost) break;
        broadcast(room, { type: 'roomClosed', byName: me.name });
        const roomToDelete = room;
        for (const p of roomToDelete.players.values()) {
          if (p.ws && p.ws._setDominoContext) p.ws._setDominoContext(null, null);
          if (p.ws) clearPresenceRoom(p.ws);
        }
        deleteRoom(roomToDelete);
        me = null; room = null;
        break;
      }
      case 'leave': {
        // Salir en mitad de una partida cuenta como abandono: su
        // asiento se guarda 20 s por si fue sin querer y vuelve; si
        // no vuelve, la victoria es de quien sigue sentado.
        if (room.match && ACTIVE_PHASES.includes(room.phase) && me.seat !== null && me.seat !== undefined && !me.tasajoFree && !isAbandonedSeat(room, me.seat)) {
          me.connected = false; me.ws = null;
          startAbandonWatch(room, me.seat);
          clearPresenceRoom(ws);
          me = null; room = null;
          broadcastPresence(true);
          break;
        }
        const leaver = me;
        room.players.delete(me.id);
        if (room.hostId === me.id) {
          const next = [...room.players.values()].find((p) => !p.bot && !p.watching);
          if (next) room.hostId = next.id;
        }
        // Si ya no queda ningún humano, la sala se cierra (las
        // máquinas solas no sostienen una mesa).
        clearPresenceRoom(ws);
        if (![...room.players.values()].some((p) => !p.bot && !p.watching)) { deleteRoom(room); me = null; room = null; break; }
        // Irse a Nueva partida/Sala general con una propuesta de
        // revancha esperando es decidir que no: cuenta pa' los demás.
        if (room.phase === 'matchEnd') rematchPlayerLeft(room, leaver);
        pushState(room);
        me = null; room = null;
        broadcastPresence(true);
        break;
      }
    }
   } catch (e) { console.error('mensaje:', e); }
  });
  ws.on('close', () => {
    // Cierre tardío de un socket ya sustituido: no tocar al jugador,
    // que ya volvió por el socket nuevo.
    if (me && me.ws && me.ws !== ws) return;
    if (!me || !room) { broadcastPresence(true); return; }
    if (me.watching && (me.seat === null || me.seat === undefined)) {
      // El espectador que se desconecta sale de la grada: no ocupa
      // sitio ni bloquea la mesa, y puede volver a entrar a mirar.
      const roomWatch = room;
      roomWatch.players.delete(me.id);
      clearPresenceRoom(ws);
      if (![...roomWatch.players.values()].some((p) => !p.bot && !p.watching)) { deleteRoom(roomWatch); return; }
      pushState(roomWatch);
      broadcastPresence(true);
      return;
    }
    me.connected = false; me.ws = null;
    // Quien ya ganó su puesto en Carga Tasajo está fuera de la
    // partida: si se desconecta, sale de la sala y no la bloquea.
    if (me.tasajoFree) {
      room.players.delete(me.id);
      if (room.hostId === me.id) {
        const next = [...room.players.values()].find((p) => !p.bot && !p.watching);
        if (next) room.hostId = next.id;
      }
      if (![...room.players.values()].some((p) => !p.bot)) { deleteRoom(room); return; }
      pushState(room);
      return;
    }
    // En partida, desconectarse arranca su cuenta de 20 s para
    // volver a su asiento; si no vuelve, gana quien sigue sentado.
    if (me.seat !== null && me.seat !== undefined) startAbandonWatch(room, me.seat);
    pushState(room);
  });
});

// Limpieza de salas inactivas (30 min) y asientos de desconectados en lobby.
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (now - room.lastActivity > 30 * 60 * 1000) { deleteRoom(room); continue; }
    if (room.phase === 'lobby') {
      let changed = false;
      for (const p of [...room.players.values()]) {
        if (!p.bot && !p.connected && now - room.lastActivity > 5 * 60 * 1000) { room.players.delete(p.id); changed = true; }
      }
      if (changed) broadcastPresence(true);
    }
  }
}, 60000);

if (require.main === module) {
  server.listen(PORT, () => console.log('Dominó cubano multijugador en http://localhost:' + PORT));
}
module.exports = { connectedSnapshot, openChallengesSnapshot, liveMatchesSnapshot, spectatorsOf, isMatchParticipant, SPECTATOR_MAX, presence, pendingChallenges, randomChallengeSearches, startRandomChallenge, cancelRandomChallenge, advanceRandomChallenge, normalizeChallengeSettings, pendingPartnerInvites, partnerSeatOf, SIGN_MS, startTone, pickStartReply, maybeAnnounceStartJoke, SIGN_LONG_MS, END_SIGN_MS, NUMBER_SIGN_MS, qNewBoard, qSum, qScoreForSum, qLegalMoves, qApply, qBlocked, lNewBoard, lLegalMoves, lApply, lBlocked, lCenterValues, lArmHeads, BOT_NAMES, BUILD, chooseAutoMove, watchdogRoom, forceTurn, triggerPlayJokes, recordMatchStats, rankingTable, generalStatsTable, versusTable, attachWallet, wallets, voluntaryAbandon, requestCancel, voteCancel, finalKindFor, pickFinalPhraseIndex, resetFinalPhraseDecks, FINAL_PHRASE_COUNTS, drawPhrase, drawPhraseIndex, drawCierrePhraseIndex, CIERRE_PHRASE_COUNT, resetPhraseDecks, phraseDecks, FRASES_FILE, savePhraseDecksSoon, NUMBER_LEVELS, RESP_A, RESP_B, RESP_C, serieInfo, serieMode, resetSeries, proposeRematch, acceptRematch, rematchProposalPayload, rematchPlayerLeft, rematchHumans, startMatch, endMatch, newRoom, normalizePlayerCode, ensurePlayerCode, walletByPlayerCode, sanitizeRecentResults, ensureRecentResults, sanitizeReplay, REACCIONES_PERDEDOR, PELITO_MAX, reaccionesPerdedor, REACCIONES_MESA, REACCIONES_FINAL, reaccionesFinal, FRASES_PREMIUM, frasesPremiumOwned, buyPhrase, STICKERS_TIENDA, stickersOwned, stickersEfectivos, buySticker, TAPETES_PREMIUM, tapetesOwned, buyTapete, MARCOS_AVATAR, marcosOwned, buyMarco, selectMarco, marcoEquipado, FICHAS_ESPECIALES, INSIGNIAS_JUGADOR, PLACAS_NOMBRE, cosmeticosOwned, cosmeticosEfectivos, cosmeticoEquipado, buyCosmetico, selectCosmetico, esFundador, frasesPremiumEfectivas, tapetesEfectivos, marcosEfectivos, MANO_MALISIMA_MAX_CADENA, GORDA_MIN_TANTOS, reaccionesMesa, ensurePublicId, walletByPublicId, sanitizePublicId, ensureFriends, sanitizeFriendEntries, friendStateFor, friendsPayload, requestFriend, replyFriend, removeFriend, reconcileFriends, ensureMerged, mergeSummary, mergeWallets, resolveMergedWallet, SOCIOS_FUNDADORES, SOCIO_TAPETES_REGALO, SOCIO_TAPETE_PROVISIONAL, SOCIO_PULLAS_REGALO, SOCIO_SOPORTES_REGALO, PULLA_RACKS, racksOwned, racksEfectivos, rackEquipado, buyRack, selectRack, CAMPEONES_FRASE, CAMPEONES_REACCIONES, campeonesPayload, campeonesQueue, campeonesReyes, recordCampeonesWin, seatCampeonesChallengers, campeonesHistorial: () => campeonesHistory.slice(), campeonesArchivo: () => campeonesArchive.slice(), campeonesJugadaDelDia, archiveCampeonesMatch, ensureCampeonesFavoritas, socioFundadorDe, esSocioFundador, ensureSocio, ensureSocioFundador, socioRegaloPayload, elegirSocioTapete, sendInternalMail, inboxFor, mailPayload, markMailRead, deleteMail, sanitizeInbox, mergeCorreoGeneralFromBackup, sendGeneralChat, sendPrivateChat, markPrivateRead, privatePayload, commPeople, generalChatList: () => generalChat.slice(), correoGeneralList: () => correoGeneral.slice(), esTapeteEdicionTester, tapetesComprados, pullaPayload };
