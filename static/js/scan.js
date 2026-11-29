(function () {
  const $ = id => document.getElementById(id);
  const I18N = window.janavaniI18n;
  const Speech = window.janavaniSpeech;
  const OCR = window.janavaniOCR;
  const Web = window.janavaniWeb;
  const t = (key, vars) => I18N.t(key, vars);

  const canvas = $('canvas');
  const video = $('video');
  let stream = null;
  let webCtl = null;

  // Fallback names if the document is not one of the services in services.json
  const DOC_TYPES = [
    { re: /जन्म|birth/i, key: 'doc.birth' },
    { re: /मृत्यु|death/i, key: 'doc.death' },
    { re: /आय|income/i, key: 'doc.income' },
    { re: /जाति|caste/i, key: 'doc.caste' },
    { re: /राशन|ration/i, key: 'doc.ration' }
  ];

  // Only lines that look like a document heading are ever used for the internet search.
  // This keeps names and addresses out of the query.
  const HEADING_WORDS = /certificate|card|licen[cs]e|permit|passport|receipt|bill|notice|application|form|registration|pension|scholarship|policy|challan|ration|प्रमाण|पत्र|कार्ड|लाइसेंस|लाइसेन्स|पासपोर्ट|रसीद|बिल|आवेदन|पंजीकरण|पेंशन|छात्रवृत्ति|चालान|राशन|सर्टिफिकेट/i;

  /* ---------- Helpers ---------- */
  function setStatus(key) {
    const text = t(key);
    $('docResult').textContent = text;
    Speech.speak(text, { interrupt: true });
  }

  // Hides any 12-digit number, showing only the last four digits.
  function maskIds(text) {
    return text.replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g,
      m => 'XXXX XXXX ' + m.replace(/\s/g, '').slice(-4));
  }

  function stopCamera() {
    if (stream) {
      stream.getTracks().forEach(tr => tr.stop());
      stream = null;
    }
    video.classList.add('hidden');
    $('snapBtn').classList.add('hidden');
  }

  function clearInternetPart() {
    if (webCtl) { webCtl.abort(); webCtl = null; }
    $('scanWebAnswer').textContent = '';
    $('scanSources').innerHTML = '';
    $('scanSources').classList.add('hidden');
    $('scanActions').innerHTML = '';
  }

  // A short, privacy-safe search phrase from the document heading.
  function deriveQuery(text) {
    const lines = text.split(/\n+/).map(l => l.trim()).filter(Boolean);
    const picks = [];
    for (const line of lines) {
      if (/\d/.test(line)) continue;                       // never lines with numbers
      if (line.length < 4 || line.length > 80) continue;
      if (!HEADING_WORDS.test(line)) continue;
      const clean = line.replace(/[^A-Za-z\u0900-\u097F\s]/g, ' ').replace(/\s+/g, ' ').trim();
      if (clean) picks.push(clean);
      if (picks.length === 2) break;
    }
    return picks.join(' ').slice(0, 120);
  }

  /* ---------- OCR ---------- */
  async function runOcr(c) {
    clearInternetPart();
    const bar = $('ocrProgress');

    if (OCR) {
      const q = OCR.assess(c);
      if (q.tooSmall || q.dark || q.blurry) return setStatus('scan.blurry');
    }
    if (typeof Tesseract === 'undefined') return setStatus('scan.noOcr');

    bar.classList.remove('hidden');
    bar.value = 0;
    try {
      let text;
      if (OCR) {
        const res = await OCR.recognize(OCR.prepare(c), (st, p) => {
          if (st === 'recognizing text') bar.value = p;
        });
        text = res.text;
      } else {
        const res = await Tesseract.recognize(c, 'eng+hin', {
          logger: m => { if (m.status === 'recognizing text') bar.value = m.progress; }
        });
        text = res.data.text.trim();
      }
      if (!text) return setStatus('scan.failed');
      $('ocrText').value = text;
      setStatus('scan.done');
    } catch (e) {
      setStatus('scan.failed');
    } finally {
      bar.classList.add('hidden');
    }
  }

  /* ---------- Camera ---------- */
  $('camBtn').addEventListener('click', async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } }
      });
      video.srcObject = stream;
      video.classList.remove('hidden');
      $('snapBtn').classList.remove('hidden');
    } catch (e) {
      setStatus('scan.noCam');
    }
  });

  $('snapBtn').addEventListener('click', () => {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    stopCamera();
    runOcr(canvas);
  });

  /* ---------- Upload ---------- */
  $('scanFile').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d').drawImage(img, 0, 0);
      URL.revokeObjectURL(img.src);
      runOcr(canvas);
    };
    img.onerror = () => setStatus('scan.failed');
    img.src = URL.createObjectURL(file);
  });

  /* ---------- Internet lookup for a scanned document ---------- */
  async function searchInternet(query) {
    const q = String(query || '').trim();
    if (q.length < 3) {
      $('scanWebAnswer').textContent = t('scan.noQuery');
      return;
    }
    if (webCtl) webCtl.abort();
    const ctl = new AbortController();
    webCtl = ctl;
    $('scanSources').classList.add('hidden');
    $('scanWebAnswer').textContent = t('scan.searching');
    $('scanWebBtn').disabled = true;

    const res = await Web.ask(q, { lang: I18N.get(), signal: ctl.signal });
    if (webCtl !== ctl) return;
    webCtl = null;
    $('scanWebBtn').disabled = false;
    if (res.error === 'aborted') return;

    const link = {
      title: t('web.browserSearch'),
      url: 'https://www.google.com/search?q=' + encodeURIComponent(q + ' India official'),
      official: false
    };
    if (res.ok && res.answer) {
      const text = (res.official_found ? t('web.introOfficial') : t('web.introOther')) +
        ' ' + res.answer + ' ' + t('web.verify');
      $('scanWebAnswer').textContent = text;
      Web.renderSources($('scanSources'), (res.sources || []).concat([link]));
      Speech.speak(text, { interrupt: true });
    } else {
      const text = t(Web.errorKey(res));
      $('scanWebAnswer').textContent = text;
      Web.renderSources($('scanSources'), [link]);
      Speech.speak(text, { interrupt: true });
    }
  }

  $('scanWebBtn').addEventListener('click', () => searchInternet($('scanQuery').value));

  /* ---------- Explain ---------- */
  $('explainBtn').addEventListener('click', () => {
    const raw = $('ocrText').value.trim();
    if (!raw) return setStatus('scan.needText');
    clearInternetPart();

    const text = maskIds(raw);
    $('ocrText').value = text;

    const fields = [];
    text.split(/\n+/).map(l => l.trim()).filter(Boolean).forEach(line => {
      const m = line.match(/^([^:]{2,30}):\s*(.+)$/);
      if (m) fields.push(`${m[1].trim()}: ${m[2].trim()}`);
    });
    const warning = t('scan.warning');
    $('docResult').textContent = fields.length
      ? fields.slice(0, 8).map(f => `${f} (${warning})`).join('\n')
      : t('scan.noFields');

    // 1. Is it one of our predefined services?
    const App = window.janavaniApp;
    const svc = App ? App.matchText(text) : null;
    if (svc) {
      const name = App.nameFor(svc);
      const msg = t('scan.foundService', { name });
      Speech.speak(msg, { interrupt: true });
      const b = document.createElement('button');
      b.className = 'primary';
      b.textContent = t('scan.showSteps');
      b.addEventListener('click', () => App.startService(svc, true));
      $('scanActions').append(b);
      $('scanQuery').value = svc.name_en;
      return;
    }

    // 2. Known kind of document, but not a service
    const found = DOC_TYPES.find(d => d.re.test(text));
    Speech.speak(found
      ? t('scan.foundDoc', { name: t(found.key) })
      : t('scan.unknownDoc'), { interrupt: true });

    // 3. Not predefined -> search the internet automatically with the document heading
    const query = deriveQuery(text) || (found ? t(found.key) : '');
    $('scanQuery').value = query;
    if (query) searchInternet(query);
    else $('scanWebAnswer').textContent = t('scan.noQuery');
  });

  I18N.onChange(() => { $('scanActions').innerHTML = ''; });
  window.addEventListener('beforeunload', stopCamera);
})();
