// Работи в отделен процес (utilityProcess), за да не насича прозореца и да може да се спре чисто.
import os from 'node:os';
import { pathToFileURL } from 'node:url';

// На слаб домакин играта може да заеме целия процесор, а сървърът държи всички играчи
try { os.setPriority(0, os.constants.priority.PRIORITY_ABOVE_NORMAL); } catch { /* без права: остава обикновен */ }

const parent = process.parentPort;
let server = null, collects = false; // collects: това приложение качва докладите при създателя

async function stop(restart) {
  try { await server?.close(restart === true); } catch (e) { console.error('[сървър] спиране:', e); }
  process.exit(0);
}

parent.on('message', async ({ data }) => {
  if (data.type === 'stop') return stop(data.restart);
  if (data.type === 'collects') { collects = data.on === true; return; }
  if (data.type === 'guests') { parent.postMessage({ type: 'guests', n: server?.guests?.() ?? 0 }); return; }
  if (data.type === 'warm') { import(pathToFileURL(data.entry).href).then((m) => m.warmUp?.()).catch(() => {}); return; } // зарежда кода и смята света предварително; грешката излиза при 'start'
  if (data.type !== 'start' || server) return;
  try {
    const { startServer } = await import(pathToFileURL(data.entry).href);
    server = await startServer({ port: data.port, host: data.host, saveDir: data.saveDir, version: data.version, collects: () => collects, onReport: (id) => parent.postMessage({ type: 'report', id }) });
    parent.postMessage({ type: 'ready', port: server?.port ?? data.port });
  } catch (e) {
    console.error('[сървър]', e);
    parent.postMessage({ type: 'error', message: e?.message || String(e) });
  }
});
