const express = require('express');
const mongoose = require('mongoose');
const Post = require('../models/Post');
const auth = require('../middleware/auth');
const router = express.Router();
const ALLOWED_CATEGORIES = ['entertainment', 'comedy', 'music', 'sports', 'education', 'gaming', 'food', 'fashion', 'tech', 'news', 'lifestyle', 'dance'];

router.post('/', auth, async (req, res) => {
  try {
    const { caption, mediaUrl, type, categoryId, country } = req.body;
    const cleanCaption = String(caption || '').slice(0, 1000);
    const cleanMediaUrl = String(mediaUrl || '').slice(0, 1000);
    const cleanType = ['image', 'text', 'video'].includes(type) ? type : 'image';
    const finalCategory = ALLOWED_CATEGORIES.includes(categoryId) ? categoryId : 'entertainment';
    const post = await Post.create({ user: req.user.id, creatorId: req.user.id, caption: cleanCaption, mediaUrl: cleanMediaUrl, type: cleanType, categoryId: finalCategory, category: finalCategory, country: country ? String(country).slice(0, 5).toUpperCase() : 'NG', status: 'published', visibility: 'public', qualityScore: 5, engagementStats: { views: 0, likes: 0, comments: 0, shares: 0 } });
    res.status(201).json(post);
  } catch (e) { res.status(500).json({ message: 'Create post failed' }); }
});
router.get('/feed', async (req, res) => {
  try {
    let page = parseInt(req.query.page) || 1; if (page < 1) page = 1; if (page > 1000) page = 1000;
    const posts = await Post.find({ isDeleted: false, status: 'published' }).sort({ createdAt: -1 }).skip((page - 1) * 10).limit(10).populate('user', 'username avatar');
    res.json(posts);
  } catch (e) { res.status(500).json({ message: 'Feed failed' }); }
});
router.get('/:id', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'Invalid post id' });
    const post = await Post.findById(req.params.id).populate('user', 'username avatar');
    if (!post || post.isDeleted) return res.status(404).json({ message: 'Not found' });
    res.json(post);
  } catch (e) { res.status(500).json({ message: 'Failed' }); }
});
router.delete('/:id', auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'Invalid post id' });
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: 'Not found' });
    if (post.user.toString() !== req.user.id) return res.status(403).json({ message: 'Not your post' });
    post.isDeleted = true; post.status = 'removed'; await post.save();
    res.json({ message: 'Deleted' });
  } catch (e) { res.status(500).json({ message: 'Delete failed' }); }
});
module.exports = router;