// Temporary version. Your teammate replaces this with the full matcher.
function matchService(alternatives, services) {
    const text = (alternatives[0] || '').toLowerCase();
    let best = { service: null, score: 0, tie: false, candidates: [] };
    services.forEach(s => {
      let score = 0;
      s.synonyms.forEach(syn => { if (text.includes(syn.toLowerCase())) score += 2; });
      if (score > 0) best.candidates.push({ service: s, score });
      if (score > best.score) best = { service: s, score, tie: false, candidates: [] };
    });
    best.candidates = best.candidates.sort((a, b) => b.score - a.score).map(c => c.service).slice(0, 3);
    return best;
  }