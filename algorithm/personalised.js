const MAX_EVENTS = 500;
const EVENT_WEIGHTS = { view: 1, watch_complete: 4, like: 3, comment: 3, share: 5, save: 5, follow: 4, skip: -2, not_interested: -8 };
function calculateDecay(date) { const ageDays = Math.max(0, (Date.now() - new Date(date).getTime()) / (1000 * 60 * 60 * 24)); return Math.exp(-ageDays / 30); }
async function getUserInterests(models, userId) {
  const { User, Engagement } = models; const user = await User.findById(userId).lean(); if (!user) throw new Error("User not found");
  const events = Engagement ? await Engagement.find({ userId }).sort({ createdAt: -1 }).limit(MAX_EVENTS).lean() : [];
  const categoryScores = {}; const creatorScores = {};
  for (const event of events) { const weight = EVENT_WEIGHTS[event.event] || 0; const score = weight * calculateDecay(event.createdAt); if (event.category) categoryScores[event.category] = (categoryScores[event.category] || 0) + score; if (event.creatorId) { const c = String(event.creatorId); creatorScores[c] = (creatorScores[c] || 0) + score; } }
  for (const cat of (user.selectedCategories || [])) categoryScores[cat] = (categoryScores[cat] || 0) + 5;
  const sortScores = (s) => Object.entries(s).sort((a, b) => b[1] - a[1]).map(([id, score]) => ({ id, score: Math.max(0, score) }));
  return { userId: String(userId), country: user.country || null, categories: sortScores(categoryScores), creators: sortScores(creatorScores), isNewUser: events.length === 0 };
}
function getCategoryScore(i, c) { if (!c) return 0; const f = i.categories.find(x => x.id === String(c)); return f ? f.score : 0; }
function getCreatorScore(i, c) { if (!c) return 0; const f = i.creators.find(x => x.id === String(c)); return f ? f.score : 0; }
module.exports = { getUserInterests, getCategoryScore, getCreatorScore };
