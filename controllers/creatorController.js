const mongoose = require("mongoose");
const creatorDistribution = require("../algorithm/creatorDistribution");
const Video = require("../models/Video"); const CreatorCampaign = require("../models/CreatorCampaign"); const CreatorDelivery = require("../models/CreatorDelivery");
const models = { Video, CreatorCampaign, CreatorDelivery };
const ALLOWED = ["watch", "complete", "like", "share", "comment", "save", "not_interested", "report"];
exports.recordEngagement = async (req, res) => {
  try { const { videoId, event, watchDuration } = req.body; if (!videoId || !mongoose.Types.ObjectId.isValid(videoId)) return res.status(400).json({ success: false, message: "Invalid video id" }); if (!ALLOWED.includes(event)) return res.status(400).json({ success: false, message: "Invalid engagement event" }); if (watchDuration !== undefined && (isNaN(Number(watchDuration)) || Number(watchDuration) < 0)) return res.status(400).json({ success: false, message: "Invalid watchDuration" }); const r = await creatorDistribution.recordCreatorEngagement({ models, userId: req.user.id, videoId, event, watchDuration: Number(watchDuration) || 0 }); res.json(r); } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};
exports.getCampaign = async (req, res) => {
  try { if (!mongoose.Types.ObjectId.isValid(req.params.videoId)) return res.status(400).json({ success: false, message: "Invalid video id" }); const c = await CreatorCampaign.findOne({ videoId: req.params.videoId, creatorId: req.user.id }).lean(); if (!c) return res.status(404).json({ success: false, message: "Campaign not found" }); res.json({ success: true, campaign: c }); } catch (e) { res.status(500).json({ success: false, message: "Unable to retrieve campaign" }); }
};
exports.evaluateVideo = async (req, res) => {
  try { if (!mongoose.Types.ObjectId.isValid(req.params.videoId)) return res.status(400).json({ success: false, message: "Invalid video id" }); const v = await Video.findById(req.params.videoId).select("creatorId user author").lean(); if (!v) return res.status(404).json({ success: false, message: "Video not found" }); if (String(v.creatorId || v.user || v.author || "") !== String(req.user.id)) return res.status(403).json({ success: false, message: "Not your video" }); const r = await creatorDistribution.evaluateCreatorVideo({ models, videoId: req.params.videoId }); res.json({ success: true, ...r }); } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};
