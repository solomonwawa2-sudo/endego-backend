const express = require('express');
const mongoose = require('mongoose');
const User = require('../models/user');
const auth = require('../middleware/auth');
const createNotification = require('../utils/createNotification');
const router = express.Router();
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
router.get('/search', async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) return res.json([]);
    if (q.length > 50) return res.status(400).json({ message: 'Search too long' });
    const users = await User.find({ username: { $regex: escapeRegex(q), $options: 'i' } }).limit(10).select('username avatar bio');
    res.json(users);
  } catch (e) { res.status(500).json({ message: 'Search failed' }); }
});
router.get('/:id', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'Invalid user id' });
    const user = await User.findById(req.params.id).select('-password -verificationCode -resetCode');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (e) { res.status(500).json({ message: 'Failed' }); }
});
router.put('/profile', auth, async (req, res) => {
  try {
    const { username, bio, avatar, country } = req.body;
    const update = {};
    if (username !== undefined) {
      const cleanUsername = String(username).trim();
      if (cleanUsername.length < 3 || cleanUsername.length > 30) return res.status(400).json({ message: 'Username must be 3-30 characters' });
      const exists = await User.findOne({ username: cleanUsername, _id: { $ne: req.user.id } });
      if (exists) return res.status(400).json({ message: 'Username already taken' });
      update.username = cleanUsername;
    }
    if (bio !== undefined) update.bio = String(bio).slice(0, 150);
    if (avatar !== undefined) update.avatar = String(avatar).slice(0, 500);
    if (country !== undefined) update.country = String(country).slice(0, 5).toUpperCase();
    const user = await User.findByIdAndUpdate(req.user.id, update, { new: true }).select('-password -verificationCode -resetCode');
    res.json(user);
  } catch (e) { res.status(500).json({ message: 'Update failed' }); }
});
router.put('/interests', auth, async (req, res) => {
  try {
    let cats = req.body.interestedCategories || req.body.selectedCategories || [];
    if (!Array.isArray(cats)) return res.status(400).json({ message: 'Categories must be array' });
    cats = cats.filter(c => typeof c === 'string').map(c => c.trim().slice(0, 30)).filter(Boolean).slice(0, 20);
    const user = await User.findByIdAndUpdate(req.user.id, { interestedCategories: cats, selectedCategories: cats, country: req.body.country ? String(req.body.country).slice(0, 5).toUpperCase() : 'NG' }, { new: true }).select('-password -verificationCode -resetCode');
    res.json(user);
  } catch (e) { res.status(500).json({ message: 'Failed' }); }
});
router.post('/follow/:id', auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'Invalid user id' });
    if (req.params.id === req.user.id) return res.status(400).json({ message: 'Cannot follow yourself' });
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ message: 'User not found' });
    const me = await User.findById(req.user.id);
    if (!me) return res.status(404).json({ message: 'User not found' });
    const isFollowing = me.following.some(id => id.toString() === req.params.id);
    if (isFollowing) { me.following.pull(req.params.id); target.followers.pull(req.user.id); }
    else { me.following.push(req.params.id); target.followers.push(req.user.id); await createNotification(req.params.id, req.user.id, 'follow', req.user.id, 'user', `${me.username} followed you`); }
    await me.save(); await target.save();
    res.json({ following: !isFollowing, followersCount: target.followers.length });
  } catch (e) { res.status(500).json({ message: 'Follow failed' }); }
});
module.exports = router;
