const { getUserInterests, getCategoryScore, getCreatorScore } = require("./personalised");
const { distributeContent } = require("./distribution");
const DEFAULT_LIMIT = 10; const MAX_CANDIDATES = 1000; const LOCAL_RATIO = 0.60; const GLOBAL_RATIO = 0.40;
function getPopularityScore(item) { const s = item.engagementStats || {}; return Math.log1p(Number(s.views || item.views || 0)) * 0.5 + Math.log1p(Number(s.likes || item.likesCount || 0)) * 2 + Math.log1p(Number(s.comments || item.commentsCount || 0)) * 2.5 + Math.log1p(Number(s.shares || item.sharesCount || 0)) * 3; }
function getFreshnessScore(item) { if (!item.createdAt) return 0; const h = Math.max(0, (Date.now() - new Date(item.createdAt).getTime()) / (1000 * 60 * 60)); return 20 * Math.exp(-h / 168); }
function calculateRecommendationScore(item, interests) { const cs = getCategoryScore(interests, item.categoryId || item.category); const cr = getCreatorScore(interests, item.creatorId || item.user || item.author); const disc = cs > 0 ? 0 : 3; return cs * 3 + cr * 1.5 + getPopularityScore(item) + getFreshnessScore(item) + Number(item.qualityScore || 0) + disc; }
async function getCandidateContent(models) {
  const { Video, Post } = models;
  // FIXED: Only approved + published + public videos/posts
  const filter = { status: "published", visibility: "public", moderationStatus: "approved" };
  const [videos, posts] = await Promise.all([Video.find(filter).sort({ createdAt: -1 }).limit(MAX_CANDIDATES).lean(), Post.find({ status: "published", visibility: "public" }).sort({ createdAt: -1 }).limit(MAX_CANDIDATES).lean()]);
  return [...videos.map(v => ({ ...v, type: "video", creatorId: v.creatorId || v.user || v.author })), ...posts.map(p => ({ ...p, type: "post", creatorId: p.creatorId || p.user || p.author }))];
}
async function getCurrentCycle(H, userId) { const l = await H.findOne({ userId }).sort({ cycleId: -1 }).select("cycleId").lean(); return l ? l.cycleId : 1; }
async function getShownContent(H, userId, cycleId) { const h = await H.find({ userId, cycleId }).select("contentId contentType").lean(); return new Set(h.map(i => `${i.contentType}:${i.contentId}`)); }
async function getRecommendedFeed({ models, userId, limit = DEFAULT_LIMIT }) {
  const { User, RecommendationHistory } = models; if (!User || !RecommendationHistory) throw new Error("Required recommendation models missing"); if (!userId) throw new Error("User ID is required");
  limit = Math.min(Math.max(Number(limit) || DEFAULT_LIMIT, 1), 30);
  const user = await User.findById(userId).lean(); if (!user) throw new Error("User not found");
  const interests = await getUserInterests(models, userId); let candidates = await getCandidateContent(models);
  let cycleId = await getCurrentCycle(RecommendationHistory, userId); let shown = await getShownContent(RecommendationHistory, userId, cycleId); let unseen = candidates.filter(i => !shown.has(`${i.type}:${i._id}`));
  if (unseen.length === 0 && candidates.length > 0) { cycleId += 1; shown = new Set(); unseen = candidates; }
  const ranked = unseen.map(i => ({ ...i, recommendationScore: calculateRecommendationScore(i, interests) }));
  const feed = distributeContent({ candidates: ranked, country: user.country || null, limit, localRatio: LOCAL_RATIO });
  if (feed.length > 0) await RecommendationHistory.bulkWrite(feed.map(i => ({ updateOne: { filter: { userId, contentId: i._id, contentType: i.type, cycleId }, update: { $setOnInsert: { userId, contentId: i._id, contentType: i.type, cycleId, shownAt: new Date() } }, upsert: true } })));
  return { success: true, userType: interests.isNewUser ? "new" : "returning", cycleId, distribution: { localRatio: LOCAL_RATIO, globalRatio: GLOBAL_RATIO }, feed, count: feed.length, hasMore: unseen.length > feed.length };
}
module.exports = { getRecommendedFeed, calculateRecommendationScore, getCandidateContent };
