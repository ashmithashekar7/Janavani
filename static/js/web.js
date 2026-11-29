/* ==========================================================
   Janavani internet lookup (client side).
   Load after i18n.js, before scan.js / app.js.

   janavaniWeb.ask(question, { context, lang, signal })
       -> { ok, answer, sources[], official_found } or { ok:false, error }
   janavaniWeb.renderSources(<ul>, sources)
   janavaniWeb.errorKey(result) -> i18n key for a friendly error text
   ========================================================== */
(function () {
  const I18N = window.janavaniI18n;
  const t = (k, v) => I18N.t(k, v);
  const TIMEOUT_MS = 35000;

  async function ask(question, opts) {
    opts = opts || {};
    const ctl = new AbortController();
    // Caller may pass its own signal (to cancel when a newer question is asked).
    if (opts.signal) {
      if (opts.signal.aborted) ctl.abort();
      else opts.signal.addEventListener('abort', () => ctl.abort());
    }
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          q: question,
          context: opts.context || '',
          lang: opts.lang || I18N.get()
        }),
        signal: ctl.signal
      });
      let data = null;
      try { data = await res.json(); } catch (e) { /* not JSON */ }
      if (!data) return { ok: false, error: 'server' };
      return data;
    } catch (e) {
      return { ok: false, error: ctl.signal.aborted ? 'aborted' : 'network' };
    } finally {
      clearTimeout(timer);
    }
  }

  function errorKey(result) {
    const e = result && result.error;
    if (e === 'none') return 'err.web.none';
    if (e === 'busy') return 'err.web.busy';
    return 'err.web.fail';
  }

  function hostOf(url) {
    try { return new URL(url).hostname; } catch (e) { return url; }
  }

  function renderSources(list, sources) {
    list.innerHTML = '';
    // Only plain http(s) links are ever rendered (never javascript: URLs).
    const safe = (sources || []).filter(s => s && /^https?:\/\//i.test(s.url || ''));
    if (!safe.length) {
      list.classList.add('hidden');
      return;
    }
    list.classList.remove('hidden');

    const head = document.createElement('li');
    head.className = 'sources-title';
    head.textContent = t('web.sources');
    list.append(head);

    safe.forEach(s => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = s.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = s.title || hostOf(s.url);

      const badge = document.createElement('span');
      badge.className = 'badge ' + (s.official ? 'official' : 'other');
      badge.textContent = s.official ? t('web.official') : t('web.other');

      const host = document.createElement('small');
      host.textContent = hostOf(s.url);

      li.append(a, ' ', badge, document.createElement('br'), host);
      list.append(li);
    });
  }

  window.janavaniWeb = { ask, renderSources, errorKey };
})();
