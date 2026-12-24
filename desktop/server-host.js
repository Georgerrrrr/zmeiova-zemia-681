// Работи в отделен процес (utilityProcess), за да не насича прозореца и да може да се спре чисто.
import { pathToFileURL } from 'node:url';

const parent = process.parentPort;
let server = null;

async function stop() {
  try { await server?.close(); } catch (e) { console.error('[сървър] спиране:', e); }
  process.exit(0);
}

parent.on('message', async ({ data }) => {
  if (data.type === 'stop') return stop();
  if (data.type !== 'start' || server) return;
  try {
    const { startServer } = await import(pathToFileURL(data.entry).href);
    server = await startServer({ port: data.port, host: data.host, saveDir: data.saveDir });
    parent.postMessage({ type: 'ready', port: server?.port ?? data.port });
  } catch (e) {
    console.error('[сървър]', e);
    parent.postMessage({ type: 'error', message: e?.message || String(e) });
  }
});
