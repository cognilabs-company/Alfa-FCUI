// @ts-nocheck
/*
 * New-deploy notice. An open tab keeps running the JS it loaded, so after a deploy a user can
 * go on using old code for hours. Every few minutes (and when the tab regains focus) fetch
 * index.html uncached and compare its entry script with the one this page runs; if it changed,
 * show a small bar with a reload button. Production builds only.
 */
import React from 'react';

const ENTRY_RE = /assets\/index-[\w-]+\.js/;
const currentEntry = () => {
  const el = Array.from(document.querySelectorAll('script[type="module"][src]')).find((s) => ENTRY_RE.test(s.getAttribute('src') || ''));
  const m = el && (el.getAttribute('src') || '').match(ENTRY_RE);
  return m ? m[0] : null;
};

export function useNewVersion(intervalMs = 3 * 60 * 1000) {
  const [stale, setStale] = React.useState(false);
  React.useEffect(() => {
    if (!import.meta.env.PROD) return undefined;
    const mine = currentEntry();
    if (!mine) return undefined;
    let busy = false;
    async function check() {
      if (busy || document.visibilityState === 'hidden') return;
      busy = true;
      try {
        const res = await fetch('/', { cache: 'no-store', headers: { Accept: 'text/html' } });
        const html = await res.text();
        const live = (html.match(ENTRY_RE) || [])[0];
        if (live && live !== mine) setStale(true);
      } catch { /* offline: try later */ } finally { busy = false; }
    }
    const t = setInterval(check, intervalMs);
    const onVis = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onVis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('focus', onVis); };
  }, [intervalMs]);
  return stale;
}

export function NewVersionBar() {
  const stale = useNewVersion();
  const [hidden, setHidden] = React.useState(false);
  if (!stale || hidden) return null;
  let ru = false; try { ru = localStorage.getItem('alpha_lang') === 'ru'; } catch { /* ignore */ }
  return (
    <div className="new-version-bar" role="status" data-testid="new-version-bar">
      <span>{ru ? 'Вышла новая версия сайта.' : 'Saytning yangi versiyasi chiqdi.'}</span>
      <button type="button" className="btn primary sm" onClick={() => window.location.reload()}>{ru ? 'Обновить' : 'Yangilash'}</button>
      <button type="button" className="x" aria-label={ru ? 'Закрыть' : 'Yopish'} onClick={() => setHidden(true)}>×</button>
    </div>
  );
}
