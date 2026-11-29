/* ==========================================================
   Janavani shared OCR (runs fully in the browser with Tesseract.js).
   The photo and the text never leave the device.

   janavaniOCR.assess(canvas)              -> { tooSmall, dark, blurry }
   janavaniOCR.prepare(canvasOrImage)      -> new canvas (resized, grey, contrast-stretched)
   janavaniOCR.recognize(canvas, onProgress) -> Promise<{ text, confidence }>
       onProgress(status, 0..1)
   ========================================================== */
(function () {
  const MAX_SIDE = 2000;      // bigger photos are shrunk (faster, same accuracy)
  const MIN_SIDE = 1400;      // small photos are enlarged (better accuracy)

  let workerPromise = null;
  let progressCb = null;
  let chain = Promise.resolve();   // one recognition at a time

  /* ---------- Photo quality ---------- */
  function grayAt(canvas, width) {
    const w = width;
    const h = Math.max(1, Math.round(canvas.height * w / canvas.width));
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const ctx = tmp.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(canvas, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    const g = new Float32Array(w * h);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      g[p] = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
    }
    return { g, w, h };
  }

  function brightness(canvas) {
    const { g } = grayAt(canvas, 200);
    let sum = 0;
    for (let i = 0; i < g.length; i++) sum += g[i];
    return sum / g.length;
  }

  // Variance of the Laplacian: low value = few sharp edges = blurry photo.
  function sharpness(canvas) {
    const { g, w, h } = grayAt(canvas, 320);
    let sum = 0, sumSq = 0, n = 0;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        const lap = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w];
        sum += lap;
        sumSq += lap * lap;
        n++;
      }
    }
    if (!n) return 0;
    const mean = sum / n;
    return sumSq / n - mean * mean;
  }

  function assess(canvas) {
    return {
      tooSmall: canvas.width < 300 || canvas.height < 300,
      dark: brightness(canvas) < 60,
      blurry: sharpness(canvas) < 40
    };
  }

  /* ---------- Preprocessing ---------- */
  function prepare(source) {
    const w0 = source.naturalWidth || source.videoWidth || source.width;
    const h0 = source.naturalHeight || source.videoHeight || source.height;
    const longest = Math.max(w0, h0);
    let scale = 1;
    if (longest > MAX_SIDE) scale = MAX_SIDE / longest;
    else if (longest < MIN_SIDE) scale = Math.min(2, MIN_SIDE / longest);

    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w0 * scale));
    c.height = Math.max(1, Math.round(h0 * scale));
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, c.width, c.height);

    // grey-scale + stretch contrast between the 1st and 99th percentile
    const img = ctx.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    const hist = new Uint32Array(256);
    for (let i = 0; i < d.length; i += 4) {
      const g = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0;
      d[i] = d[i + 1] = d[i + 2] = g;
      hist[g]++;
    }
    const total = c.width * c.height;
    let lo = 0, acc = hist[0];
    while (lo < 254 && acc < total * 0.01) { lo++; acc += hist[lo]; }
    let hi = 255;
    acc = hist[255];
    while (hi > lo + 1 && acc < total * 0.01) { hi--; acc += hist[hi]; }
    if (hi - lo > 20) {
      const k = 255 / (hi - lo);
      for (let i = 0; i < d.length; i += 4) {
        const v = Math.max(0, Math.min(255, (d[i] - lo) * k));
        d[i] = d[i + 1] = d[i + 2] = v;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  /* ---------- Recognition ---------- */
  function getWorker() {
    if (!workerPromise) {
      workerPromise = Tesseract.createWorker(['eng', 'hin'], 1, {
        logger: m => { if (progressCb) progressCb(m.status, m.progress || 0); }
      }).catch(err => { workerPromise = null; throw err; });
    }
    return workerPromise;
  }

  function recognize(canvas, onProgress) {
    if (typeof Tesseract === 'undefined') return Promise.reject(new Error('tesseract-missing'));
    const job = chain.then(async () => {
      progressCb = onProgress || null;
      try {
        const worker = await getWorker();
        const { data } = await worker.recognize(canvas);
        return { text: (data.text || '').trim(), confidence: data.confidence || 0 };
      } finally {
        progressCb = null;
      }
    });
    chain = job.catch(() => {});   // a failed job must not block the next one
    return job;
  }

  window.janavaniOCR = { assess, prepare, recognize };
})();
