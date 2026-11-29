(function () {
    const $ = id => document.getElementById(id);
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const synth = window.speechSynthesis;
  
    let services = [];
    let lang = 'hi';
    let current = null;   // selected service
    let stepIndex = 0;
    let recognition = null;
  
    /* ---------- Speech output ---------- */
    function speak(text) {
      if (!synth || !text) return;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
      u.rate = 0.9;
      synth.speak(u);
    }
  
    function show(text) {
      $('answer').textContent = text;
      speak(text);
    }
  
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
        btn.addEventListener('click', () => {
          startService(s);
          window.janavaniRouter.go('home');
        });
        card.append(btn);
        box.append(card);
      });
    }
  
    function startService(s) {
      current = s;
      stepIndex = 0;
      $('stepTitle').textContent = `${s.name_hi} (1/${s.steps_hi.length})`;
      speakStep();
    }
  
    function speakStep() {
      if (!current) return show('पहले कोई सेवा चुनें।');
      const steps = lang === 'hi' ? current.steps_hi : current.steps_en;
      $('stepTitle').textContent = `${current.name_hi} (${stepIndex + 1}/${steps.length})`;
      $('stepText').textContent = steps[stepIndex];
      show(`पहला कदम: ${steps[stepIndex]}`);
    }
  
    function nextStep() {
      if (!current) return show('पहले कोई सेवा चुनें।');
      if (stepIndex < current.steps_hi.length - 1) { stepIndex++; speakStep(); }
      else show('यही आखिरी कदम था। ज़रूरी दस्तावेज़ देखने के लिए दस्तावेज़ सूची दबाएँ। ' +
                'सटीक शुल्क और नियम आधिकारिक पोर्टल पर देखें।');
    }
  
    function showDocs() {
      if (!current) return show('पहले कोई सेवा चुनें।');
      const docs = lang === 'hi' ? current.docs_hi : current.docs_en;
      const box = $('docList');
      box.innerHTML = '';
      docs.forEach(d => {
        const label = document.createElement('label');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        label.append(cb, ' ', d);
        box.append(label);
      });
      show('ज़रूरी दस्तावेज़ नीचे दिए गए हैं।');
    }
  
    /* ---------- Handling typed or spoken questions ---------- */
    function handleQuestion(text) {
      const best = matchService([text], services);
      if (best.service && best.score >= 2) {
        show(`आप ${best.service.name_hi} के बारे में पूछ रहे हैं, सही है?`);
        startService(best.service);
      } else {
        show('माफ़ कीजिए, मुझे समझ नहीं आया। दोबारा बताएँ, या नीचे दी गई सेवा चुनें।');
      }
    }
  
    /* ---------- Microphone ---------- */
    function listen() {
      if (!SR) {
        $('banner').textContent = 'इस ब्राउज़र में बोलकर पूछना उपलब्ध नहीं है। नीचे लिखें।';
        $('banner').classList.remove('hidden');
        return;
      }
      recognition = new SR();
      recognition.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 3;
  
      $('micBtn').textContent = 'सुन रहा हूँ...';
      $('status').textContent = 'सुन रहा हूँ...';
  
      recognition.onresult = e => {
        const alts = [];
        for (let i = 0; i < e.results[0].length; i++) alts.push(e.results[0][i].transcript);
        $('inputBox').value = alts[0];
        handleQuestion(alts[0]);
      };
      recognition.onerror = e => {
        $('status').textContent = e.error === 'no-speech'
          ? 'मुझे ठीक से सुनाई नहीं दिया। कृपया धीरे और साफ़ बोलिए।'
          : 'माइक्रोफ़ोन उपलब्ध नहीं है। कृपया लिखकर आगे बढ़ें।';
      };
      recognition.onend = () => {
        $('micBtn').textContent = 'बोलने के लिए दबाएँ';
        $('status').textContent = '';
      };
      recognition.start();
    }
  
    /* ---------- Wire up buttons ---------- */
    $('micBtn').addEventListener('click', listen);
    $('sendBtn').addEventListener('click', () => {
      const v = $('inputBox').value.trim();
      if (v) handleQuestion(v);
    });
    $('nextBtn').addEventListener('click', nextStep);
    $('prevBtn').addEventListener('click', () => {
      if (current && stepIndex > 0) { stepIndex--; speakStep(); }
    });
    $('repeatBtn').addEventListener('click', speakStep);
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
      $('docList').innerHTML = '';
      show('नमस्ते! आप क्या जानना चाहते हैं?');
    });
    $('langBtn').addEventListener('click', () => {
      lang = lang === 'hi' ? 'en' : 'hi';
      $('langBtn').textContent = lang === 'hi' ? 'English' : 'हिंदी';
    });
  
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && synth) synth.cancel();
    });
  
    loadServices();
  })();