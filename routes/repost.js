const express = require('express');
const mongoose = require('mongoose');
const Repost = require('../models/Repost');
const Video = require('../models/Video');
const User = require('../models/User');
const auth = require('../middleware/auth');
const createNotification = require('../utils/createNotification');
const router = express.Router();
router.post('/', auth, async (req, res) => {
  try {
    const { videoId, caption } = req.body;
    if (!videoId || !mongoose.Types.ObjectId.isValid(videoId)) return res.status(400).json({ message: 'Invalid video id' });
    const cleanCaption = String(caption || '').slice(0, 300);
    const video = await Video.findById(videoId).select('user creatorId').lean();
    if (!video) return res.status(404).json({ message: 'Video not found' });
    const exists = await Repost.findOne({ user: req.user.id, videoId });
    if (exists) { await exists.deleteOne(); return res.json({ reposted: false }); }
    const repost = await Repost.create({ user: req.user.id, videoId, caption: cleanCaption });
    const reposter = await User.findById(req.user.id).select('username').lean();
    if (reposter) await createNotification(video.user || video.creatorId, req.user.id, 'repost', videoId, 'video', `${reposter.username} reposted your video`);
    res.status(201).json({ reposted: true, repost });
  } catch (e) {
    if (e.code === 11000) return res.json({ reposted: true, message: 'Already reposted' });
    res.status(500).json({ message: 'Repost failed' });
  }
});
router.get('/user/:userId', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.userId)) return res.status(400).json({ message: 'Invalid user id' });
    const reposts = await Repost.find({ user: req.params.userId }).populate('videoId').sort({ createdAt: -1 }).limit(20);
    res.json(reposts);
  } catch (e) { res.status(500).json({ message: 'Failed' }); }
});
module.exports = router;