const express = require('express');
const mongoose = require('mongoose');
const Like = require('../models/Like');
const Video = require('../models/Video');
const Post = require('../models/Post');
const User = require('../models/User');
const auth = require('../middleware/auth');
const createNotification = require('../utils/createNotification');
const Engagement = require('../models/Engagement');
const CreatorDelivery = require('../models/CreatorDelivery');
const models = { Engagement, CreatorDelivery };
const router = express.Router();

router.post('/', auth, async (req, res) => {
  try {
    const { targetId, targetType } = req.body;
    const cleanType = ['video', 'post', 'comment'].includes(targetType) ? targetType : 'video';
    if (!targetId || !mongoose.Types.ObjectId.isValid(targetId)) return res.status(400).json({ message: 'Invalid target id' });
    const existing = await Like.findOne({ user: req.user.id, targetId, targetType: cleanType });
    if (existing) {
      await existing.deleteOne();
      if (cleanType === 'video') await Video.findByIdAndUpdate(targetId, { $inc: { likesCount: -1, 'engagementStats.likes': -1 } }).catch(() => {});
      const count = await Like.countDocuments({ targetId, targetType: cleanType });
      return res.json({ liked: false, likesCount: count });
    }
    await Like.create({ user: req.user.id, targetId, targetType: cleanType });
    if (cleanType === 'video') {
      await Video.findByIdAndUpdate(targetId, { $inc: { likesCount: 1, 'engagementStats.likes': 1 } }).catch(() => {});
      const video = await Video.findById(targetId).select('user creatorId categoryId category').lean();
      const liker = await User.findById(req.user.id).select('username').lean();
      if (video && liker) {
        await createNotification(video.user || video.creatorId, req.user.id, 'like', targetId, 'video', `${liker.username} liked your video`);
        await models.Engagement.create({ userId: req.user.id, creatorId: video.creatorId || video.user, videoId: targetId, category: video.categoryId || video.category || '', event: 'like' }).catch(() => {});
        await models.CreatorDelivery.updateOne({ videoId: targetId, userId: req.user.id }, { $set: { liked: true } }).catch(() => {});
      }
    }
    if (cleanType === 'post') await Post.findByIdAndUpdate(targetId, { $inc: { 'engagementStats.likes': 1 } }).catch(() => {});
    const count = await Like.countDocuments({ targetId, targetType: cleanType });
    res.json({ liked: true, likesCount: count });
  } catch (e) {
    if (e.code === 11000) return res.json({ liked: true, message: 'Already liked' });
    res.status(500).json({ message: 'Like failed' });
  }
});

router.get('/count', async (req, res) => {
  try {
    if (!req.query.targetId || !mongoose.Types.ObjectId.isValid(req.query.targetId)) return res.status(400).json({ message: 'Invalid target id' });
    const count = await Like.countDocuments({ targetId: req.query.targetId, targetType: req.query.targetType || 'video' });
    res.json({ count });
  } catch (e) { res.status(500).json({ message: 'Failed' }); }
});

module.exports = router;