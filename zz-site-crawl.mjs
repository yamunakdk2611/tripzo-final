// Crawls every public page (desktop 1280px and phone 390px, signed out and signed in) via the Edge DevTools protocol:
// HTTP status, console errors, uncaught exceptions, sideways scrolling, and every internal link found.
// Creates one crawl-test-* customer and deletes it.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import mysql from 'mysql2/promise';

const BASE = 'http://localhost:3100';
const OUT = process.argv[2];
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
mkdirSync(OUT, { recursive: true });
const db = await mysql.createConnection({ host: process.env.DB_HOST, port: +process.env.DB_PORT || 3306, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: Boolean(ok) }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `  (${detail})` : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const email = `crawl-test-${Date.now()}@example.com`;
let edge;

async function openPage() {
  edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--remote-debugging-port=9333', `--user-data-dir=${OUT}/../edge-cdp-crawl-${Date.now()}`, 'about:blank'], { stdio: 'ignore' });
  let target;
  for (let i = 0; i < 50 && !target; i += 1) {
    await wait(200);
    target = await fetch('http://127.0.0.1:9333/json/list').then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null);
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let seq = 0;
  const pending = new Map();
  const events = [];
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') events.push(`exception: ${m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text}`.slice(0, 300));
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') events.push(`console.error: ${m.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`.slice(0, 300));
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') events.push(`log: ${m.params.entry.text} ${m.params.entry.url || ''}`.slice(0, 300));
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result))); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value;
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Network.enable');
  return { send, evaluate, events };
}

const PAGES = process.env.ONLY ? process.env.ONLY.split(',') : ['/', '/flights', '/buses', '/taxi', '/stays', '/planner', '/account', '/find-booking', '/flights/checkout', '/hotels', '/admin/login', '/no-such-page-test'];
const links = new Set();

async function crawl(cdp, label) {
  for (const path of PAGES) {
    const head = await fetch(`${BASE}${path}`, { redirect: 'manual' });
    for (const [width, mobile, size] of [[1280, false, 'desktop'], [390, true, '390px']]) {
      cdp.events.length = 0;
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile });
      await cdp.send('Page.navigate', { url: `${BASE}${path}` });
      await wait(2500);
      const info = await cdp.evaluate(`({ over: document.documentElement.scrollWidth - window.innerWidth, h1: document.querySelector('h1')?.innerText || '', path: location.pathname, hrefs: [...document.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute('href')), culprit: (() => { const vw = window.innerWidth; const out = []; for (const el of document.querySelectorAll('body *')) { const b = el.getBoundingClientRect(); if (b.right > vw + 1 && b.width > 0) { let p = el.parentElement, clipped = false; while (p) { const cs = getComputedStyle(p); if (cs.overflowX !== 'visible') { clipped = true; break; } p = p.parentElement; } if (!clipped) out.push(el.tagName + '.' + String(el.className).slice(0, 80) + ' right=' + Math.round(b.right) + ' text=' + (el.innerText || '').slice(0, 40)); } } return out.slice(0, 4).join(' || '); })() })`);
      info.hrefs.forEach((h) => links.add(h.split('#')[0]));
      const expected404 = path === '/no-such-page-test';
      const statusOk = expected404 ? head.status === 404 : [200, 307, 308].includes(head.status);
      const errors = cdp.events.filter((e) => !(expected404 && /404/.test(e)) && !/401 \(Unauthorized\)/.test(e) && !/status of 401/.test(e));
      check(`${label} ${size} ${path} → ${head.status}${info.path !== path ? ` (now ${info.path})` : ''}, h1 "${info.h1.slice(0, 40)}"`, statusOk && info.h1, `status ${head.status}`);
      check(`${label} ${size} ${path}: no console errors or exceptions`, errors.length === 0, errors.join(' | '));
      check(`${label} ${size} ${path}: no sideways scrolling`, info.over <= 0, `${info.over} ${info.culprit}`);
      if (size === '390px' && ['/', '/flights', '/account'].includes(path)) {
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(`${OUT}/${label}-${path.replace(/\//g, '_') || 'home'}-390.png`, Buffer.from(data, 'base64'));
      }
    }
  }
}

try {
  const cdp = await openPage();
  await crawl(cdp, 'visitor');

  // Mobile menu opens and lists the main sections.
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 1, mobile: true });
  await cdp.send('Page.navigate', { url: `${BASE}/` });
  await wait(2000);
  const opened = await cdp.evaluate(`(() => { const b = [...document.querySelectorAll('header button')].find((x) => /menu/i.test(x.getAttribute('aria-label') || x.innerText)); if (!b) return 'no button'; b.click(); return 'clicked'; })()`);
  await wait(600);
  const menuText = await cdp.evaluate('document.body.innerText');
  check('390px: header menu button opens navigation with every section', opened === 'clicked' && ['Flights', 'Buses', 'Taxi', 'Hotels', 'Trip planner'].every((s) => menuText.includes(s)), opened);

  // Signed in.
  const reg = await fetch(`${BASE}/api/customer/register`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `crawl-${randomUUID()}` }, body: JSON.stringify({ fullName: 'TEST Crawl', email, password: 'test-password-123456' }) });
  const [name, value] = (reg.headers.get('set-cookie') || '').split(';')[0].split('=');
  await cdp.send('Network.setCookie', { name, value, url: BASE, httpOnly: true, sameSite: 'Lax' });
  await crawl(cdp, 'customer');

  // Internal links.
  const broken = [];
  for (const href of links) {
    if (!href || href.startsWith('/api/')) continue;
    const res = await fetch(`${BASE}${href}`, { redirect: 'manual' });
    if (![200, 307, 308].includes(res.status)) broken.push(`${href} → ${res.status}`);
  }
  check(`all ${links.size} internal links resolve`, broken.length === 0, broken.join(', '));
} catch (error) {
  check('script error', false, error.stack);
} finally {
  edge?.kill();
  await db.query('DELETE FROM users WHERE email = ?', [email]);
  const [[left]] = await db.query("SELECT COUNT(*) n FROM users WHERE email LIKE 'crawl-test-%'");
  console.log(`\n${results.filter((x) => x.ok).length}/${results.length} passed · test rows left: ${left.n}`);
  await db.end();
  process.exit(0);
}
