(function () {
  const I18N = window.janavaniI18n;
  const Speech = window.janavaniSpeech;
  const t = (key, vars) => I18N.t(key, vars);

  const TOUR_KEY = 'janavani_tour_done';
  const ROUTES = ['home', 'services', 'scan', 'translate', 'guide', 'settings', 'history'];
  const TOUR_ROUTES = ROUTES.slice(0, 6);   // the tour covers the six original screens   // same order as the nav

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

    document.title = `${t('nav.' + route)} · ${t('brand')}`;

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
  function renderTourStep() {
    const route = TOUR_ROUTES[tourIndex];
    const text = t(`tour.${route}.text`);
    $('tourCount').textContent = `${tourIndex + 1} / ${TOUR_ROUTES.length}`;
    $('tourTitle').textContent = t(`tour.${route}.title`);
    $('tourText').textContent = text;
    $('tourBack').disabled = tourIndex === 0;
    $('tourNext').textContent = tourIndex === TOUR_ROUTES.length - 1 ? t('tour.start') : t('tour.next');
    go(route);
    Speech.speak(text, { interrupt: true });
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
    Speech.stop();
    try { localStorage.setItem(TOUR_KEY, 'yes'); } catch (e) { /* ignore */ }
    go('home');
  }

  function bindTour() {
    $('tourNext').addEventListener('click', () => {
      if (tourIndex === TOUR_ROUTES.length - 1) closeTour();
      else { tourIndex++; renderTourStep(); }
    });
    $('tourBack').addEventListener('click', () => {
      if (tourIndex > 0) { tourIndex--; renderTourStep(); }
    });
    $('tourSkip').addEventListener('click', closeTour);
    $('tourBtn').addEventListener('click', openTour);
    $('resetTourBtn').addEventListener('click', openTour);

    document.addEventListener('keydown', e => {
      if (tourOpen && e.key === 'Escape') closeTour();
    });
  }

  /* ---------- Top bar controls ---------- */
  function bindControls() {
    $('contrastBtn').addEventListener('click', () => {
      document.body.classList.toggle('hc');
      try { localStorage.setItem('janavani_hc', document.body.classList.contains('hc') ? '1' : '0'); } catch (e) { /* ignore */ }
    });
    $('sizeRange').addEventListener('input', e => {
      document.documentElement.style.setProperty('--fs', e.target.value / 100);
      try { localStorage.setItem('janavani_size', e.target.value); } catch (e2) { /* ignore */ }
    });
    $('resetPrefsBtn').addEventListener('click', () => {
      ['janavani_hc', 'janavani_size', 'janavani_rate', 'janavani_lang'].forEach(k => {
        try { localStorage.removeItem(k); } catch (e) { /* ignore */ }
      });
      location.reload();
    });
  }

  function restorePrefs() {
    let hc = null, size = null;
    try {
      hc = localStorage.getItem('janavani_hc');
      size = localStorage.getItem('janavani_size');
    } catch (e) { /* ignore */ }
    if (hc === '1') document.body.classList.add('hc');
    size = size || '100';
    $('sizeRange').value = size;
    document.documentElement.style.setProperty('--fs', size / 100);
  }

  /* ---------- Start ---------- */
  window.addEventListener('hashchange', () => showRoute(currentRoute()));

  // When the language changes: update the page title, and the tour if it is open.
  I18N.onChange(() => {
    showRoute(currentRoute(), { silent: true });
    if (tourOpen) renderTourStep();
  });

  document.addEventListener('DOMContentLoaded', () => {
    restorePrefs();
    bindControls();
    bindTour();
    showRoute(currentRoute(), { silent: true });

    let done = null;
    try { done = localStorage.getItem(TOUR_KEY); } catch (e) { /* ignore */ }
    if (!done) openTour();
  });

  window.janavaniRouter = { go, showRoute, openTour };
})();
