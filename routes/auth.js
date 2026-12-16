const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Video = require('../models/Video');
const Post = require('../models/Post');
const Like = require('../models/Like');
const Comment = require('../models/Comment');
const Notification = require('../models/Notification');
const Save = require('../models/Save');
const Repost = require('../models/Repost');
const Share = require('../models/Share');
const Engagement = require('../models/Engagement');
const CreatorCampaign = require('../models/CreatorCampaign');
const CreatorDelivery = require('../models/CreatorDelivery');
const RecommendationHistory = require('../models/RecommendationHistory');
const auth = require('../middleware/auth');
const router = express.Router();

const makeToken = (id) => {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET missing');
  return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' });
};
const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const cleanUsername = (u) => String(u || '').trim().toLowerCase().replace(/\s+/g, '').slice(0, 30);
const cleanCategories = (cats) => {
  if (!Array.isArray(cats)) return [];
  return cats.filter(c => typeof c === 'string').map(c => c.trim().slice(0, 30)).filter(Boolean).slice(0, 20);
};
const cleanCountry = (c) => c ? String(c).slice(0, 5).toUpperCase() : 'NG';

router.post('/register', async (req, res) => {
  try {
    const { username, email, password, interestedCategories, selectedCategories, country } = req.body;
    const cleanU = cleanUsername(username);
    const cleanE = String(email || '').trim().toLowerCase();
    if (!cleanU || !cleanE || !password) return res.status(400).json({ message: 'All fields required' });
    if (cleanU.length < 3) return res.status(400).json({ message: 'Username must be at least 3 characters' });
    if (!isValidEmail(cleanE)) return res.status(400).json({ message: 'Invalid email' });
    if (String(password).length < 6) return res.status(400).json({ message: 'Password must be at least 6 characters' });
    const exists = await User.findOne({ $or: [{ email: cleanE }, { username: cleanU }] });
    if (exists) return res.status(400).json({ message: 'User already exists' });
    const hashed = await bcrypt.hash(password, 10);
    const cats = cleanCategories(interestedCategories || selectedCategories);
    const user = await User.create({ username: cleanU, email: cleanE, password: hashed, interestedCategories: cats, selectedCategories: cats, country: cleanCountry(country), accountStatus: 'active' });
    const token = makeToken(user._id);
    res.status(201).json({ token, user: { id: user._id, username: cleanU, email: cleanE, country: user.country, selectedCategories: cats, isVerified: false } });
  } catch (e) {
    if (e.code === 11000) return res.status(400).json({ message: 'User already exists' });
    res.status(500).json({ message: 'Register failed', error: e.message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ message: 'Email and password required' });
    const user = await User.findOne({ email: String(email).trim().toLowerCase() });
    if (!user) return res.status(400).json({ message: 'User not found' });
    if (user.isBanned || user.accountStatus === 'banned') return res.status(403).json({ message: 'Account banned, contact support' });
    if (user.accountStatus === 'suspended') return res.status(403).json({ message: 'Account suspended' });
    if (!user.password) return res.status(400).json({ message: 'Login with Google/Apple' });
    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(400).json({ message: 'Wrong password' });
    const token = makeToken(user._id);
    res.json({ token, user: { id: user._id, username: user.username, email: user.email, country: user.country, selectedCategories: user.selectedCategories, isVerified: user.isVerified } });
  } catch (e) { res.status(500).json({ message: 'Login failed' }); }
});

router.post('/google', async (req, res) => {
  try {
    const { googleId, email, username, avatar, interestedCategories, selectedCategories, country } = req.body;
    if (!googleId || !email) return res.status(400).json({ message: 'Google data missing' });
    if (!isValidEmail(email)) return res.status(400).json({ message: 'Invalid email' });
    let user = await User.findOne({ $or: [{ googleId }, { email: email.toLowerCase() }] });
    const cats = cleanCategories(interestedCategories || selectedCategories);
    if (!user) {
      const base = cleanUsername(username) || email.split('@')[0].toLowerCase();
      user = await User.create({ username: base + Math.floor(Math.random() * 1000), email: email.toLowerCase(), googleId, authProvider: 'google', avatar: String(avatar || '').slice(0, 500), isVerified: true, interestedCategories: cats, selectedCategories: cats, country: cleanCountry(country), accountStatus: 'active' });
    } else {
      if (user.isBanned) return res.status(403).json({ message: 'Account banned' });
      if (!user.googleId) { user.googleId = googleId; user.authProvider = 'google'; user.isVerified = true; }
      if (cats.length) { user.interestedCategories = cats; user.selectedCategories = cats; }
      if (country) user.country = cleanCountry(country);
      await user.save();
    }
    const token = makeToken(user._id);
    res.json({ token, user: { id: user._id, username: user.username, email: user.email, avatar: user.avatar, country: user.country } });
  } catch (e) {
    if (e.code === 11000) return res.status(400).json({ message: 'Username already taken, try again' });
    res.status(500).json({ message: 'Google login failed', error: e.message });
  }
});

router.post('/apple', async (req, res) => {
  try {
    const { appleId, email, username, interestedCategories, selectedCategories, country } = req.body;
    if (!appleId) return res.status(400).json({ message: 'Apple data missing' });
    let user = await User.findOne({ $or: [{ appleId }, { email: email ? email.toLowerCase() : '' }] });
    const cats = cleanCategories(interestedCategories || selectedCategories);
    if (!user) {
      user = await User.create({ username: cleanUsername(username) || 'user' + Math.floor(Math.random() * 10000), email: email ? email.toLowerCase() : `apple_${appleId}@privaterelay.appleid.com`, appleId, authProvider: 'apple', isVerified: true, interestedCategories: cats, selectedCategories: cats, country: cleanCountry(country), accountStatus: 'active' });
    } else {
      if (user.isBanned) return res.status(403).json({ message: 'Account banned' });
      if (!user.appleId) { user.appleId = appleId; user.authProvider = 'apple'; }
      if (cats.length) { user.interestedCategories = cats; user.selectedCategories = cats; }
      if (country) user.country = cleanCountry(country);
      await user.save();
    }
    const token = makeToken(user._id);
    res.json({ token, user: { id: user._id, username: user.username, email: user.email, country: user.country } });
  } catch (e) { res.status(500).json({ message: 'Apple login failed', error: e.message }); }
});

router.post('/logout', async (req, res) => { res.json({ message: 'Logged out, delete token from frontend' }); });

router.delete('/delete-account', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    await Video.deleteMany({ $or: [{ user: userId }, { creatorId: userId }] });
    await Post.deleteMany({ $or: [{ user: userId }, { creatorId: userId }] });
    await Like.deleteMany({ user: userId });
    await Comment.deleteMany({ user: userId });
    await Save.deleteMany({ user: userId });
    await Repost.deleteMany({ user: userId });
    await Share.deleteMany({ user: userId });
    await Engagement.deleteMany({ userId });
    await CreatorCampaign.deleteMany({ creatorId: userId });
    await CreatorDelivery.deleteMany({ $or: [{ creatorId: userId }, { userId }] });
    await RecommendationHistory.deleteMany({ userId });
    await Notification.deleteMany({ $or: [{ receiver: userId }, { sender: userId }] });
    await User.updateMany({}, { $pull: { followers: userId, following: userId } });
    await User.findByIdAndDelete(userId);
    res.json({ message: 'Account deleted permanently' });
  } catch (e) { res.status(500).json({ message: 'Delete failed', error: e.message }); }
});

router.get('/me', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password -verificationCode -resetCode');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (e) { res.status(500).json({ message: 'Failed' }); }
});

module.exports = router;