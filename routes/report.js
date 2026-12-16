const express = require('express');
const mongoose = require('mongoose');
const Report = require('../models/Report');
const auth = require('../middleware/auth');
const router = express.Router();
const ALLOWED_TARGET_TYPES = ['video', 'post', 'user', 'comment'];
const ALLOWED_REASONS = ['spam', 'harassment', 'nudity', 'violence', 'fake', 'copyright', 'other'];
const isAdmin = (req, res, next) => {
  if (!req.user.isAdmin) return res.status(403).json({ message: 'Admin only' });
  next();
};
router.post('/', auth, async (req, res) => {
  try {
    const { targetId, targetType, reason, details } = req.body;
    if (!targetId || !mongoose.Types.ObjectId.isValid(targetId)) return res.status(400).json({ message: 'Invalid target id' });
    if (!ALLOWED_TARGET_TYPES.includes(targetType)) return res.status(400).json({ message: 'Invalid target type' });
    if (!ALLOWED_REASONS.includes(reason)) return res.status(400).json({ message: 'Invalid reason' });
    if (targetType === 'user' && targetId === req.user.id) return res.status(400).json({ message: 'Cannot report yourself' });
    const existing = await Report.findOne({ reporter: req.user.id, targetId, targetType, reason });
    if (existing) return res.status(400).json({ message: 'You already reported this' });
    const report = await Report.create({ reporter: req.user.id, targetId, targetType, reason, details: String(details || '').slice(0, 500), status: 'pending' });
    res.status(201).json({ message: 'Reported, we go review am', report });
  } catch (e) { res.status(500).json({ message: 'Report failed' }); }
});
router.get('/mine', auth, async (req, res) => {
  try { const reports = await Report.find({ reporter: req.user.id }).sort({ createdAt: -1 }).limit(20); res.json(reports); } catch (e) { res.status(500).json({ message: 'Failed' }); }
});
router.get('/', auth, isAdmin, async (req, res) => {
  try {
    let page = parseInt(req.query.page) || 1; if (page < 1) page = 1;
    const status = req.query.status; const filter = {};
    if (['pending', 'reviewed', 'actioned', 'ignored'].includes(status)) filter.status = status;
    const reports = await Report.find(filter).sort({ createdAt: -1 }).skip((page - 1) * 20).limit(20).populate('reporter', 'username avatar');
    res.json(reports);
  } catch (e) { res.status(500).json({ message: 'Failed' }); }
});
router.put('/:id/status', auth, isAdmin, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'Invalid report id' });
    const { status } = req.body;
    if (!['pending', 'reviewed', 'actioned', 'ignored'].includes(status)) return res.status(400).json({ message: 'Invalid status' });
    const report = await Report.findByIdAndUpdate(req.params.id, { status }, { new: true });
    if (!report) return res.status(404).json({ message: 'Report not found' });
    res.json({ message: 'Report updated', report });
  } catch (e) { res.status(500).json({ message: 'Failed' }); }
});
module.exports = router;