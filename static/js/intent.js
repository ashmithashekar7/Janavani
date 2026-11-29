// Service matcher.
// CONTRACT that app.js relies on:
//   window.matchService(alternatives[], services[]) ->
//     { service, score, tie, candidates[] }
//   - alternatives: every transcript the speech engine returned (best first)
//   - score >= 2 means "confident enough to start the service"
//
// How scoring works
//   * A synonym (or the service's own Hindi / English name) must match as WHOLE WORDS,
//     so "pan" does not match "company" and "birth" does not match "birthday".
//   * Score of a service = its best matching phrase: 2 for one word, +1 for every extra word.
//     "pan aadhaar link" (3 words) therefore beats plain "pan" or "aadhaar".
//   * Very generic words ("certificate", "card", "licence", "प्रमाण पत्र" ...) only give a weak
//     score of 1 to services that have that word in their name. They can never start a service
//     alone, but they let the app ask "which one?" and list the candidates.
(function () {
  function normalizeText(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD').replace(/\u093C/g, '').normalize('NFC')   // Devanagari nukta
      .replace(/[\u200c\u200d]/g, '')                              // zero-width joiners
      .replace(/\u0901/g, '\u0902')                                // chandrabindu -> anusvara
      .replace(/[।|.,?!;:'"“”‘’()\[\]{}\-_/\\]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const GENERIC = new Set([
    'certificate', 'certificates', 'card', 'licence', 'license', 'registration', 'yojana', 'scheme',
    'praman', 'pramaan', 'patr', 'patra', 'सर्टिफिकेट', 'कार्ड', 'लाइसेंस', 'लाइसेन्स',
    'प्रमाण', 'पत्र', 'प्रमाणपत्र', 'योजना', 'पंजीकरण', 'सेवा'
  ].map(normalizeText));

  const padded = t => ' ' + t + ' ';
  const wordCount = s => s.split(' ').length;

  function phrasesOf(service) {
    const raw = (service.synonyms || []).concat([service.name_hi, service.name_en]);
    const out = [];
    const seen = new Set();
    raw.forEach(r => {
      const n = normalizeText(r);
      if (n && !seen.has(n)) { seen.add(n); out.push(n); }
    });
    return out;
  }

  function genericWordsOf(service) {
    const words = new Set();
    [service.name_hi, service.name_en].forEach(nm => {
      normalizeText(nm).split(' ').forEach(w => { if (GENERIC.has(w)) words.add(w); });
    });
    return Array.from(words);
  }

  window.matchService = function matchService(alternatives, services) {
    const texts = (alternatives || []).map(normalizeText).filter(Boolean).map(padded);
    const scored = [];

    (services || []).forEach(s => {
      let best = 0;
      phrasesOf(s).forEach(p => {
        if (GENERIC.has(p)) return;                      // generic words are handled below
        if (texts.some(t => t.includes(' ' + p + ' '))) {
          best = Math.max(best, 2 + (wordCount(p) - 1));
        }
      });
      if (best === 0) {
        const weak = genericWordsOf(s).some(w => texts.some(t => t.includes(' ' + w + ' ')));
        if (weak) best = 1;
      }
      if (best > 0) scored.push({ service: s, score: best });
    });

    scored.sort((a, b) => b.score - a.score);

    const result = { service: null, score: 0, tie: false, candidates: [] };
    if (scored.length) {
      result.service = scored[0].service;
      result.score = scored[0].score;
      result.tie = scored.length > 1 && scored[1].score === scored[0].score;
      result.candidates = scored
        .filter(c => c.score === scored[0].score)
        .concat(scored.filter(c => c.score !== scored[0].score))
        .slice(0, 4)
        .map(c => c.service);
    }
    return result;
  };

  window.janavaniNormalize = normalizeText;
})();
