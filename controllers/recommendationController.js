const mongoose = require("mongoose");
const { getRecommendedFeed } = require("../algorithm/algorithm");
const User = require("../models/User"); const Video = require("../models/Video"); const Post = require("../models/Post"); const Engagement = require("../models/Engagement"); const RecommendationHistory = require("../models/RecommendationHistory");
const models = { User, Video, Post, Engagement, RecommendationHistory };
const ALLOWED = ["view", "watch_complete", "like", "comment", "share", "save", "follow", "skip", "not_interested"];
exports.getFeed = async (req, res) => { try { let limit = parseInt(req.query.limit) || 10; if (limit < 1) limit = 1; if (limit > 30) limit = 30; const r = await getRecommendedFeed({ models, userId: req.user.id, limit }); res.json(r); } catch (e) { res.status(500).json({ success: false, message: e.message }); } };
exports.trackEngagement = async (req, res) => {
  try { const { videoId, creatorId, category, event } = req.body; if (!ALLOWED.includes(event)) return res.status(400).json({ success: false, message: "Invalid engagement event" }); if (videoId && !mongoose.Types.ObjectId.isValid(videoId)) return res.status(400).json({ success: false, message: "Invalid video id" }); if (creatorId && !mongoose.Types.ObjectId.isValid(creatorId)) return res.status(400).json({ success: false, message: "Invalid creator id" }); if (!videoId && !creatorId) return res.status(400).json({ success: false, message: "videoId or creatorId required" }); await Engagement.create({ userId: req.user.id, creatorId: creatorId || null, videoId: videoId || null, category: category ? String(category).slice(0, 100) : null, event }); res.json({ success: true }); } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};
