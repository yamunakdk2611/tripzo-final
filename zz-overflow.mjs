import { spawn } from 'node:child_process';
const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', '--disable-gpu', '--no-first-run', '--remote-debugging-port=9334', `--user-data-dir=C:/Users/LENOVO/AppData/Local/Temp/claude/s/414304173360/scratchpad/edge-ov-${Date.now()}`, 'about:blank'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let t; for (let i = 0; i < 50 && !t; i++) { await wait(200); t = await fetch('http://127.0.0.1:9334/json/list').then((r) => r.json()).then((l) => l.find((x) => x.type === 'page')).catch(() => null); }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0; const pend = new Map(); ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pend.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
for (const w of [1280, 390]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 500 });
  await send('Page.navigate', { url: 'http://localhost:3100/' }); for (let k = 0; k < 12; k++) { await wait(250); const q = await send('Runtime.evaluate', { returnByValue: true, expression: 'document.documentElement.scrollWidth' }); process.stdout.write((k*250+250) + 'ms:' + q.result.result.value + ' '); } console.log();
  const r = await send('Runtime.evaluate', { returnByValue: true, expression: `(() => { const vw = window.innerWidth; const out = []; for (const el of document.querySelectorAll("body *")) { const b = el.getBoundingClientRect(); if (b.right > vw + 1 && b.width > 0) out.push([Math.round(b.right), el.tagName + "." + String(el.className).slice(0, 100) + " | " + (el.innerText || "").slice(0, 30).replace(/
/g, " ")]); } out.sort((a, b) => b[0] - a[0]); return { sw: document.documentElement.scrollWidth, bodySw: document.body.scrollWidth, out: out.slice(0, 6) }; })()` });
  console.log(w, JSON.stringify(r.result.result.value, null, 1));
}
edge.kill(); process.exit(0);
