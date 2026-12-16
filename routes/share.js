const express = require('express');
const mongoose = require('mongoose');
const Share = require('../models/Share');
const Video = require('../models/Video');
const User = require('../models/User');
const auth = require('../middleware/auth');
const createNotification = require('../utils/createNotification');
const Engagement = require('../models/Engagement');
const CreatorDelivery = require('../models/CreatorDelivery');
const models = { Engagement, CreatorDelivery };
const router = express.Router();
const ALLOWED_PLATFORMS = ['whatsapp', 'link', 'tiktok', 'instagram', 'telegram', 'copy', 'other'];
router.post('/', auth, async (req, res) => {
  try {
    const { videoId, platform } = req.body;
    if (!videoId || !mongoose.Types.ObjectId.isValid(videoId)) return res.status(400).json({ message: 'Invalid video id' });
    const cleanPlatform = ALLOWED_PLATFORMS.includes(platform) ? platform : 'link';
    const video = await Video.findById(videoId).select('user creatorId categoryId category').lean();
    if (!video) return res.status(404).json({ message: 'Video not found' });
    const share = await Share.create({ user: req.user.id, videoId, platform: cleanPlatform });
    await Video.findByIdAndUpdate(videoId, { $inc: { sharesCount: 1, 'engagementStats.shares': 1 } }).catch(() => {});
    const sharer = await User.findById(req.user.id).select('username').lean();
    if (sharer) {
      await createNotification(video.user || video.creatorId, req.user.id, 'share', videoId, 'video', `${sharer.username} shared your video`);
      await models.Engagement.create({ userId: req.user.id, creatorId: video.creatorId || video.user, videoId, category: video.categoryId || video.category || '', event: 'share' }).catch(() => {});
      await models.CreatorDelivery.updateOne({ videoId, userId: req.user.id }, { $set: { shared: true } }).catch(() => {});
    }
    const count = await Share.countDocuments({ videoId });
    res.status(201).json({ message: 'Shared', share, sharesCount: count });
  } catch (e) { res.status(500).json({ message: 'Share failed' }); }
});
router.get('/count', async (req, res) => {
  try {
    if (!req.query.videoId || !mongoose.Types.ObjectId.isValid(req.query.videoId)) return res.status(400).json({ message: 'Invalid video id' });
    const count = await Share.countDocuments({ videoId: req.query.videoId });
    res.json({ count });
  } catch (e) { res.status(500).json({ message: 'Failed' }); }
});
module.exports = router;