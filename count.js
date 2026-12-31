/* counts how often a game is opened and started: two numbers per game, nothing about who */
(() => {
  const C = window.RANKING, L = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const m = /^\/zombie-cannon\/(?:([a-z]+)\/)?(?:index\.html)?$/.exec(location.pathname);
  if (!C || !C.apiKey || !m || L('zcn_own') === '1') return;
  const g = m[1] || 'taiho', T = new Date(Date.now() + 9*36e5), day = T.getUTCFullYear()*10000 + (T.getUTCMonth() + 1)*100 + T.getUTCDate();
  const root = `projects/${C.projectId}/databases/(default)/documents`, one = (p, f) => ({ transform: { document: `${root}/${p}`, fieldTransforms: [{ fieldPath: f, increment: { integerValue: '1' } }] } });
  const add = f => fetch(`https://firestore.googleapis.com/v1/${root}:commit?key=${C.apiKey}`, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ writes: [one(`plays/${g}`, f), one(`playsday/${day}/games/${g}`, f)] }) }).catch(() => {});
  let t = 0; add('o');
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('#bStart,#bDay,#bRe,#bRetry,#bCont,#bBoss,#bAny,#bSolo,#bGo,#bAg'); if (b && !b.disabled && Date.now() - t > 1500) { t = Date.now(); add('p'); } }, true);
})();
