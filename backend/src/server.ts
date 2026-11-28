import { loadEnvConfig } from './infrastructure/supabase/env';
import { createApp } from './presentation/app';

const config = loadEnvConfig();
const app = createApp();

app.listen(config.port, () => {
  // eslint-disable-next-line no-console
  console.log(
    `[ISO-Guía 29110 Backend] API REST ejecutándose en http://localhost:${config.port}`,
  );
});
