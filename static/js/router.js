(function () {
    const TOUR_KEY = 'janavani_tour_done';
    const ROUTES = ['home', 'services', 'scan', 'translate', 'guide', 'settings'];
    const TITLES = {
      home: 'होम',
      services: 'सेवाएँ',
      scan: 'दस्तावेज़ स्कैन',
      translate: 'अनुवाद',
      guide: 'कैसे उपयोग करें',
      settings: 'सेटिंग्स'
    };
    const TOUR = [
      { route: 'home', title: 'होम', text: 'यहाँ आप बोलकर या लिखकर सवाल पूछ सकते हैं। बीच का बड़ा बटन दबाइए।' },
      { route: 'services', title: 'सेवाएँ', text: 'यहाँ सभी सरकारी सेवाओं की सूची है। किसी सेवा पर दबाकर शुरू करें।' },
      { route: 'scan', title: 'दस्तावेज़ स्कैन', text: 'अपने दस्तावेज़ की फोटो लें या अपलोड करें, ताकि उसका लिखा हुआ पाठ पढ़ा जा सके।' },
      { route: 'translate', title: 'अनुवाद', text: 'हिंदी दस्तावेज़ को अंग्रेज़ी में समझने के लिए यहाँ फाइल अपलोड करें।' },
      { route: 'guide', title: 'कैसे उपयोग करें', text: 'ऐप चलाने के आसान कदम यहाँ दिए गए हैं।' },
      { route: 'settings', title: 'सेटिंग्स', text: 'अक्षर का आकार, हाई कंट्रास्ट और बोलने की गति यहाँ बदलें।' }
    ];
  
    let tourIndex = 0;
    let tourOpen = false;
  
    const $ = id => document.getElementById(id);
  
    function currentRoute() {
      const hash = location.hash.replace('#', '');
      return ROUTES.includes(hash) ? hash : 'home';
    }
  
    function showRoute(route, options = {}) {
      if (!ROUTES.includes(route)) route = 'home';
  
      document.querySelectorAll('.view').forEach(v => {
        v.classList.toggle('active', v.dataset.view === route);
      });
      document.querySelectorAll('.nav a').forEach(a => {
        if (a.dataset.route === route) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
  
      document.title = `${TITLES[route]} · जनवाणी`;
  
      if (!options.silent) {
        const heading = document.querySelector(`[data-view="${route}"] .view-title`);
        if (heading) heading.focus({ preventScroll: false });
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  
    function go(route) {
      if (location.hash === '#' + route) showRoute(route);
      else location.hash = route;
    }
  
    /* ---------- Guided tour ---------- */
    function speakTour(text) {
      if (!('speechSynthesis' in window)) return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'hi-IN';
      u.rate = 0.9;
      speechSynthesis.speak(u);
    }
  
    function renderTourStep() {
      const step = TOUR[tourIndex];
      $('tourCount').textContent = `${tourIndex + 1} / ${TOUR.length}`;
      $('tourTitle').textContent = step.title;
      $('tourText').textContent = step.text;
      $('tourBack').disabled = tourIndex === 0;
      $('tourNext').textContent = tourIndex === TOUR.length - 1 ? 'शुरू करें' : 'आगे';
      go(step.route);
      speakTour(step.text);
    }
  
    function openTour() {
      tourIndex = 0;
      tourOpen = true;
      $('tour').classList.remove('hidden');
      renderTourStep();
      $('tourNext').focus();
    }
  
    function closeTour() {
      tourOpen = false;
      $('tour').classList.add('hidden');
      if ('speechSynthesis' in window) speechSynthesis.cancel();
      localStorage.setItem(TOUR_KEY, 'yes');
      go('home');
    }
  
    function bindTour() {
      $('tourNext').addEventListener('click', () => {
        if (tourIndex === TOUR.length - 1) closeTour();
        else { tourIndex++; renderTourStep(); }
      });
      $('tourBack').addEventListener('click', () => {
        if (tourIndex > 0) { tourIndex--; renderTourStep(); }
      });
      $('tourSkip').addEventListener('click', closeTour);
      $('tourBtn').addEventListener('click', openTour);
      $('resetTourBtn').addEventListener('click', () => {
        openTour();
      });
  
      document.addEventListener('keydown', e => {
        if (tourOpen && e.key === 'Escape') closeTour();
      });
    }
  
    /* ---------- Top bar controls ---------- */
    function bindControls() {
      $('contrastBtn').addEventListener('click', () => {
        document.body.classList.toggle('hc');
        localStorage.setItem('janavani_hc', document.body.classList.contains('hc') ? '1' : '0');
      });
      $('sizeRange').addEventListener('input', e => {
        document.documentElement.style.setProperty('--fs', e.target.value / 100);
        localStorage.setItem('janavani_size', e.target.value);
      });
      $('resetPrefsBtn').addEventListener('click', () => {
        ['janavani_hc', 'janavani_size', 'janavani_rate'].forEach(k => localStorage.removeItem(k));
        location.reload();
      });
    }
  
    function restorePrefs() {
      if (localStorage.getItem('janavani_hc') === '1') document.body.classList.add('hc');
      const size = localStorage.getItem('janavani_size') || '100';
      $('sizeRange').value = size;
      document.documentElement.style.setProperty('--fs', size / 100);
    }
  
    /* ---------- Start ---------- */
    window.addEventListener('hashchange', () => showRoute(currentRoute()));
  
    document.addEventListener('DOMContentLoaded', () => {
      restorePrefs();
      bindControls();
      bindTour();
      showRoute(currentRoute(), { silent: true });
  
      if (!localStorage.getItem(TOUR_KEY)) openTour();
    });
  
    window.janavaniRouter = { go, showRoute, openTour };
  })();