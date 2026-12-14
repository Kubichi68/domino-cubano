# Dominó Cubano Multijugador 🁢

Juego de dominó cubano de doble 9 en línea, con salas por código, para jugar
persona contra persona desde el navegador (móvil o PC), sin instalar nada.
Reglas de la mesa de Renier: partida a 150 (100/200), Por parejas, 1 contra 1
y Sólo pa' sólo, salida con el doble más alto, «sale tú», capicúa doble,
cierre y tranque, pollona con kikirikí, zapato con bota y taconeo, El Culillo,
cambio de 5+ dobles, Mesa de los Campeones a 100, chat con filtro y máquinas
para rellenar asientos.

## Publicarlo gratis en Render (5 minutos)

1. Crea una cuenta gratuita en [render.com](https://render.com) con tu correo
   (o entrando con Google).
2. Sube esta carpeta a GitHub:
   - Crea una cuenta gratuita en [github.com](https://github.com) si no tienes.
   - Pulsa **New repository**, nómbralo `domino-cubano-multijugador` y créalo.
   - En la página del repositorio pulsa **uploading an existing file** y
     arrastra todos los archivos de esta carpeta (menos `node_modules`).
3. En Render pulsa **New → Web Service** y elige tu repositorio.
4. Render detecta solo el `render.yaml`. Deja el plan **Free** y pulsa
   **Create Web Service**.
5. En unos minutos tendrás tu enlace, algo como
   `https://domino-cubano-multijugador.onrender.com`. Ese es el enlace para
   tu gente: lo compartes por WhatsApp o en la descripción de tus Shorts.

> **Aviso del plan gratuito:** si nadie entra durante un rato, el servicio se
> duerme y la primera visita tarda ~30-60 segundos en despertar. Después
> funciona normal. Es gratis para siempre con ese detalle.

## Alternativas gratuitas

- **Railway** ([railway.app](https://railway.app)): New Project → Deploy from
  GitHub repo. Detecta Node solo; comando de inicio `npm start`.
- **Vercel** no es ideal para este juego porque las conexiones en vivo
  (WebSocket) necesitan un servidor permanente; Render o Railway van mejor.

## Cómo se juega

1. Entras al enlace, escribes tu nombre y pulsas **Crear sala**.
2. Te da un código de 6 letras y un enlace: compártelos.
3. Tu gente entra con el código o el enlace, toca un asiento libre para
   sentarse (así eliges tu pareja en Por parejas).
4. El anfitrión elige modalidad, meta y ritmo, y pulsa **¡A jugar!**.
   Si faltan jugadores, las máquinas rellenan los asientos.
5. Si se te cierra la página, vuelve a entrar: recuperas tu asiento.

## Ejecutarlo en tu PC (para probarlo)

```
npm install
npm start
```

Y abre `http://localhost:3000`.

## Pruebas

```
npm test
```

Simula partidas completas en las tres modalidades con clientes reales y
comprueba las reglas (capicúa ×2, tranca 28 contra 52, pollona, culillo).

## Créditos de sonidos

- Kikirikí: grabación de Filo gèn' (Wikimedia Commons, CC BY-SA).
