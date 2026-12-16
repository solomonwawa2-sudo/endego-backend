const express = require('express');
const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const auth = require('../middleware/auth');
const router = express.Router();

router.get('/', auth, async (req, res) => {
  try {
    let page = parseInt(req.query.page) || 1;
    if (page < 1) page = 1;
    if (page > 1000) page = 1000;
    const notifications = await Notification.find({ receiver: req.user.id }).sort({ createdAt: -1 }).skip((page - 1) * 20).limit(20).populate('sender', 'username avatar');
    res.json(notifications);
  } catch (e) { res.status(500).json({ message: 'Failed' }); }
});
router.get('/unread-count', auth, async (req, res) => {
  try { const count = await Notification.countDocuments({ receiver: req.user.id, isRead: false }); res.json({ count }); } catch (e) { res.status(500).json({ message: 'Failed' }); }
});
router.put('/read-all', auth, async (req, res) => {
  try { await Notification.updateMany({ receiver: req.user.id, isRead: false }, { isRead: true }); res.json({ message: 'All read' }); } catch (e) { res.status(500).json({ message: 'Failed' }); }
});
router.put('/:id/read', auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'Invalid notification id' });
    const notif = await Notification.findOneAndUpdate({ _id: req.params.id, receiver: req.user.id }, { isRead: true }, { new: true });
    if (!notif) return res.status(404).json({ message: 'Notification not found or not yours' });
    res.json({ message: 'Read', notification: notif });
  } catch (e) { res.status(500).json({ message: 'Failed' }); }
});
router.delete('/:id', auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'Invalid notification id' });
    const deleted = await Notification.findOneAndDelete({ _id: req.params.id, receiver: req.user.id });
    if (!deleted) return res.status(404).json({ message: 'Notification not found or not yours' });
    res.json({ message: 'Deleted' });
  } catch (e) { res.status(500).json({ message: 'Failed' }); }
});
module.exports = router;