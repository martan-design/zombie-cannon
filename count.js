/* counts how often a game is opened and started: two numbers per game, nothing about who */
(() => {
  const C = window.RANKING, L = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const m = /^\/zombie-cannon\/(?:([a-z0-9]+)\/)?(?:index\.html)?$/.exec(location.pathname);
  if (!C || !C.apiKey || !m || L('zcn_own') === '1') return;
  const g = m[1] || 'taiho', T = new Date(Date.now() + 9*36e5), day = T.getUTCFullYear()*10000 + (T.getUTCMonth() + 1)*100 + T.getUTCDate();
  const root = `projects/${C.projectId}/databases/(default)/documents`, one = (p, f) => ({ transform: { document: `${root}/${p}`, fieldTransforms: [{ fieldPath: f, increment: { integerValue: '1' } }] } });
  const add = f => fetch(`https://firestore.googleapis.com/v1/${root}:commit?key=${C.apiKey}`, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ writes: [one(`plays/${g}`, f), one(`playsday/${day}/games/${g}`, f)] }) }).catch(() => {});
  let t = 0; add('o');
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('#bStart,#bDay,#bRe,#bRetry,#bCont,#bBoss,#bAny,#bSolo,#bGo,#bAg'); if (b && !b.disabled && Date.now() - t > 1500) { t = Date.now(); add('p'); } }, true);
})();
/* a way back to the page that lists every game */
(() => {
  const r = document.getElementById('bRank0'), t = document.getElementById('title'), at = r ? r.closest('p') || r : null;
  if (!at && !t) return;
  const p = document.createElement('p'), a = document.createElement('a');
  p.style.cssText = 'margin:9px 0 0;text-align:center;pointer-events:auto;position:relative;z-index:3'; a.href = '/zombie-cannon/games/'; a.textContent = 'ほかのゲーム'; a.id = 'moreG';
  a.style.cssText = 'display:inline-flex;align-items:center;min-height:44px;padding:0 20px;border-radius:22px;background:#1f3a2d;color:#f3f5e6;font-weight:800;font-size:15px;line-height:1;text-decoration:none;-webkit-text-stroke:0;text-shadow:none';
  for (const e of ['pointerdown', 'touchstart', 'mousedown', 'click']) a.addEventListener(e, v => v.stopPropagation());
  p.append(a); at ? at.after(p) : t.append(p);
})();
