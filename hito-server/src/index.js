import { makeGame } from './game.js';
import { DurableObject } from 'cloudflare:workers';
/* ヒトゾンビ: the referee. One Room object runs one match; one Desk object knows which rooms have a free seat. */
const OK = o => !o || /^https:\/\/martan-design\.github\.io$/.test(o) || /^http:\/\/(localhost|127\.0\.0\.1|game\.test)(:\d+)?$/.test(o);
export default {
  async fetch(rq, env){
    const u = new URL(rq.url);
    if (u.pathname !== '/ws') return new Response('ヒトゾンビ', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    if (rq.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
    if (!OK(rq.headers.get('Origin'))) return new Response('no', { status: 403 });
    let code = u.searchParams.get('room') || '', mode = u.searchParams.get('new') ? 'new' : 'join';
    if (u.searchParams.get('any')){ code = await env.DESK.get(env.DESK.idFromName('desk')).seat(); mode = 'any'; }
    else if (!/^\d{6}$/.test(code)) return new Response('bad room', { status: 400 });
    const h = new Headers(rq.headers); h.set('x-mode', mode); h.set('x-code', code);
    return env.ROOM.get(env.ROOM.idFromName(code)).fetch(new Request(rq.url, { headers: h }));
  }
};
export class Desk extends DurableObject {
  constructor(c, e){ super(c, e); this.L = new Map(); }
  seat(){ const now = Date.now(); let b = null; for (const [k, r] of this.L){ if (r.till < now) this.L.delete(k); else if (r.free > 0 && (!b || r.free < b[1].free)) b = [k, r]; } if (b){ b[1].free--; return b[0]; } const code = 'any-' + crypto.randomUUID().slice(0, 12); this.L.set(code, { free: 7, till: now + 20000 }); return code; }
  put(code, free, ms){ if (free > 0 && ms > 0) this.L.set(code, { free, till: Date.now() + ms }); else this.L.delete(code); }
}
const WAIT = 20, WAIT1 = 40, LATE = 120, clean = s => String(s || '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, 8);
export class Room extends DurableObject {
  constructor(c, e){ super(c, e); this.M = new Map(); this.g = null; this.on = false; this.clock = null; this.t0 = 0; this.n = 0; }
  async fetch(rq){
    const mode = rq.headers.get('x-mode'), code = rq.headers.get('x-code'), pair = new WebSocketPair(), ws = pair[1]; ws.accept();
    const no = why => { ws.send(JSON.stringify({ t: 'x', why })); ws.close(1000, why); return new Response(null, { status: 101, webSocket: pair[0] }); };
    if (mode === 'join' && !this.M.size) return no('none'); if (mode === 'new' && this.M.size) return no('busy'); if (this.M.size >= 8) return no('full');
    if (!this.M.size){ this.code = code; this.rnd = mode === 'any'; this.g = null; this.on = false; this.t0 = Date.now(); this.idle = Date.now(); this.host = ''; }
    const id = 'p' + (++this.n) + crypto.randomUUID().slice(0, 6), m = { id, ws, nm: '', ch: 'nurse', ok: false, tk: 40, at: Date.now(), seen: Date.now() }; this.M.set(id, m); if (!this.host) this.host = id;
    ws.addEventListener('message', e => { try { this.hear(m, e.data); } catch(x){} }); const bye = () => this.leave(m); ws.addEventListener('close', bye); ws.addEventListener('error', bye);
    if (!this.clock){ this.last = Date.now(); this.acc = 0; this.sn = 0; this.lq = 0; this.clock = setInterval(() => this.beat(), 33); }
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  tx(m, o){ try { m.ws.send(JSON.stringify(o)); } catch(e){ this.leave(m); } }
  leave(m){ if (!this.M.delete(m.id)) return; try { m.ws.close(); } catch(e){} const p = this.seatOf(m.id); if (p) this.cpu(p); if (this.host === m.id) this.host = this.M.keys().next().value || ''; if (!this.M.size){ clearInterval(this.clock); this.clock = null; this.g = null; this.on = false; } this.desk(); this.roster(); }
  seatOf(id){ return this.on && this.g.W ? this.g.W.P.find(p => p.id === id) : null; }
  cpu(p){ p.cpu = true; p.id = 'cpu' + p.i + '-' + (++this.n); this.g.W.B[p.i] = this.g.newBrain(p, this.g.W.P.length); }
  hear(m, d){
    const now = Date.now(); m.tk = Math.min(40, m.tk + (now - m.at)/1000*22); m.at = now; if (typeof d !== 'string' || d.length > 600 || --m.tk < 0) { if (m.tk < -200) this.leave(m); return; }
    const o = JSON.parse(d); m.seen = this.idle = now;
    if (o.t === 'j' && !m.ok){ m.ok = true; m.nm = this.rnd ? '' : clean(o.nm); m.ch = String(o.ch).slice(0, 8); if (this.on) this.sit(m); this.desk(); this.roster(); return; }
    if (!m.ok) return; if (o.t === 'go'){ if (!this.rnd && m.id === this.host && (!this.on || this.g.W.ph === 'end')) this.start(o.cpu !== false); return; }
    if (!this.on) return; const p = this.seatOf(m.id); if (!p) return;
    if (o.t === 'i' && Array.isArray(o.i) && o.i.length === 4 && o.i.every(Number.isFinite)) m.i = { x: o.i[0], y: o.i[1], a: o.i[2], mv: o.i[3] ? 1 : 0, use: true };
    else if (o.t === 'a'){ if (this.rnd && o.k === 'say' && o.a === 'x') return; this.g.serveGame(p, String(o.k), o.a, o.b); this.sn = 0; }
  }
  /* someone arrives in the middle of a match: a made-up player quietly gets up */
  sit(m){ const W = this.g.W; if (!this.rnd || W.ph === 'end' || W.t > LATE) return; const L = W.P.filter(p => p.cpu && !p.out && !p.gr), p = L[Math.floor(Math.random()*L.length)]; if (!p) return; p.cpu = false; p.id = m.id; p.vote = null; p.ready = false; m.i = null; this.sn = 0; }
  desk(){ if (!this.rnd) return; let free = 0, ms = 0; if (this.M.size && !this.on){ free = 8 - this.M.size; ms = (this.dl() - Date.now()); } else if (this.on && this.g.W.ph !== 'end' && this.g.W.t < LATE){ free = Math.min(8 - this.M.size, this.g.W.P.filter(p => p.cpu && !p.out).length); ms = (LATE - this.g.W.t)*1000 - 4000; } this.env.DESK.get(this.env.DESK.idFromName('desk')).put(this.code, free, ms).catch(() => {}); }
  dl(){ return this.t0 + (this.M.size > 1 ? WAIT : WAIT1)*1000; }
  roster(){ if (this.on && this.g.W.ph !== 'end') return; const L = [...this.M.values()].filter(m => m.ok).map(m => [m.id, m.nm, m.ch]), left = this.rnd && !this.on ? Math.max(0, Math.ceil((this.dl() - Date.now())/1000)) : 0; for (const m of this.M.values()) if (m.ok) this.tx(m, { t: 'r', me: m.id, host: this.host, code: this.rnd ? '' : this.code, rnd: this.rnd ? 1 : 0, left, L }); }
  start(cpu){ const g = this.g = makeGame(), used = new Set(), S = []; for (const m of this.M.values()){ if (!m.ok) continue; const c = g.CAST.find(q => q[0] === m.ch && !used.has(q[0])) || g.CAST.find(q => !used.has(q[0])); used.add(c[0]); let n = m.nm || c[1]; while (S.some(s => s.n === n)) n = n.slice(0, 7) + (S.length + 1); S.push({ id: m.id, n, ch: c[0] }); m.i = null; m.seen = Date.now(); } if (!S.length) return; if (cpu || S.length < 4) for (const c of g.shuf(g.CAST)) if (!used.has(c[0]) && S.length < 8) S.push({ id: 'cpu' + c[0], n: S.some(s => s.n === c[1]) ? c[1] + 'さん' : c[1], ch: c[0], cpu: 1 }); g.newWorld(g.shuf(S)); this.on = true; this.endSent = false; this.sn = 0; this.acc = 0; this.desk(); }
  beat(){
    const now = Date.now(), dt = Math.min(.25, (now - this.last)/1000); this.last = now; if (now - this.idle > 600000){ for (const m of [...this.M.values()]){ this.tx(m, { t: 'x', why: 'idle' }); this.leave(m); } return; } this.sn -= dt;
    if (!this.on){ if (this.rnd && now >= this.dl() && [...this.M.values()].some(m => m.ok)) this.start(true); else if (this.sn <= 0){ this.sn = 1; if (this.rnd) this.roster(); } return; }
    const g = this.g, W = g.W; if (W.ph === 'end' && this.endSent){ return; } const I = {}; for (const m of [...this.M.values()]){ if (m.i) I[m.id] = m.i; const p = this.seatOf(m.id); if (p && !p.out && W.ph === 'play' && now - m.seen > 45000){ this.tx(m, { t: 'x', why: 'away' }); this.leave(m); } } if (!this.M.size) return;
    this.acc += dt; const ph = W.ph; while (this.acc >= 1/30){ this.acc -= 1/30; g.tick(1/30, I); } if (W.ph !== ph){ this.sn = 0; if (W.ph === 'play') for (const m of this.M.values()){ m.i = null; m.seen = now; } }
    if (W.q !== this.lq){ this.lq = W.q; this.sn = 0; } if (this.sn > 0) return; this.sn = W.ph === 'play' ? 1/12 : .25; const s = g.pack(); for (const m of [...this.M.values()]){ const p = this.seatOf(m.id); if (p) this.tx(m, { t: 's', me: m.id, s: g.packFor(s, p.i) }); else if (m.ok && this.rnd) this.sit(m); }
    this.endSent = W.ph === 'end'; if (this.endSent) this.desk();
  }
}
