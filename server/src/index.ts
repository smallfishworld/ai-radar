import { config } from './config';
import { createServer } from './server';
import { startScheduler, stopScheduler } from './scheduler';
import { store } from './store';

async function main(): Promise<void> {
  await store.init();
  const server = createServer();

  server.listen(config.port, config.host, () => {
    console.log(`[server] AI Radar listening on http://${config.host}:${config.port}`);
    console.log(`[server] ai=${config.ai.enabled ? config.ai.model : 'disabled (aggregate mode)'}`);
  });

  server.on('error', (error) => {
    console.error('[server] fatal:', error);
    process.exit(1);
  });

  startScheduler();

  const shutdown = (signal: string) => {
    console.log(`[server] received ${signal}, shutting down`);
    stopScheduler();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000);
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((error) => {
  console.error('[server] failed to start:', error);
  process.exit(1);
});
