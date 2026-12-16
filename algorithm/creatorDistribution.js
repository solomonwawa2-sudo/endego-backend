const MINIMUM_IMPRESSIONS = 50; const EXPANSION_THRESHOLD = 60; const AUDIENCE_STAGES = [100, 300, 1000, 3000, 10000, 25000];
function calculatePerformance(m) { if (m.impressions < MINIMUM_IMPRESSIONS) return { score: 0, eligible: false, reason: "Insufficient data" }; const score = m.averageWatchRatio * 35 + m.completionRate * 25 + m.likeRate * 15 + m.shareRate * 10 + m.commentRate * 10 + m.saveRate * 5; return { score: Math.max(0, Math.min(100, score - m.negativeFeedbackRate * 30)), eligible: true }; }
async function findInterestedUsers({ models, campaign, alreadyDelivered, limit }) {
  const { User, Engagement } = models; const category = String(campaign.categoryId || campaign.category || ""); const conditions = []; if (category) conditions.push({ selectedCategories: category });
  if (Engagement && category) { const inter = await Engagement.aggregate([{ $match: { event: { $in: ["watch_complete", "like", "share", "save", "comment"] }, category, createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } } }, { $group: { _id: "$userId", interactions: { $sum: 1 } } }, { $sort: { interactions: -1 } }, { $limit: limit * 5 }]); if (inter.length) conditions.push({ _id: { $in: inter.map(i => i._id) } }); }
  const filter = { _id: { $nin: [campaign.creatorId, ...alreadyDelivered] }, accountStatus: "active" }; if (conditions.length) filter.$or = conditions;
  return await User.find(filter).select("_id country selectedCategories").limit(limit).lean();
}
async function startCreatorCampaign({ models, videoId, creatorId }) {
  const { Video, CreatorCampaign } = models;
  const video = await Video.findOne({ _id: videoId, $or: [{ creatorId }, { user: creatorId }, { author: creatorId }], status: "published", visibility: "public", moderationStatus: "approved" }).lean();
  if (!video) throw new Error("Published + approved video not found");
  const campaign = await CreatorCampaign.findOneAndUpdate({ videoId }, { $setOnInsert: { videoId, creatorId, categoryId: video.categoryId || video.category || null, country: video.country || null, status: "pending", stage: 0 } }, { upsert: true, new: true });
  if (campaign.status === "pending") await distributeCreatorStage({ models, campaign, stage: 0 });
  return campaign;
}
async function distributeCreatorStage({ models, campaign, stage }) {
  const { CreatorDelivery } = models; const target = AUDIENCE_STAGES[stage]; if (!target) { await campaign.updateOne({ $set: { status: "completed" } }); return { status: "completed" }; }
  const recs = await CreatorDelivery.find({ videoId: campaign.videoId }).select("userId").lean(); const already = recs.map(r => r.userId); const needed = Math.max(0, target - already.length); if (needed === 0) return { status: "audience_target_reached" };
  const users = await findInterestedUsers({ models, campaign, alreadyDelivered: already, limit: needed }); if (!users.length) { await campaign.updateOne({ $set: { status: "completed" } }); return { status: "no_available_audience" }; }
  await CreatorDelivery.insertMany(users.map(u => ({ videoId: campaign.videoId, creatorId: campaign.creatorId, userId: u._id, stage, impressionAt: new Date() })), { ordered: false }).catch(e => { if (e.code !== 11000 && !e.writeErrors) throw e; });
  await campaign.updateOne({ $set: { status: stage === 0 ? "testing" : "expanding", stage, nextEvaluationAt: new Date(Date.now() + 30 * 60 * 1000) } });
  return { status: "distributed", stage, delivered: users.length, target };
}
async function getCreatorMetrics({ models, campaign, videoDuration }) {
  const { CreatorDelivery } = models; const records = await CreatorDelivery.find({ videoId: campaign.videoId, impressionAt: { $exists: true } }).lean(); const impressions = records.length; if (!impressions) return null;
  let total = 0, comp = 0, qual = 0, likes = 0, shares = 0, comments = 0, saves = 0, neg = 0;
  for (const r of records) { const d = Math.max(0, Number(r.watchDuration || 0)); total += videoDuration > 0 ? Math.min(1, d / videoDuration) : 0; if (r.completed) comp++; if (r.qualifiedView) qual++; if (r.liked) likes++; if (r.shared) shares++; if (r.commented) comments++; if (r.saved) saves++; if (r.notInterested || r.reported) neg++; }
  return { impressions, qualifiedViews: qual, averageWatchRatio: total / impressions, completionRate: comp / impressions, likeRate: likes / impressions, shareRate: shares / impressions, commentRate: comments / impressions, saveRate: saves / impressions, negativeFeedbackRate: neg / impressions };
}
async function evaluateCreatorVideo({ models, videoId }) {
  const { Video, CreatorCampaign } = models; const campaign = await CreatorCampaign.findOne({ videoId }); if (!campaign) throw new Error("Creator campaign not found"); if (["paused", "rejected", "completed"].includes(campaign.status)) return { status: campaign.status };
  const video = await Video.findById(videoId).lean(); if (!video || video.status !== "published" || video.moderationStatus !== "approved") { await campaign.updateOne({ $set: { status: "paused" } }); return { status: "paused", reason: "Video is unavailable or not approved" }; }
  const metrics = await getCreatorMetrics({ models, campaign, videoDuration: Number(video.duration || 0) }); if (!metrics) return { status: "waiting_for_data" };
  const result = calculatePerformance(metrics); await campaign.updateOne({ $set: { metrics, performanceScore: result.score, lastEvaluatedAt: new Date() } }); if (!result.eligible) return { status: "testing", reason: result.reason };
  if (result.score >= EXPANSION_THRESHOLD) { const dist = await distributeCreatorStage({ models, campaign, stage: campaign.stage + 1 }); return { status: "expanded", performanceScore: result.score, metrics, distribution: dist }; }
  return { status: "testing", performanceScore: result.score, metrics, reason: "Video has not reached expansion threshold" };
}
async function recordCreatorEngagement({ models, userId, videoId, event, watchDuration }) {
  const { CreatorDelivery, Video } = models; const allowed = ["watch", "complete", "like", "share", "comment", "save", "not_interested", "report"]; if (!allowed.includes(event)) throw new Error("Invalid engagement event");
  const delivery = await CreatorDelivery.findOne({ videoId, userId }); if (!delivery) throw new Error("Video delivery not found");
  const video = await Video.findById(videoId).select("duration").lean(); if (!video) throw new Error("Video not found");
  if (event === "watch" || event === "complete") { const d = Math.min(Math.max(0, Number(watchDuration) || 0), Number(video.duration || 0)); delivery.watchDuration = Math.max(delivery.watchDuration || 0, d); delivery.qualifiedView = delivery.qualifiedView || d >= 3; if (event === "complete") delivery.completed = true; }
  if (event === "like") delivery.liked = true; if (event === "share") delivery.shared = true; if (event === "comment") delivery.commented = true; if (event === "save") delivery.saved = true; if (event === "not_interested") delivery.notInterested = true; if (event === "report") delivery.reported = true;
  await delivery.save(); return { success: true };
}
module.exports = { startCreatorCampaign, distributeCreatorStage, evaluateCreatorVideo, calculatePerformance, getCreatorMetrics, recordCreatorEngagement };
