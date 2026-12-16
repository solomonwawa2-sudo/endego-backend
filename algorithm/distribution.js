function shuffleArray(a) { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; }
function rankCandidates(items) { return [...items].sort((a, b) => (b.recommendationScore || 0) - (a.recommendationScore || 0)); }
function selectWithCreatorDiversity(items, limit, maxPerCreator = 2) {
  const selected = []; const counts = new Map(); const remaining = rankCandidates(items);
  while (selected.length < limit && remaining.length) { const idx = remaining.findIndex(item => { const cid = String(item.creatorId || item.user || item.author || "unknown"); return (counts.get(cid) || 0) < maxPerCreator; }); if (idx === -1) { selected.push(...remaining); break; } const [it] = remaining.splice(idx, 1); const cid = String(it.creatorId || it.user || it.author || "unknown"); counts.set(cid, (counts.get(cid) || 0) + 1); selected.push(it); }
  return selected.slice(0, limit);
}
function distributeContent({ candidates, country, limit = 10, localRatio = 0.60 }) {
  if (!Array.isArray(candidates)) throw new Error("Candidates must be an array");
  if (!country) return selectWithCreatorDiversity(rankCandidates(candidates), limit);
  const local = candidates.filter(i => i.country && i.country.toUpperCase() === country.toUpperCase());
  const global = candidates.filter(i => !i.country || i.country.toUpperCase() !== country.toUpperCase());
  const lt = Math.round(limit * localRatio); const gt = limit - lt;
  const sl = selectWithCreatorDiversity(local, lt); const sg = selectWithCreatorDiversity(global, gt);
  const ids = new Set([...sl, ...sg].map(i => `${i.type}:${i._id}`));
  const rem = rankCandidates(candidates.filter(i => !ids.has(`${i.type}:${i._id}`)));
  return shuffleArray([...sl, ...sg, ...rem.slice(0, limit - sl.length - sg.length)]).slice(0, limit);
}
module.exports = { distributeContent, shuffleArray, rankCandidates, selectWithCreatorDiversity };
