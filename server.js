// «Гучні перегони»: сервер гри. Без сторонніх бібліотек.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const PORT = process.env.PORT || 3000;
const HOST_KEY = process.env.HOST_KEY || crypto.randomBytes(4).toString('hex');
const RACE_SECONDS = 45;   // кожен заїзд триває рівно стільки
const FULL_SHOUT = 35;     // за скільки секунд крику на максимум машинка доїжджає до фінішу
const MAX_PLAYERS = 30;
const PAINTS = ['#e53948', '#2457e6', '#1f9d55', '#8e44ec', '#f57c00', '#f5c800', '#ff5fb0', '#12b8c9', '#f1f1f1', '#1c1c22']; // як у public/cars.js

const players = new Map(), hosts = new Set();
let phase = 'lobby', count = 0, startedAt = 0, podium = [], timers = [];

const active = () => [...players.values()].filter(p => p.active);
const ranked = () => active().sort((a, b) => b.score - a.score);
const state = () => ({ phase, count, podium,
  time: phase === 'racing' ? Math.max(0, Math.ceil(RACE_SECONDS - (Date.now() - startedAt) / 1000)) : 0,
  players: [...players.values()].map(p => ({ id: p.pub, name: p.name, car: p.car, paint: p.paint, color: p.color, pos: p.pos, active: p.active, online: !!p.res })) });
const send = (res, data) => res.write(`data: ${JSON.stringify(data)}\n\n`);
const mine = p => {
  const rank = ranked().indexOf(p) + 1;
  return { phase, count, pos: p.pos, active: p.active, rank, total: active().length, color: p.color, name: p.name, car: p.car, paint: p.paint };
};
function broadcast() {
  const s = state();
  hosts.forEach(r => send(r, s));
  players.forEach(p => p.res && send(p.res, mine(p)));
}
function clearTimers() { timers.forEach(clearTimeout); timers = []; }
function start() {
  if (phase !== 'lobby' || !active().length) return;
  phase = 'countdown'; count = 3; podium = [];
  players.forEach(p => { p.pos = 0; p.score = 0; p.level = 0; });
  [1, 2].forEach(i => timers.push(setTimeout(() => { count = 3 - i; broadcast(); }, i * 1000)));
  timers.push(setTimeout(() => { phase = 'racing'; startedAt = Date.now(); last = Date.now(); broadcast(); }, 3000));
  broadcast();
}
function finish() {
  phase = 'finished';
  podium = ranked().filter(p => p.score > 0).slice(0, 3).map(p => ({ name: p.name, car: p.car, paint: p.paint }));
}
// mode: 'all' - усі заново; 'best' - краща половина попереднього заїзду
function again(mode) {
  clearTimers();
  if (mode === 'best' && phase === 'finished') {
    const list = ranked();
    list.slice(Math.max(2, Math.ceil(list.length / 2))).forEach(p => p.active = false);
  } else players.forEach(p => p.active = true);
  players.forEach(p => { p.pos = 0; p.score = 0; p.level = 0; });
  phase = 'lobby'; podium = []; broadcast();
}

let last = Date.now();
setInterval(() => {
  const now = Date.now(), dt = Math.min(0.3, (now - last) / 1000); last = now;
  if (phase !== 'racing') return;
  active().forEach(p => { if (now - p.seen < 1000) { p.score += p.level * dt / FULL_SHOUT; p.pos = Math.min(1, p.score); } });
  if (now - startedAt >= RACE_SECONDS * 1000) finish();
  broadcast();
}, 100);
setInterval(() => { hosts.forEach(r => r.write(': ping\n\n')); players.forEach(p => p.res && p.res.write(': ping\n\n')); }, 15000);

