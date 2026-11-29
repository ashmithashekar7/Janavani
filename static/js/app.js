(function () {
    const $ = id => document.getElementById(id);
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const synth = window.speechSynthesis;
  
    let services = [];
    let lang = 'hi';
    let rate = parseFloat(localStorage.getItem('janavani_rate')) || 0.9;
    let current = null;
    let stepIndex = 0;
  
    /* ---------- Speech output (queues, never cancels) ---------- */
    function speak(text) {
      if (!synth || !text) return;
      synth.resume();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
      u.rate = rate;
      synth.speak(u);
    }
  
    function show(text) {
      $('answer').textContent = text;
      speak(text);
    }
  
    /* ---------- Helpers ---------- */
    const stepsFor = s => (lang === 'hi' ? s.steps_hi : s.steps_en);
    const docsFor = s => (lang === 'hi' ? s.docs_hi : s.docs_en);
    const nameFor = s => (lang === 'hi' ? s.name_hi : s.name_en);
  
    /* ---------- Services ---------- */
    async function loadServices() {
      try {
        const res = await fetch('/api/services');
        services = await res.json();
      } catch (e) {
        services = [];
      }
      renderServiceCards();
    }
  
    function renderServiceCards() {
      const box = $('serviceList');
      box.innerHTML = '';
      services.forEach(s => {
        const card = document.createElement('div');
        card.className = 'card service-card';
        card.innerHTML = `<h3>${s.name_hi}</h3><p>${s.name_en}</p>`;
        const btn = document.createElement('button');
        btn.textContent = 'शुरू करें';
        btn.setAttribute('aria-label', `Start ${s.name_en}`);
        btn.addEventListener('click', () => startService(s));
        card.append(btn);
        box.append(card);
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
  
    /* ---------- Showing steps as text ---------- */
    function renderSteps() {
      const steps = stepsFor(current);
      const list = document.createElement('ol');
      list.className = 'step-list';
      steps.forEach((t, i) => {
        const li = document.createElement('li');
        li.textContent = t;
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
    function speakCurrentStep() {
      const steps = stepsFor(current);
      const n = stepIndex + 1;
      const line = lang === 'hi'
        ? `कदम ${n}: ${steps[stepIndex]}`
        : `Step ${n}: ${steps[stepIndex]}`;
      renderSteps();
      show(line);
    }
  
    function startService(s) {
      current = s;
      stepIndex = 0;
      goToSteps();
      speakCurrentStep();
    }
  
    function nextStep() {
      if (!current) return show(lang === 'hi' ? 'पहले कोई सेवा चुनें।' : 'Please choose a service first.');
      const steps = stepsFor(current);
      if (stepIndex < steps.length - 1) {
        stepIndex++;
        speakCurrentStep();
      } else {
        renderSteps();
        show(lang === 'hi'
          ? 'यही आखिरी कदम था। ज़रूरी दस्तावेज़ देखने के लिए दस्तावेज़ सूची दबाएँ। सटीक शुल्क और नियम आधिकारिक पोर्टल पर देखें।'
          : 'That was the last step. Press Documents to see what you need. Check exact fees on the official portal.');
      }
    }
  
    function prevStep() {
      if (!current) return;
      if (stepIndex > 0) {
        stepIndex--;
        speakCurrentStep();
      }
    }
  
    function showDocs() {
      if (!current) return show(lang === 'hi' ? 'पहले कोई सेवा चुनें।' : 'Please choose a service first.');
      const docs = docsFor(current);
      const box = $('docList');
      box.innerHTML = '';
      docs.forEach(d => {
        const label = document.createElement('label');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        label.append(cb, ' ', d);
        box.append(label);
      });
      const sep = lang === 'hi' ? '। ' : '. ';
      show((lang === 'hi' ? 'ज़रूरी दस्तावेज़ ये हैं: ' : 'Required documents: ') + docs.join(sep));
    }
  
    /* ---------- Typed or spoken questions ---------- */
    function handleQuestion(text) {
      const best = matchService([text], services);
      if (best.service && best.score >= 2) {
        show(lang === 'hi'
          ? `आप ${best.service.name_hi} के बारे में पूछ रहे हैं, सही है?`
          : `You are asking about the ${best.service.name_en}, is that right?`);
        startService(best.service);
      } else {
        show(lang === 'hi'
          ? 'माफ़ कीजिए, मुझे समझ नहीं आया। दोबारा बताएँ, या सेवाएँ पेज से चुनें।'
          : 'Sorry, I did not understand. Please try again, or choose a service from the Services page.');
      }
    }
  
    /* ---------- Microphone ---------- */
    function listen() {
      if (synth) synth.cancel();   // the mic press stops old speech
      if (!SR) {
        $('banner').textContent = 'इस ब्राउज़र में बोलकर पूछना उपलब्ध नहीं है। नीचे लिखें।';
        $('banner').classList.remove('hidden');
        return;
      }
      const rec = new SR();
      rec.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
      rec.continuous = false;
      rec.interimResults = false;
      rec.maxAlternatives = 3;
  
      $('micBtn').textContent = lang === 'hi' ? 'सुन रहा हूँ...' : 'Listening...';
      $('status').textContent = lang === 'hi' ? 'सुन रहा हूँ...' : 'Listening...';
  
      rec.onresult = e => {
        const alts = [];
        for (let i = 0; i < e.results[0].length; i++) alts.push(e.results[0][i].transcript);
        $('inputBox').value = alts[0];
        handleQuestion(alts[0]);
      };
      rec.onerror = e => {
        $('status').textContent = e.error === 'no-speech'
          ? 'मुझे ठीक से सुनाई नहीं दिया। कृपया धीरे और साफ़ बोलिए।'
          : 'माइक्रोफ़ोन उपलब्ध नहीं है। कृपया लिखकर आगे बढ़ें।';
      };
      rec.onend = () => {
        $('micBtn').textContent = lang === 'hi' ? 'बोलने के लिए दबाएँ' : 'Tap to speak';
        $('status').textContent = '';
      };
      rec.start();
    }
  
    /* ---------- Buttons ---------- */
    $('micBtn').addEventListener('click', listen);
    $('sendBtn').addEventListener('click', () => {
      const v = $('inputBox').value.trim();
      if (v) handleQuestion(v);
    });
    $('nextBtn').addEventListener('click', nextStep);
    $('prevBtn').addEventListener('click', prevStep);
    $('repeatBtn').addEventListener('click', () => { if (current) speakCurrentStep(); });
    $('docsBtn').addEventListener('click', showDocs);
    $('playBtn').addEventListener('click', () => speak($('answer').textContent));
    $('pauseBtn').addEventListener('click', () => synth && synth.pause());
    $('resumeBtn').addEventListener('click', () => synth && synth.resume());
    $('stopBtn').addEventListener('click', () => synth && synth.cancel());
    $('newBtn').addEventListener('click', () => {
      current = null;
      stepIndex = 0;
      $('answer').textContent = '';
      $('stepText').textContent = '';
      $('stepTitle').textContent = 'चरण';
      $('docList').innerHTML = '';
      show(lang === 'hi' ? 'नमस्ते! आप क्या जानना चाहते हैं?' : 'Hello! What would you like to know?');
    });
    $('langBtn').addEventListener('click', () => {
      lang = lang === 'hi' ? 'en' : 'hi';
      $('langBtn').textContent = lang === 'hi' ? 'English' : 'हिंदी';
    });
  
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && synth) synth.cancel();
    });
  
    /* ---------- Matcher stub (replaced by teammate's intent.js) ---------- */
    function matchService(alts, list) {
      return window.matchService ? window.matchService(alts, list) : { service: null, score: 0 };
    }
      /* ---------- Settings: voice speed ---------- */
  const rateRange = $('rateRange');
  rateRange.value = rate;
  rateRange.addEventListener('input', e => {
    rate = parseFloat(e.target.value);
    localStorage.setItem('janavani_rate', rate);
  });
    loadServices();
  })();