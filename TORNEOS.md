# Torneos de fin de semana — Dominó Cubano de Renier

Decisión de Renier (2026-12-14): torneos cada sábado y domingo, con horarios
ajustados a los picos de conexión reales de la gente (se miden tras publicar
el multijugador).

## Formato propuesto
- **Sábado: Por parejas** — eliminatorias en Mesa de los Campeones a 100.
- **Domingo: Sólo pa' sólo** — 4 jugadores, pasa el ganador de cada mesa.
- Inscripción con un toque desde la sala; aviso en la sala y en la comunidad
  de YouTube de Mrkubichi antes de empezar.
- Título semanal: «Campeón de la semana» en el ranking por modalidad.
- Horarios: se fijan con los datos de conexión (picos Cuba / España / EE. UU.);
  dos franjas posibles si la audiencia se reparte entre zonas.

## Datos a medir tras el lanzamiento
- Horas de conexión por zona (registro anónimo de actividad en sala).
- Participación por modalidad y duración media de partida.
- Ajuste del calendario cada mes según los picos reales.

## Implementación (v2 del multijugador)
- Registro de actividad por hora en el servidor.
- Módulo de torneos: inscripción, emparejamientos, avance de rondas,
  anuncio del campeón y marcas en el ranking.
- Recordatorio automático en la sala 30 min antes.
