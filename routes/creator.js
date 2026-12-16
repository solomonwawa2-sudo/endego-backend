const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();
const controller = require("../controller/creatorController");
const auth = require("../middleware/auth");
const creatorDistribution = require("../algorithm/creatorDistribution");
const Video = require("../models/Video");
const CreatorCampaign = require("../models/CreatorCampaign");
const CreatorDelivery = require("../models/CreatorDelivery");
const models = { Video, CreatorCampaign, CreatorDelivery };

const checkVideoId = (req, res, next) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.videoId)) return res.status(400).json({ success: false, message: 'Invalid video id' });
  next();
};
const checkOwner = async (req, res, next) => {
  try {
    const video = await Video.findById(req.params.videoId).select('user creatorId author').lean();
    if (!video) return res.status(404).json({ success: false, message: 'Video not found' });
    const ownerId = String(video.creatorId || video.user || video.author || "");
    if (ownerId !== req.user.id) return res.status(403).json({ success: false, message: 'Not your video' });
    next();
  } catch (e) { res.status(500).json({ success: false, message: 'Owner check failed' }); }
};

router.post("/engagement", auth, controller.recordEngagement);
router.get("/campaign/:videoId", auth, checkVideoId, controller.getCampaign);
router.post("/evaluate/:videoId", auth, checkVideoId, checkOwner, controller.evaluateVideo);
router.post("/start-campaign/:videoId", auth, checkVideoId, checkOwner, async (req, res) => {
  try {
    const campaign = await creatorDistribution.startCreatorCampaign({ models, videoId: req.params.videoId, creatorId: req.user.id });
    res.json({ success: true, campaign });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
});

module.exports = router;
