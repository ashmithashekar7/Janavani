/* ==========================================================
   Janavani history: recent questions, scanned documents and translations.
   Stored only in this browser (localStorage). Numbers that look like
   Aadhaar numbers are masked before saving. Nothing is sent to the server.
   ========================================================== */
(function () {
  const KEY = 'janavani_history';
  const MAX = 50;
  const I18N = window.janavaniI18n;
  const $ = id => document.getElementById(id);
  const L = (hi, en) => (I18N.get() === 'hi' ? hi : en);

  function mask(s) {
    return String(s || '').replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g,
      m => 'XXXX XXXX ' + m.replace(/\s/g, '').slice(-4));
  }

  function clean(s, limit) {
    const t = mask(s).replace(/\s+/g, ' ').trim();
    return t.length > limit ? t.slice(0, limit) + '…' : t;
  }

  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; }
  }

  function save(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); } catch (e) { /* storage blocked */ }
  }

  function add(entry) {
    const list = load();
    entry.id = newId();
    entry.at = new Date().toISOString();
    list.unshift(entry);
    save(list);
    refresh();
    return entry.id;
  }

  function update(id, patch) {
    const list = load();
    const e = list.find(x => x.id === id);
    if (!e) return;
    Object.assign(e, patch);
    save(list);
    refresh();
  }

  // One entry per question: asking the same thing again moves it to the top.
  function recordSearch(question, answer) {
    const q = clean(question, 200);
    const a = clean(answer, 400);
    if (!q || !a) return;
    const list = load();
    const idx = list.findIndex(x => x.type === 'search' && x.q === q);
    const entry = idx >= 0 ? list.splice(idx, 1)[0] : { type: 'search', id: newId(), q };
    entry.a = a;
    entry.at = new Date().toISOString();
    list.unshift(entry);
    save(list);
    refresh();
  }

  /* ---------- Searches and voice questions: watch the answer box ---------- */
  let lastAnswer = '';
  const answerEl = $('answer');
  if (answerEl) {
    new MutationObserver(() => {
      const a = answerEl.textContent.trim();
      const q = ($('inputBox') ? $('inputBox').value : '').trim();
      if (!a || !q || a === lastAnswer) return;
      lastAnswer = a;
      recordSearch(q, a);
    }).observe(answerEl, { childList: true, characterData: true, subtree: true });
  }

  /* ---------- Scanned documents ---------- */
  const explainBtn = $('explainBtn');
  if (explainBtn) {
    explainBtn.addEventListener('click', () => {
      // scan.js runs first and fills docResult synchronously, so read it on the next tick.
      setTimeout(() => {
        const text = ($('ocrText') ? $('ocrText').value : '').trim();
        if (!text) return;
        const result = $('docResult') ? $('docResult').textContent : '';
        add({ type: 'scan', q: clean(text, 160), a: clean(result, 400) || L('कोई जानकारी नहीं', 'No details') });
      }, 0);
    });
  }

  /* ---------- Translations ---------- */
  const translateBtn = $('translateBtn');
  if (translateBtn) {
    translateBtn.addEventListener('click', () => {
      const src = ($('translateSource') ? $('translateSource').value : '').trim();
      const out = $('translateOut');
      if (!src || !out) return;
      const id = add({ type: 'translate', q: clean(src, 160), a: '' });
      const before = out.value.trim();
      let seen = before;
      let tries = 0;
      const timer = setInterval(() => {
        tries++;
        const v = out.value.trim();
        if (v && v !== seen) {
          seen = v;
          update(id, { a: clean(v, 400) });
        }
        if (tries >= 60) clearInterval(timer);   // stop after about 30 seconds
      }, 500);
    });
  }

  /* ---------- Rendering ---------- */
  const TYPE_LABEL = {
    search: () => L('सवाल', 'Question'),
    scan: () => L('स्कैन किया दस्तावेज़', 'Scanned document'),
    translate: () => L('अनुवाद', 'Translation')
  };

  function fmt(iso) {
    try { return new Date(iso).toLocaleString(L('hi-IN', 'en-IN')); } catch (e) { return ''; }
  }

  function refresh() {
    const box = $('historyList');
    if (!box) return;
    const intro = $('historyIntro');
    if (intro) intro.textContent = L(
      'आपके हाल के सवाल, स्कैन और अनुवाद यहाँ दिखेंगे। यह जानकारी केवल इसी ब्राउज़र में रहती है।',
      'Your recent questions, scans and translations appear here. This information stays only in this browser.'
    );
    const clearBtn = $('historyClearBtn');
    if (clearBtn) clearBtn.textContent = L('इतिहास मिटाएँ', 'Clear history');

    const list = load();
    box.innerHTML = '';
    if (!list.length) {
      const p = document.createElement('p');
      p.textContent = L('अभी कोई इतिहास नहीं है।', 'No history yet.');
      box.append(p);
      return;
    }

    list.forEach(e => {
      const card = document.createElement('div');
      card.className = 'card hist-card';

      const h = document.createElement('h3');
      h.textContent = (TYPE_LABEL[e.type] ? TYPE_LABEL[e.type]() : '') + ' · ' + fmt(e.at);

      const q = document.createElement('p');
      q.className = 'hist-q';
      q.textContent = e.q || '';

      const det = document.createElement('details');
      const sum = document.createElement('summary');
      sum.textContent = L('उत्तर देखें', 'Show answer');
      const body = document.createElement('p');
      body.textContent = e.a || '—';
      det.append(sum, body);

      card.append(h, q, det);

      if (e.type === 'search' && e.q) {
        const again = document.createElement('button');
        again.textContent = L('फिर से पूछें', 'Ask again');
        again.setAttribute('aria-label', L('फिर से पूछें: ', 'Ask again: ') + e.q);
        again.addEventListener('click', () => {
          $('inputBox').value = e.q;
          window.janavaniRouter.go('home');
          $('sendBtn').click();
        });
        card.append(again);
      }

      box.append(card);
    });
  }

  /* ---------- Clear history ---------- */
  const clearBtn = $('historyClearBtn');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      if (!confirm(L('क्या सारा इतिहास मिटाना है?', 'Clear all history?'))) return;
      try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
      refresh();
    });
  }

  window.addEventListener('hashchange', () => {
    if (location.hash === '#history') refresh();
  });
  I18N.onChange(refresh);
  refresh();
})();