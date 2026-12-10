// Entrypoint Serverless de Vercel para el backend Express de ISO-Guía 29110
// Compilado previamente por `npm --prefix backend run build` -> backend/dist/
const { createApp } = require('../backend/dist/presentation/app');

const app = createApp();

module.exports = app;
