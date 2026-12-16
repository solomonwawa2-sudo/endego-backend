const express = require('express');
const mongoose = require('mongoose');
const Comment = require('../models/Comment');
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
    const { targetId, targetType, text, parentId } = req.body;
    const cleanType = ['video', 'post'].includes(targetType) ? targetType : 'video';
    const cleanText = String(text || '').trim().slice(0, 500);
    if (!cleanText) return res.status(400).json({ message: 'Text required' });
    if (!targetId || !mongoose.Types.ObjectId.isValid(targetId)) return res.status(400).json({ message: 'Invalid target id' });
    if (parentId && !mongoose.Types.ObjectId.isValid(parentId)) return res.status(400).json({ message: 'Invalid parent id' });
    const comment = await Comment.create({ user: req.user.id, targetId, targetType: cleanType, text: cleanText, parentId: parentId || null });
    if (cleanType === 'video') {
      await Video.findByIdAndUpdate(targetId, { $inc: { commentsCount: 1, 'engagementStats.comments': 1 } }).catch(() => {});
      const video = await Video.findById(targetId).select('user creatorId categoryId category').lean();
      const commenter = await User.findById(req.user.id).select('username').lean();
      if (video && commenter) {
        await createNotification(video.user || video.creatorId, req.user.id, 'comment', targetId, 'video', `${commenter.username} commented: ${cleanText.slice(0, 100)}`);
        await models.Engagement.create({ userId: req.user.id, creatorId: video.creatorId || video.user, videoId: targetId, category: video.categoryId || video.category || '', event: 'comment' }).catch(() => {});
        await models.CreatorDelivery.updateOne({ videoId: targetId, userId: req.user.id }, { $set: { commented: true } }).catch(() => {});
      }
    }
    if (cleanType === 'post') await Post.findByIdAndUpdate(targetId, { $inc: { 'engagementStats.comments': 1 } }).catch(() => {});
    await comment.populate('user', 'username avatar');
    res.status(201).json(comment);
  } catch (e) { res.status(500).json({ message: 'Comment failed' }); }
});

router.get('/', async (req, res) => {
  try {
    if (!req.query.targetId || !mongoose.Types.ObjectId.isValid(req.query.targetId)) return res.status(400).json({ message: 'Invalid target id' });
    let page = parseInt(req.query.page) || 1;
    if (page < 1) page = 1;
    const comments = await Comment.find({ targetId: req.query.targetId, targetType: req.query.targetType || 'video', isDeleted: false }).sort({ createdAt: -1 }).skip((page - 1) * 20).limit(20).populate('user', 'username avatar');
    res.json(comments);
  } catch (e) { res.status(500).json({ message: 'Failed' }); }
});

router.delete('/:id', auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'Invalid comment id' });
    const comment = await Comment.findById(req.params.id);
    if (!comment) return res.status(404).json({ message: 'Not found' });
    if (comment.user.toString() !== req.user.id) return res.status(403).json({ message: 'Not your comment' });
    comment.isDeleted = true;
    await comment.save();
    if (comment.targetType === 'video') await Video.findByIdAndUpdate(comment.targetId, { $inc: { commentsCount: -1, 'engagementStats.comments': -1 } }).catch(() => {});
    res.json({ message: 'Deleted' });
  } catch (e) { res.status(500).json({ message: 'Delete failed' }); }
});

module.exports = router;