# NIGHTFALL: OXIRGI SIGNAL

4 kishilik haqiqiy online multiplayer 3D first-person horror survival o'yini.

## Texnologiyalar
- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Three.js WebGL PBR
- **Multiplayer Server**: Node.js + Express + `ws` WebSocket (authoritative room & Monster AI simulation)
- **Ovozli chat**: WebRTC Proximity Voice Chat + Walkie-Talkie rejimi (WebSocket signaling)
- **Audio**: 100% protsessual 3D Spatial Web Audio API (tashqi `.mp3` fayllarsiz)
- **Grafika**: Protsessual PBR teksturalar, `RoomEnvironment`, soyalar, tuman, `LOW / MEDIUM / HIGH / ULTRA` sozlamalar

## Ishga tushirish

```bash
npm install
npm run dev
```

Brauzerda oching: `http://localhost:3000`

## Production Build va Deploy

```bash
npm run build
npm start
```

Server avtomatik ravishda HTTP va WebSocket (`/ws`) ni bitta portda (`PORT` yoki `3000`) ishga tushiradi.
Loyihani to'liq ZIP sifatida yuklab olish uchun o'yin ichidagi **CREDITS** bo'limidagi tugmani bosing yoki `/api/download-project` manziliga kiring.