function body(req, cb) {
  let s = '';
  req.on('data', d => { s += d; if (s.length > 2000) req.destroy(); });
  req.on('end', () => { try { cb(JSON.parse(s || '{}') || {}); } catch { cb({}); } });
}
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
const FILES = { '/': 'host.html', '/p': 'play.html', '/qr.js': 'qr.js', '/cars.js': 'cars.js' };

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET' && FILES[url.pathname]) {
    const f = FILES[url.pathname];
    res.writeHead(200, { 'Content-Type': (f.endsWith('.js') ? 'text/javascript' : 'text/html') + '; charset=utf-8' });
    return fs.createReadStream(path.join(__dirname, 'public', f)).pipe(res);
  }
  if (req.method === 'GET' && url.pathname === '/events') {
    const host = url.searchParams.get('key') === HOST_KEY, p = players.get(url.searchParams.get('id'));
    if (!host && !p) return json(res, 404, {});
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
    if (host) { hosts.add(res); send(res, state()); req.on('close', () => hosts.delete(res)); }
    else { p.res = res; send(res, mine(p)); broadcast(); req.on('close', () => { if (p.res === res) { p.res = null; broadcast(); } }); }
    return;
  }
  if (req.method === 'GET' && url.pathname === '/taken') return json(res, 200, [...players].map(([k, p]) => ({ me: k === url.searchParams.get('id'), car: p.car, paint: p.paint })));
  if (req.method !== 'POST') return json(res, 404, {});
  body(req, b => {
    if (url.pathname === '/join') {
      const name = typeof b.name === 'string' ? b.name.trim().slice(0, 12).trim() : '';
      if (!name) return json(res, 400, { error: 'Введіть ім’я' });
      const car = Number(b.car), paint = Number(b.paint);
      if (!Number.isInteger(car) || car < 0 || car > 4 || !Number.isInteger(paint) || paint < 0 || paint > 9)
        return json(res, 400, { error: 'Виберіть авто та колір' });
      // той самий телефон заходить повторно (оновив сторінку) - не займає друге місце
      let id = players.has(b.prev) ? b.prev : null;
      if ([...players].some(([k, p]) => k !== id && p.car === car && p.paint === paint))
        return json(res, 409, { error: 'Це авто вже зайняте, виберіть інший колір або модель' });
      if ([...players].some(([k, p]) => k !== id && p.name.toLowerCase() === name.toLowerCase()))
        return json(res, 409, { error: 'Таке ім’я вже є, додайте літеру прізвища' });
      if (!id && players.size >= MAX_PLAYERS) return json(res, 403, { error: 'Усі місця зайняті' });
      if (id) Object.assign(players.get(id), { name, car, paint, color: PAINTS[paint] });
      else {
        id = crypto.randomBytes(12).toString('hex');
        players.set(id, { pub: crypto.randomBytes(4).toString('hex'), name, car, paint, color: PAINTS[paint],
          pos: 0, score: 0, level: 0, seen: 0, active: phase === 'lobby', res: null });
      }
      broadcast(); return json(res, 200, { id });
    }
    if (url.pathname === '/level') {
      const p = players.get(b.id);
      if (!p) return json(res, 404, {});
      p.level = Math.min(1, Math.max(0, Number(b.level) || 0)); p.seen = Date.now();
      return json(res, 200, {});
    }
    if (b.key !== HOST_KEY) return json(res, 403, {});
    if (url.pathname === '/kick') {
      for (const [k, p] of players) if (p.pub === b.pub && phase === 'lobby') { players.delete(k); p.res && p.res.end(); }
      broadcast();
    }
    else if (url.pathname === '/start') start();
    else if (url.pathname === '/again') again(b.mode);
    else if (url.pathname === '/clear') { clearTimers(); players.forEach(p => p.res && p.res.end()); players.clear(); phase = 'lobby'; podium = []; broadcast(); }
    else return json(res, 404, {});
    json(res, 200, {});
  });
}).listen(PORT, () => console.log(`Екран ведучого: http://localhost:${PORT}/?key=${HOST_KEY}`));
