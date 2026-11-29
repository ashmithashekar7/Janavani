/* ==========================================================
   Janavani shared speech output (text-to-speech).
   Load after i18n.js and before scan.js / router.js / app.js.

   speak(text)                     -> adds to the queue
   speak(text, { interrupt:true }) -> stops old speech, then speaks
   ========================================================== */
(function () {
  const synth = window.speechSynthesis || null;
  const RATE_KEY = 'janavani_rate';

  let voices = [];
  let rate = 0.9;
  try { rate = parseFloat(localStorage.getItem(RATE_KEY)) || 0.9; } catch (e) { /* ignore */ }

  let queue = [];
  let timer = null;
  const voiceCallbacks = [];

  function loadVoices() {
    if (!synth) return;
    voices = synth.getVoices() || [];
    voiceCallbacks.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
  }

  if (synth) {
    loadVoices();
    if (synth.addEventListener) synth.addEventListener('voiceschanged', loadVoices);
    else synth.onvoiceschanged = loadVoices;
  }

  const norm = l => String(l || '').replace('_', '-').toLowerCase();

  // Chrome on Android reports "hi_IN", desktop reports "hi-IN". Handle both.
  function pickVoice(code) {
    const want = norm(code);
    const base = want.split('-')[0];
    return voices.find(v => norm(v.lang) === want)
      || voices.find(v => norm(v.lang).split('-')[0] === base)
      || null;
  }

  // true = voice exists, false = definitely missing, null = voice list not loaded yet
  function hasVoice(code) {
    if (!synth) return false;
    if (!voices.length) return null;
    return !!pickVoice(code);
  }

  // Chrome silently stops reading long text after ~15 seconds, so long answers
  // (for example from the internet) are read in sentence-sized pieces.
  function splitForSpeech(text, limit) {
    const sentences = String(text).replace(/\s+/g, ' ').trim().split(/(?<=[.!?।])\s+/);
    const out = [];
    let cur = '';
    sentences.forEach(s => {
      while (s.length > limit) {                       // a very long sentence is cut at a space
        let cut = s.lastIndexOf(' ', limit);
        if (cut <= 0) cut = limit;
        if (cur) { out.push(cur); cur = ''; }
        out.push(s.slice(0, cut).trim());
        s = s.slice(cut).trim();
      }
      if (cur && (cur + ' ' + s).length > limit) { out.push(cur); cur = s; }
      else cur = cur ? cur + ' ' + s : s;
    });
    if (cur) out.push(cur);
    return out.filter(Boolean);
  }

  function say(item) {
    synth.resume();
    const v = pickVoice(item.lang);
    splitForSpeech(item.text, 180).forEach(piece => {
      const u = new SpeechSynthesisUtterance(piece);
      u.lang = item.lang;
      u.rate = rate;
      if (v) u.voice = v;
      synth.speak(u);
    });
  }

  function defaultLang() {
    return window.janavaniI18n ? window.janavaniI18n.speechLang() : 'hi-IN';
  }

  function speak(text, opts) {
    if (!synth || !text) return;
    opts = opts || {};
    const item = { text: String(text), lang: opts.lang || defaultLang() };

    if (opts.interrupt) {
      // Chrome drops a speak() that comes right after cancel(), so wait a moment.
      synth.cancel();
      queue = [item];
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        const q = queue;
        queue = [];
        q.forEach(say);
      }, 80);
    } else if (timer) {
      queue.push(item);
    } else {
      say(item);
    }
  }

  function stop() {
    clearTimeout(timer);
    timer = null;
    queue = [];
    if (synth) synth.cancel();
  }

  function setRate(r) {
    rate = parseFloat(r) || 0.9;
    try { localStorage.setItem(RATE_KEY, rate); } catch (e) { /* ignore */ }
  }

  window.janavaniSpeech = {
    speak,
    stop,
    pause: () => synth && synth.pause(),
    resume: () => synth && synth.resume(),
    setRate,
    getRate: () => rate,
    hasVoice,
    onVoicesChanged: fn => voiceCallbacks.push(fn)
  };
})();
