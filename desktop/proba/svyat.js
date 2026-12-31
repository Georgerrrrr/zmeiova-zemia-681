// Светът на пробната версия, в отделен процес. Часовникът му може да е с няколко дни напред: така се вижда как змейчето расте.
import { pathToFileURL } from 'node:url';

const parent = process.parentPort; let server = null;
parent.on('message', async ({ data }) => {
  if (data.type === 'stop') { try { await server?.close(true); } catch (e) { console.error('[свят] спиране:', e); } process.exit(0); }
  if (data.type !== 'start' || server) return;
  try {
    const { startServer } = await import(pathToFileURL(data.entry).href);
    server = await startServer({ port: data.port, host: '127.0.0.1', saveDir: data.saves, version: data.version, now: () => Date.now() + data.days * 86400e3 });
    parent.postMessage({ type: 'ready', port: server.port });
  } catch (e) { console.error('[свят]', e); parent.postMessage({ type: 'error', message: e?.message || String(e) }); }
});
