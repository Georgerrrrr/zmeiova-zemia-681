// WebRTC за пряката връзка. Всяка TCP връзка е отделен канал с име = номера ѝ; решенията са в desktop/direct.js.
const STUN = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }], PIECE = 60000, FULL = 1 << 20, peers = new Map();
const say = (cmd, o) => window.pipe.send(cmd, o);
function hang(n) { const p = peers.get(n); if (!p) return; peers.delete(n); clearTimeout(p.sick); p.pc.close(); }
function lost(n) { if (peers.has(n)) { hang(n); say('down', { n }); } }
function peer(n) {
  const pc = new RTCPeerConnection({ iceServers: STUN }), p = { pc, chans: new Map(), sick: 0 }; peers.set(n, p);
  pc.onconnectionstatechange = () => { const s = pc.connectionState; clearTimeout(p.sick); if (s === 'failed' || s === 'closed') lost(n); else if (s === 'disconnected') p.sick = setTimeout(() => lost(n), 6000); };
  pc.ondatachannel = (e) => { if (e.channel.label === 'main') { watch(n, e.channel); return; } const ch = Number(e.channel.label); if (Number.isSafeInteger(ch) && ch > 0) { wire(p, n, ch, e.channel); say('open', { n, ch }); } };
  return p;
}
function watch(n, c) { c.onclose = () => lost(n); }
function wire(p, n, ch, c) {
  c.binaryType = 'arraybuffer'; c.bufferedAmountLowThreshold = FULL / 2; const x = { c, queue: [], ending: false }; p.chans.set(ch, x);
  x.flush = () => { while (c.readyState === 'open' && x.queue.length && c.bufferedAmount < FULL) { const b = x.queue.shift(); c.send(b); say('sent', { n, ch, len: b.length }); } if (x.ending && !x.queue.length && c.readyState === 'open') c.close(); };
  c.onopen = x.flush; c.onbufferedamountlow = x.flush; c.onmessage = (e) => { if (e.data instanceof ArrayBuffer) say('data', { n, ch, b: new Uint8Array(e.data) }); };
  c.onclose = () => { if (p.chans.get(ch) === x) { p.chans.delete(ch); say('close', { n, ch }); } };
}
/** Чакаме собствените адреси (до 3 секунди), за да е едно писмото. */
const ready = (pc) => new Promise((ok) => { const t = setTimeout(ok, 3000); pc.onicecandidate = (e) => { if (!e.candidate) { clearTimeout(t); ok(); } }; });
const text = (pc) => JSON.stringify({ type: pc.localDescription.type, sdp: pc.localDescription.sdp });
const run = {
  async dial({ n }) { const p = peer(n), c = p.pc.createDataChannel('main'); c.onopen = () => say('up', { n }); watch(n, c); const r = ready(p.pc); await p.pc.setLocalDescription(await p.pc.createOffer()); await r; if (peers.has(n)) say('offer', { n, d: text(p.pc) }); },
  async take({ n, d }) { const o = JSON.parse(d); if (o.type !== 'offer' || peers.size > 40) return; const p = peer(n), r = ready(p.pc); await p.pc.setRemoteDescription(o); await p.pc.setLocalDescription(await p.pc.createAnswer()); await r; say('answer', { n, d: text(p.pc) }); setTimeout(() => { if (p.pc.connectionState !== 'connected') lost(n); }, 20000); },
  async answered({ n, d }) { const o = JSON.parse(d); if (o.type === 'answer') await peers.get(n)?.pc.setRemoteDescription(o); },
  channel({ n, ch }) { const p = peers.get(n); if (p) wire(p, n, ch, p.pc.createDataChannel(String(ch))); else say('close', { n, ch }); },
  data({ n, ch, b }) { const x = peers.get(n)?.chans.get(ch); if (!x) return; for (let i = 0; i < b.length; i += PIECE) x.queue.push(b.slice(i, i + PIECE)); x.flush(); },
  close({ n, ch }) { const p = peers.get(n), x = p?.chans.get(ch); if (!x) return; p.chans.delete(ch); x.ending = true; x.flush(); },
  hang({ n }) { hang(n); },
};
window.pipe.on((cmd, o) => { Promise.resolve().then(() => run[cmd]?.(o)).catch(() => { if (o?.n) lost(o.n); }); });
say('hello', {});
