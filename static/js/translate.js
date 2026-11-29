/* ==========================================================
   Translate page.
   - Photos are read in the browser with OCR (nothing is uploaded).
   - PDFs are read in the browser with pdf.js (loaded only when needed).
     Text PDFs use the text layer; scanned PDFs are OCR-ed (first 3 pages).
   - Only the text shown in the box is sent to /api/translate when the
     person presses "Translate".
   ========================================================== */
(function () {
  const $ = id => document.getElementById(id);
  const I18N = window.janavaniI18n;
  const OCR = window.janavaniOCR;
  const Speech = window.janavaniSpeech;
  const t = (key, vars) => I18N.t(key, vars);

  const MAX_BYTES = 5 * 1024 * 1024;
  const MAX_CHARS = 6000;
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

  let busy = false;

  function status(key, vars, speak) {
    const text = t(key, vars);
    $('translateStatus').textContent = text;
    if (speak) Speech.speak(text, { interrupt: true });
  }

  function setBusy(on) {
    busy = on;
    $('translateBtn').disabled = on;
    $('translateFile').disabled = on;
  }

  function progress(value) {
    const bar = $('translateProgress');
    if (value === null) { bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    bar.value = value;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) return resolve();
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error('script-load-failed'));
      document.head.append(s);
    });
  }

  function imageToCanvas(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext('2d').drawImage(img, 0, 0);
        URL.revokeObjectURL(img.src);
        resolve(c);
      };
      img.onerror = () => reject(new Error('bad-image'));
      img.src = URL.createObjectURL(file);
    });
  }

  async function ocrCanvas(c) {
    const prepared = OCR.prepare(c);
    const res = await OCR.recognize(prepared, (st, p) => {
      if (st === 'recognizing text') progress(p);
    });
    return res.text;
  }

  async function readPdf(file) {
    await loadScript(PDFJS);
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
    const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages = Math.min(pdf.numPages, 5);

    // 1. text layer (fast, exact)
    let text = '';
    for (let i = 1; i <= pages; i++) {
      status('tr.pdfPage', { n: i, total: pages });
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      text += content.items.map(it => it.str + (it.hasEOL ? '\n' : ' ')).join('') + '\n';
    }
    if (text.replace(/\s/g, '').length >= 30) return text;

    // 2. scanned PDF: draw each page and read it with OCR
    text = '';
    const ocrPages = Math.min(pdf.numPages, 3);
    for (let i = 1; i <= ocrPages; i++) {
      status('tr.pdfPage', { n: i, total: ocrPages });
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 2 });
      const c = document.createElement('canvas');
      c.width = viewport.width;
      c.height = viewport.height;
      await page.render({ canvasContext: c.getContext('2d'), viewport }).promise;
      text += (await ocrCanvas(c)) + '\n';
    }
    return text;
  }

  /* ---------- File chosen ---------- */
  $('translateFile').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file || busy) return;

    const isPdf = file.type === 'application/pdf';
    const isImage = file.type === 'image/jpeg' || file.type === 'image/png';
    if (!isPdf && !isImage) return status('tr.badType', null, true);
    if (file.size > MAX_BYTES) return status('tr.tooBig', null, true);

    setBusy(true);
    status('tr.reading');
    progress(0);
    try {
      let text = isPdf ? await readPdf(file) : await ocrCanvas(await imageToCanvas(file));
      text = text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
      if (!text) {
        status('tr.noText', null, true);
      } else {
        $('translateSource').value = text;
        $('translateOut').value = '';
        status('tr.readDone', null, true);
      }
    } catch (err) {
      status(isPdf ? 'tr.pdfFail' : 'tr.noText', null, true);
    } finally {
      progress(null);
      setBusy(false);
    }
  });

  /* ---------- Translate ---------- */
  $('translateBtn').addEventListener('click', async () => {
    if (busy) return;
    const text = $('translateSource').value.trim();
    if (!text) return status('tr.empty', null, true);

    setBusy(true);
    status('tr.working');
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.slice(0, MAX_CHARS), target: $('translateTarget').value })
      });
      const data = await res.json().catch(() => null);
      if (data && data.ok) {
        $('translateOut').value = data.text;
        let msg = t('tr.done');
        if (data.truncated || text.length > MAX_CHARS) msg = t('tr.truncated') + ' ' + msg;
        $('translateStatus').textContent = msg;
        Speech.speak(msg, { interrupt: true });
      } else {
        status(data && data.error === 'busy' ? 'err.web.busy' : 'tr.fail', null, true);
      }
    } catch (err) {
      status('tr.fail', null, true);
    } finally {
      setBusy(false);
    }
  });

  I18N.onChange(() => { $('translateStatus').textContent = ''; });
})();
