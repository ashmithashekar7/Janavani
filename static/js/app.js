(function () {
  const $ = id => document.getElementById(id);
  const I18N = window.janavaniI18n;
  const Speech = window.janavaniSpeech;
  const Web = window.janavaniWeb;
  const t = (key, vars) => I18N.t(key, vars);
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  let services = [];
  let servicesLoaded = false;
  let current = null;
  let stepIndex = 0;
  let docsShown = false;
  let answerBuilder = null;   // lets the answer be re-written when the language changes
  let recognition = null;
  let listening = false;
  let starting = false;       // waiting for the microphone permission
  let webCtl = null;          // AbortController of the running internet lookup
  let serviceFilter = '';

  /* ---------- Language helpers ---------- */
  const isHi = () => I18N.get() === 'hi';
  const stepsFor = s => (isHi() ? s.steps_hi : s.steps_en);
  const docsFor = s => (isHi() ? s.docs_hi : s.docs_en);
  const nameFor = s => (isHi() ? s.name_hi : s.name_en);

  // Lower-case, drop punctuation and the Devanagari nukta so that
  // "दस्तावेज़" and "दस्तावेज" (different speech engines) both match.
  function norm(s) {
    if (window.janavaniNormalize) return window.janavaniNormalize(s);
    return String(s || '').toLowerCase().replace(/[।|.,?!;:'"“”‘’()\-]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  /* ---------- Output: text and voice together ---------- */
  function clearSources() {
    const list = $('sources');
    list.innerHTML = '';
    list.classList.add('hidden');
  }

  function show(builder, opts) {
    answerBuilder = typeof builder === 'function' ? builder : () => builder;
    const text = answerBuilder();
    $('answer').textContent = text;
    clearSources();
    Speech.speak(text, opts);
  }

  function showBanner(msg) {
    const b = $('banner');
    b.textContent = msg;
    b.classList.remove('hidden');
  }

  function hideBanner() {
    $('banner').classList.add('hidden');
  }

  function refreshVoiceBanner() {
    if (Speech.hasVoice(I18N.speechLang()) === false) showBanner(t('banner.noVoice'));
    else hideBanner();
  }

  /* ==========================================================
     INTERNET LOOKUP  (used when nothing predefined matches)
     ========================================================== */
  function searchLinkSource(q) {
    return {
      title: t('web.browserSearch'),
      url: 'https://www.google.com/search?q=' + encodeURIComponent(q + ' India official'),
      official: false
    };
  }

  function cancelLookup() {
    if (webCtl) { webCtl.abort(); webCtl = null; }
  }

  async function lookupOnline(question, opts) {
    opts = opts || {};
    const q = String(question || '').replace(/\s+/g, ' ').trim();
    if (q.length < 3) return show(() => t('msg.notUnderstood'), { interrupt: true });

    cancelLookup();
    const ctl = new AbortController();
    webCtl = ctl;

    window.janavaniRouter.go('home');
    $('choices').innerHTML = '';
    show(() => t('web.searching'), { interrupt: true });
    $('status').textContent = t('web.searching');
    $('webBtn').disabled = true;

    const res = await Web.ask(q, { context: opts.context || '', lang: I18N.get(), signal: ctl.signal });

    if (webCtl !== ctl) return;           // a newer question replaced this one
    webCtl = null;
    $('webBtn').disabled = false;
    $('status').textContent = '';
    if (res.error === 'aborted') return;

    if (res.ok && res.answer) {
      const body = res.answer;
      const official = !!res.official_found;
      show(() => (official ? t('web.introOfficial') : t('web.introOther')) + ' ' + body + ' ' + t('web.verify'),
        { interrupt: true });
      Web.renderSources($('sources'), (res.sources || []).concat([searchLinkSource(q)]));
    } else {
      const key = Web.errorKey(res);
      show(() => t(key), { interrupt: true });
      Web.renderSources($('sources'), [searchLinkSource(q)]);
    }
  }

  /* ==========================================================
     SERVICES
     ========================================================== */
  async function loadServices() {
    try {
      const res = await fetch('/api/services');
      services = await res.json();
    } catch (e) {
      services = [];
    }
    servicesLoaded = true;
    renderServiceCards();
  }

  function serviceMatchesFilter(s, q) {
    if (!q) return true;
    const hay = [s.name_hi, s.name_en].concat(s.synonyms || []).map(norm);
    return hay.some(h => h.includes(q));
  }

  function renderServiceCards() {
    if (!servicesLoaded) return;
    const box = $('serviceList');
    box.innerHTML = '';
    if (!services.length) {
      const p = document.createElement('p');
      p.textContent = t('svc.empty');
      box.append(p);
      return;
    }

    const q = norm(serviceFilter);
    const shown = services.filter(s => serviceMatchesFilter(s, q));
    $('serviceCount').textContent = t('svc.count', { n: shown.length, total: services.length });

    if (!shown.length) {
      const card = document.createElement('div');
      card.className = 'card';
      const p = document.createElement('p');
      p.textContent = t('svc.noMatch');
      const btn = document.createElement('button');
      btn.className = 'primary';
      btn.textContent = t('svc.askWeb', { q: serviceFilter.trim() });
      btn.addEventListener('click', () => lookupOnline(serviceFilter.trim()));
      card.append(p, btn);
      box.append(card);
      return;
    }

    shown.forEach(s => {
      const card = document.createElement('div');
      card.className = 'card service-card';
      const h = document.createElement('h3');
      h.textContent = nameFor(s);
      const p = document.createElement('p');
      p.textContent = isHi() ? s.name_en : s.name_hi;
      const row = document.createElement('div');
      row.className = 'row';

      const btn = document.createElement('button');
      btn.className = 'primary';
      btn.textContent = t('svc.start');
      btn.setAttribute('aria-label', t('svc.startAria', { name: nameFor(s) }));
      btn.addEventListener('click', () => startService(s));

      const more = document.createElement('button');
      more.textContent = t('web.more');
      more.setAttribute('aria-label', t('web.moreAria', { name: nameFor(s) }));
      more.addEventListener('click', () => askAboutService(s));

      row.append(btn, more);
      card.append(h, p, row);
      box.append(card);
    });
  }

  function askAboutService(s) {
    current = s;                 // so "next / documents" keep working afterwards
    stepIndex = 0;
    docsShown = false;
    $('docList').innerHTML = '';
    lookupOnline(`${s.name_en} how to apply documents required fees`, { context: '' });
  }

  /* ---------- Buttons under the steps: portal + internet ---------- */
  function renderServiceExtras() {
    const box = $('choices');
    box.innerHTML = '';
    if (!current) return;
    const a = document.createElement('a');
    a.className = 'btn-link';
    a.href = current.portal;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = t('svc.portal');
    const b = document.createElement('button');
    b.textContent = t('web.more');
    b.addEventListener('click', () => askAboutService(current));
    box.append(a, b);
  }

  function renderChoices(list) {
    const box = $('choices');
    box.innerHTML = '';
    list.forEach(s => {
      const b = document.createElement('button');
      b.textContent = nameFor(s);
      b.addEventListener('click', () => startService(s, true));
      box.append(b);
    });
  }

  /* ---------- Navigation to the steps ---------- */
  function goToSteps() {
    window.janavaniRouter.go('home');
    const title = $('stepTitle');
    title.setAttribute('tabindex', '-1');
    setTimeout(() => {
      title.scrollIntoView({ behavior: 'smooth', block: 'start' });
      title.focus({ preventScroll: true });
    }, 200);
  }

  /* ---------- Steps as text ---------- */
  function renderSteps() {
    const steps = stepsFor(current);
    const list = document.createElement('ol');
    list.className = 'step-list';
    steps.forEach((txt, i) => {
      const li = document.createElement('li');
      li.textContent = txt;
      if (i === stepIndex) {
        li.className = 'current';
        li.setAttribute('aria-current', 'step');
      } else if (i < stepIndex) {
        li.className = 'done';
      }
      list.append(li);
    });
    $('stepText').innerHTML = '';
    $('stepText').append(list);
    $('stepTitle').textContent = `${nameFor(current)} (${stepIndex + 1}/${steps.length})`;
  }

  /* ---------- Steps: text and voice together ---------- */
  function speakCurrentStep(intro) {
    const svc = current;
    const idx = stepIndex;
    renderSteps();
    show(() => {
      const line = t('msg.step', { n: idx + 1, text: stepsFor(svc)[idx] });
      return intro ? t('msg.understood', { name: nameFor(svc) }) + ' ' + line : line;
    }, { interrupt: true });
  }

  function startService(s, intro) {
    cancelLookup();
    current = s;
    stepIndex = 0;
    docsShown = false;
    $('docList').innerHTML = '';
    goToSteps();
    speakCurrentStep(!!intro);
    renderServiceExtras();
  }

  function needService() {
    show(() => t('msg.chooseFirst'), { interrupt: true });
  }

  function nextStep() {
    if (!current) return needService();
    const steps = stepsFor(current);
    if (stepIndex < steps.length - 1) {
      stepIndex++;
      speakCurrentStep(false);
    } else {
      renderSteps();
      show(() => t('msg.lastStep'), { interrupt: true });
    }
  }

  function prevStep() {
    if (!current) return needService();
    if (stepIndex > 0) {
      stepIndex--;
      speakCurrentStep(false);
    } else {
      show(() => t('msg.firstStep'), { interrupt: true });
    }
  }

  function renderDocs() {
    const box = $('docList');
    const ticked = Array.from(box.querySelectorAll('input')).map(cb => cb.checked);
    box.innerHTML = '';
    docsFor(current).forEach((d, i) => {
      const label = document.createElement('label');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !!ticked[i];
      label.append(cb, ' ', d);
      box.append(label);
    });
  }

  function showDocs() {
    if (!current) return needService();
    const svc = current;
    docsShown = true;
    renderDocs();
    show(() => t('msg.docsIntro') + docsFor(svc).join(t('msg.docSep')), { interrupt: true });
  }

  function resetConversation() {
    cancelLookup();
    if (listening) cancelListening();
    current = null;
    stepIndex = 0;
    docsShown = false;
    $('stepText').textContent = '';
    $('stepTitle').textContent = t('home.steps');
    $('docList').innerHTML = '';
    $('choices').innerHTML = '';
    $('inputBox').value = '';
    $('webBtn').disabled = false;
    show(() => t('msg.hello'), { interrupt: true });
  }

  /* ==========================================================
     UNDERSTANDING TYPED OR SPOKEN TEXT
     ========================================================== */
  // Voice commands in Hindi, Hinglish and English.
  const COMMANDS = {
    stop:   ['रुको', 'रुकिए', 'रुक जाओ', 'बंद', 'चुप', 'stop', 'ruko', 'ruk', 'band', 'quiet', 'स्टॉप'],
    fresh:  ['नई बातचीत', 'नया', 'नई', 'new', 'naya', 'nayi', 'restart', 'reset', 'न्यू'],
    repeat: ['फिर से', 'दोबारा', 'दोहराओ', 'दोहराएं', 'repeat', 'again', 'phir se', 'fir se', 'dobara', 'dohrao', 'रिपीट', 'अगेन'],
    prev:   ['पिछला', 'पिछली', 'पीछे', 'वापस', 'previous', 'back', 'pichla', 'piche', 'peeche', 'wapas', 'बैक', 'प्रीवियस'],
    next:   ['अगला', 'अगली', 'आगे', 'next', 'agla', 'agle', 'aage', 'continue', 'नेक्स्ट'],
    docs:   ['दस्तावेज', 'दस्तावेजों', 'दस्तावेज सूची', 'कागज', 'कागजात', 'कागज़ात', 'डॉक्यूमेंट', 'डॉक्यूमेंट्स', 'document', 'documents', 'docs', 'kagaz', 'kagzat', 'dastavez']
  };
  const COMMAND_ORDER = ['stop', 'fresh', 'repeat', 'prev', 'next', 'docs'];
  const STEP_COMMANDS = ['repeat', 'prev', 'next', 'docs'];
  const CMD_NORM = {};
  Object.keys(COMMANDS).forEach(k => { CMD_NORM[k] = COMMANDS[k].map(norm); });

  function hasCommand(text, id) {
    const padded = ' ' + norm(text) + ' ';
    return CMD_NORM[id].some(w => padded.includes(' ' + w + ' '));
  }

  function findCommand(alts) {
    for (const id of COMMAND_ORDER) {
      if (alts.some(a => hasCommand(a, id))) return id;
    }
    return null;
  }

  function runCommand(id) {
    if (id === 'next') nextStep();
    else if (id === 'prev') prevStep();
    else if (id === 'repeat') { if (current) speakCurrentStep(false); else needService(); }
    else if (id === 'docs') showDocs();
    else if (id === 'stop') Speech.stop();
    else if (id === 'fresh') resetConversation();
  }

  function matchService(alts, list) {
    return window.matchService ? window.matchService(alts, list) : { service: null, score: 0, candidates: [] };
  }

  const tokenCount = s => norm(s).split(' ').filter(Boolean).length;

  /* The one entry point for voice, typed text (and the scan page).
     1. a predefined service  ->  step-by-step help
     2. a short command (next / back / repeat / documents ...)
     3. anything else         ->  automatic internet lookup                      */
  function handleQuestion(input, opts) {
    opts = opts || {};
    const alts = (Array.isArray(input) ? input : [input])
      .map(a => String(a || '').trim())
      .filter(Boolean);
    if (!alts.length) return;

    if (!opts.forceWeb) {
      const best = matchService(alts, services);
      const words = Math.min.apply(null, alts.map(tokenCount));

      // 1. Is the person naming a service?
      if (best.service && best.score >= 2) {
        if (best.tie && best.candidates && best.candidates.length > 1) {
          const names = best.candidates.map(nameFor).join(', ');
          show(() => t('msg.which', { names }), { interrupt: true });
          renderChoices(best.candidates);
          return;
        }
        startService(best.service, true);
        // "जन्म प्रमाण पत्र के दस्तावेज़" -> also show the document list
        if (alts.some(a => hasCommand(a, 'docs'))) showDocs();
        return;
      }

      // A generic word only ("certificate"): ask which one.
      if (best.service && best.candidates && best.candidates.length > 1 && words <= 2) {
        const names = best.candidates.map(nameFor).join(', ');
        show(() => t('msg.which', { names }), { interrupt: true });
        renderChoices(best.candidates);
        return;
      }

      // 2. Is it a short command like next / back / repeat?
      const cmd = words <= 4 ? findCommand(alts) : null;
      const needsService = cmd && STEP_COMMANDS.includes(cmd) && !current;
      if (cmd && !(needsService && words > 2)) return runCommand(cmd);
    }

    // 3. Not predefined -> search the internet automatically.
    // A short follow-up while a service is open is searched together with that service name.
    const q = alts[0];
    const context = current && tokenCount(q) <= 6 ? current.name_en : '';
    lookupOnline(q, { context });
  }

  /* ==========================================================
     MICROPHONE
     ========================================================== */
    /* ---------- Microphone (live text + waves) ---------- */
    function setListening(on) {
      $('micWrap').classList.toggle('listening', on);
      $('micLabel').textContent = on
        ? (lang === 'hi' ? 'सुन रहा हूँ...' : 'Listening...')
        : (lang === 'hi' ? 'बोलने के लिए दबाएँ' : 'Tap to speak');
    }
  
    function listen() {
      if (synth) synth.cancel();
      if (!SR) {
        $('banner').textContent = 'इस ब्राउज़र में बोलकर पूछना उपलब्ध नहीं है। नीचे लिखें।';
        $('banner').classList.remove('hidden');
        return;
      }
  
      const rec = new SR();
      rec.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
      rec.continuous = false;
      rec.interimResults = true;      // show words as they are spoken
      rec.maxAlternatives = 3;
  
      let finalText = '';
      let failed = false;
  
      rec.onresult = e => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const t = e.results[i][0].transcript;
          if (e.results[i].isFinal) finalText += t;
          else interim += t;
        }
        $('inputBox').value = (finalText + interim).trim();
      };
  
      rec.onerror = e => {
        failed = true;
        $('status').textContent = e.error === 'no-speech'
          ? (lang === 'hi' ? 'मुझे ठीक से सुनाई नहीं दिया। कृपया धीरे और साफ़ बोलिए।' : 'I could not hear you. Please speak slowly.')
          : (lang === 'hi' ? 'माइक्रोफ़ोन उपलब्ध नहीं है। कृपया लिखकर आगे बढ़ें।' : 'Microphone not available. Please type instead.');
      };
  
      rec.onend = () => {
        setListening(false);
        const text = finalText.trim();
        finalText = '';
        if (text) {
          $('status').textContent = '';
          handleQuestion(text);
        } else if (!failed) {
          $('status').textContent = lang === 'hi'
            ? 'कुछ सुनाई नहीं दिया। फिर से दबाएँ।'
            : 'Nothing heard. Tap again.';
        }
      };
  
      $('status').textContent = '';
      setListening(true);
      rec.start();
    }

  function errorMessage(code) {
    if (code === 'no-speech') return t('err.noSpeech');
    if (code === 'not-allowed' || code === 'service-not-allowed') {
      return window.isSecureContext ? t('err.denied') : t('err.insecure');
    }
    if (code === 'audio-capture') return t('err.noMic');
    if (code === 'network') return t('err.network');
    if (code === 'language-not-supported') return t('err.lang');
    return t('err.generic');
  }

  function setStatus(msg, speak) {
    $('status').textContent = msg;
    if (msg && speak) Speech.speak(msg, { interrupt: true });
  }

  // Ask for the microphone first. Gives a clear message when it is blocked or missing,
  // and wakes the microphone on phones where speech recognition otherwise stays silent.
  async function ensureMic() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return null;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(tr => tr.stop());
      return null;
    } catch (e) {
      if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) return 'not-allowed';
      if (e && (e.name === 'NotFoundError' || e.name === 'OverconstrainedError')) return 'audio-capture';
      return null;     // let speech recognition try anyway
    }
  }

  function finishListening() {
    if (recognition) { try { recognition.stop(); } catch (e) { /* ignore */ } }
  }

  function cancelListening() {
    if (!recognition) return;
    recognition.cancelled = true;
    try { recognition.abort(); } catch (e) { /* ignore */ }
  }

  async function listen() {
    // Pressing the mic again while listening = "I am done speaking".
    if (listening) return finishListening();
    if (starting) return;

    Speech.stop();   // the mic press stops old speech so the mic does not hear it

    if (!SR) { showBanner(t('banner.noSR')); return; }
    if (!window.isSecureContext) { showBanner(t('err.insecure')); return; }
    hideBanner();

    starting = true;
    setStatus(t('mic.starting'));
    const permError = await ensureMic();
    starting = false;
    if (permError) { setStatus(errorMessage(permError), true); return; }

    const rec = new SR();
    recognition = rec;
    rec.lang = I18N.speechLang();
    rec.continuous = true;          // keeps listening until "Finish speaking" is pressed
    rec.interimResults = true;      // shows the words while the person is speaking
    rec.maxAlternatives = 3;

    let latest = { text: '', alts: [] };
    let errorCode = null;

    rec.onresult = e => {
      const parts = [];
      for (let i = 0; i < e.results.length; i++) parts.push(e.results[i][0].transcript.trim());
      const text = parts.join(' ').replace(/\s+/g, ' ').trim();
      const alts = [text];
      if (e.results.length === 1) {
        for (let j = 1; j < e.results[0].length; j++) alts.push(e.results[0][j].transcript.trim());
      }
      latest = { text, alts };
      $('inputBox').value = text;                 // live text so the person can see what was heard
      setStatus(t('mic.hearing'));
    };

    rec.onerror = e => { errorCode = e.error; };

    rec.onend = () => {
      if (recognition === rec) {
        recognition = null;
        listening = false;
        setListeningUI();
      }
      if (rec.silent) { setStatus(''); return; }               // stopped on purpose (language switch)
      if (rec.cancelled) { setStatus(t('mic.cancelled')); return; }

      const text = latest.text.trim();
      if (text) {                                              // Finish pressed, or the browser ended it
        setStatus('');
        $('inputBox').value = text;
        handleQuestion(latest.alts);
        return;
      }
      let msg = t('err.noSpeech');
      if (errorCode && errorCode !== 'aborted' && errorCode !== 'no-speech') msg = errorMessage(errorCode);
      setStatus(msg, true);
    };

    try {
      rec.start();
      listening = true;
      setListeningUI();
      setStatus(t('mic.listenHint'));
    } catch (e) {
      recognition = null;
      listening = false;
      setListeningUI();
      setStatus(t('err.generic'), true);
    }
  }

  /* ---------- Buttons ---------- */
  function submitTyped() {
    const v = $('inputBox').value.trim();
    if (v) handleQuestion([v]);
  }

  function submitWeb() {
    const v = $('inputBox').value.trim();
    if (v) handleQuestion([v], { forceWeb: true });
    else setStatus(t('web.needQuestion'), true);
  }

  $('micBtn').addEventListener('click', listen);
  $('finishBtn').addEventListener('click', finishListening);
  $('cancelListenBtn').addEventListener('click', cancelListening);
  $('sendBtn').addEventListener('click', submitTyped);
  $('webBtn').addEventListener('click', submitWeb);
  $('inputBox').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      submitTyped();
    }
  });
  $('nextBtn').addEventListener('click', nextStep);
  $('prevBtn').addEventListener('click', prevStep);
  $('repeatBtn').addEventListener('click', () => { if (current) speakCurrentStep(false); else needService(); });
  $('docsBtn').addEventListener('click', showDocs);
  $('playBtn').addEventListener('click', () => Speech.speak($('answer').textContent, { interrupt: true }));
  $('pauseBtn').addEventListener('click', () => Speech.pause());
  $('resumeBtn').addEventListener('click', () => Speech.resume());
  $('stopBtn').addEventListener('click', () => Speech.stop());
  $('newBtn').addEventListener('click', resetConversation);

  // Services page search box
  $('serviceSearch').addEventListener('input', e => {
    serviceFilter = e.target.value;
    renderServiceCards();
  });
  $('serviceSearch').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = serviceFilter.trim();
    if (!q) return;
    const shown = services.filter(s => serviceMatchesFilter(s, norm(q)));
    if (!shown.length) lookupOnline(q);
    else if (shown.length === 1) startService(shown[0]);
  });

  // "सुनें" buttons on the How-to-use page
  document.querySelectorAll('.listen').forEach(btn => {
    btn.addEventListener('click', () => {
      Speech.speak(t(btn.dataset.i18nSay), { interrupt: true });
    });
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      Speech.stop();
      if (listening) cancelListening();
    }
  });

  /* ---------- Language switch ---------- */
  $('langBtn').addEventListener('click', () => I18N.toggle());

  I18N.onChange(() => {
    // Static text was already swapped by i18n.js. Re-draw the dynamic parts.
    if (recognition) {
      recognition.silent = true;
      try { recognition.abort(); } catch (e) { /* ignore */ }
    }
    renderServiceCards();
    if (current) {
      renderSteps();
      renderServiceExtras();
      if (docsShown) renderDocs();
    } else {
      $('stepTitle').textContent = t('home.steps');
    }
    if (answerBuilder) $('answer').textContent = answerBuilder();
    $('status').textContent = '';
    setListeningUI();
    refreshVoiceBanner();
    Speech.speak(t('lang.changed'), { interrupt: true });
  });

  /* ---------- Settings: voice speed ---------- */
  const rateRange = $('rateRange');
  rateRange.value = Speech.getRate();
  rateRange.addEventListener('input', e => Speech.setRate(e.target.value));

  /* ---------- Shared with the scan page ---------- */
  window.janavaniApp = {
    getServices: () => services,
    startService,
    lookupOnline,
    nameFor,
    // best confident service for a piece of text (used by the document scanner)
    matchText(text) {
      const r = matchService([text], services);
      return r.service && r.score >= 2 && !r.tie ? r.service : null;
    }
  };

  /* ---------- Start ---------- */
  setListeningUI();
  Speech.onVoicesChanged(refreshVoiceBanner);
  setTimeout(refreshVoiceBanner, 1500);
  loadServices();
})();
