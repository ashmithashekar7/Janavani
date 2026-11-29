(function () {
    const $ = id => document.getElementById(id);
    const canvas = $('canvas');
    const video = $('video');
    let stream = null;
  
    const DOC_TYPES = [
      { re: /जन्म|birth/i, name: 'जन्म प्रमाण पत्र' },
      { re: /मृत्यु|death/i, name: 'मृत्यु प्रमाण पत्र' },
      { re: /आय|income/i, name: 'आय प्रमाण पत्र' },
      { re: /जाति|caste/i, name: 'जाति प्रमाण पत्र' },
      { re: /राशन|ration/i, name: 'राशन कार्ड' }
    ];
  
    /* ---------- Helpers ---------- */
    function speak(text) {
      if (!window.speechSynthesis || !text) return;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'hi-IN';
      u.rate = 0.9;
      speechSynthesis.speak(u);
    }
  
    function setStatus(text) {
      $('docResult').textContent = text;
      speak(text);
    }
  
    // Hides any 12-digit number, showing only the last four digits.
    function maskIds(text) {
      return text.replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g,
        m => 'XXXX XXXX ' + m.replace(/\s/g, '').slice(-4));
    }
  
    function stopCamera() {
      if (stream) {
        stream.getTracks().forEach(t => t.stop());
        stream = null;
      }
      video.classList.add('hidden');
      $('snapBtn').classList.add('hidden');
    }
  
    function brightness(c) {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let sum = 0, n = 0;
      for (let i = 0; i < d.length; i += 40) {
        sum += d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
        n++;
      }
      return sum / n;
    }
  
    /* ---------- OCR ---------- */
    async function runOcr(c) {
      if (c.width < 300 || c.height < 300 || brightness(c) < 60) {
        return setStatus('फोटो धुंधली या अंधेरी लग रही है। रोशनी में, सीधा और पास से नई फोटो लें।');
      }
      if (typeof Tesseract === 'undefined') {
        return setStatus('स्कैन अभी उपलब्ध नहीं है। आप टेक्स्ट लिखकर भी पूछ सकते हैं।');
      }
  
      const bar = $('ocrProgress');
      bar.classList.remove('hidden');
      bar.value = 0;
      try {
        const res = await Tesseract.recognize(c, 'eng+hin', {
          logger: m => { if (m.status === 'recognizing text') bar.value = m.progress; }
        });
        $('ocrText').value = res.data.text.trim();
        setStatus('टेक्स्ट मिल गया। इसे जाँचकर सुधार लें, फिर समझाएँ दबाएँ।');
      } catch (e) {
        setStatus('फोटो से टेक्स्ट नहीं पढ़ा जा सका। नई फोटो लें या टेक्स्ट लिखें।');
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
        setStatus('कैमरा उपलब्ध नहीं है। आप फोटो अपलोड कर सकते हैं या टेक्स्ट लिख सकते हैं।');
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
      img.src = URL.createObjectURL(file);
    });
  
    /* ---------- Explain ---------- */
    $('explainBtn').addEventListener('click', () => {
      const raw = $('ocrText').value.trim();
      if (!raw) return setStatus('पहले फोटो से टेक्स्ट लें या टेक्स्ट लिखें।');
  
      const text = maskIds(raw);
      $('ocrText').value = text;
  
      const fields = [];
      text.split(/\n+/).map(l => l.trim()).filter(Boolean).forEach(line => {
        const m = line.match(/^([^:]{2,30}):\s*(.+)$/);
        if (m) fields.push(`${m[1].trim()}: ${m[2].trim()}`);
      });
  
      const found = DOC_TYPES.find(d => d.re.test(text));
      const warning = 'OCR से पढ़ा गया, गलत हो सकता है।';
      $('docResult').textContent = fields.length
        ? fields.slice(0, 8).map(f => `${f} (${warning})`).join('\n')
        : 'पढ़ा नहीं जा सका।';
  
      speak(found
        ? `यह ${found.name} से मिलता-जुलता दस्तावेज़ लगता है। नीचे के फ़ील्ड OCR से पढ़े गए हैं, इसलिए गलत हो सकते हैं।`
        : 'दस्तावेज़ का प्रकार पहचाना नहीं जा सका। नीचे के फ़ील्ड OCR से पढ़े गए हैं, इसलिए गलत हो सकते हैं।');
    });
  
    window.addEventListener('beforeunload', stopCamera);
  })();