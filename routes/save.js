const express = require('express');
const mongoose = require('mongoose');
const Save = require('../models/Save');
const Video = require('../models/Video');
const auth = require('../middleware/auth');
const Engagement = require('../models/Engagement');
const models = { Engagement };
const router = express.Router();

router.post('/', auth, async (req, res) => {
  try {
    const { videoId, targetType } = req.body;
    const type = ['video', 'post'].includes(targetType) ? targetType : 'video';
    if (!videoId || !mongoose.Types.ObjectId.isValid(videoId)) return res.status(400).json({ message: 'Invalid video id' });
    const video = await Video.findById(videoId).select('_id user creatorId categoryId category country').lean();
    if (!video) return res.status(404).json({ message: 'Video not found' });
    const existing = await Save.findOne({ user: req.user.id, videoId, targetType: type });
    if (existing) {
      await existing.deleteOne();
      if (type === 'video') await Video.findByIdAndUpdate(videoId, { $inc: { savesCount: -1 } }).catch(() => {});
      const count = await Save.countDocuments({ videoId, targetType: type });
      return res.json({ saved: false, savesCount: count, message: 'Removed from saved' });
    }
    const save = await Save.create({ user: req.user.id, videoId, targetType: type, category: video.categoryId || video.category || '' });
    if (type === 'video') await Video.findByIdAndUpdate(videoId, { $inc: { savesCount: 1 } }).catch(() => {});
    await models.Engagement.create({ userId: req.user.id, creatorId: video.creatorId || video.user, videoId, category: video.categoryId || video.category || '', event: 'save' }).catch(() => {});
    const count = await Save.countDocuments({ videoId, targetType: type });
    res.status(201).json({ saved: true, savesCount: count, save, message: 'Saved' });
  } catch (e) {
    if (e.code === 11000) return res.json({ saved: true, message: 'Already saved' });
    res.status(500).json({ message: 'Save failed', error: e.message });
  }
});
router.get('/', auth, async (req, res) => {
  try {
    let page = parseInt(req.query.page) || 1; if (page < 1) page = 1; if (page > 1000) page = 1000;
    const saves = await Save.find({ user: req.user.id, targetType: 'video' }).sort({ createdAt: -1 }).skip((page - 1) * 20).limit(20).populate({ path: 'videoId', select: 'videoUrl thumbnail title caption category videoType views likesCount commentsCount sharesCount user creatorId', populate: { path: 'user', select: 'username avatar' } }).lean();
    res.json(saves.filter(s => s.videoId && !s.videoId.isDeleted));
  } catch (e) { res.status(500).json({ message: 'Failed to get saved videos' }); }
});
router.get('/check/:videoId', auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.videoId)) return res.status(400).json({ message: 'Invalid video id' });
    const exists = await Save.findOne({ user: req.user.id, videoId: req.params.videoId });
    res.json({ saved: !!exists });
  } catch (e) { res.status(500).json({ message: 'Failed' }); }
});
router.get('/count', async (req, res) => {
  try {
    if (!req.query.videoId || !mongoose.Types.ObjectId.isValid(req.query.videoId)) return res.status(400).json({ message: 'Invalid video id' });
    const count = await Save.countDocuments({ videoId: req.query.videoId });
    res.json({ count });
  } catch (e) { res.status(500).json({ message: 'Failed' }); }
});
router.delete('/:videoId', auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.videoId)) return res.status(400).json({ message: 'Invalid video id' });
    const deleted = await Save.findOneAndDelete({ user: req.user.id, videoId: req.params.videoId });
    if (!deleted) return res.status(404).json({ message: 'Not saved' });
    await Video.findByIdAndUpdate(req.params.videoId, { $inc: { savesCount: -1 } }).catch(() => {});
    res.json({ saved: false, message: 'Removed from saved' });
  } catch (e) { res.status(500).json({ message: 'Unsave failed' }); }
});
module.exports = router;