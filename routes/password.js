const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const User = require('../models/User');
const auth = require('../middleware/auth');
const router = express.Router();
const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

router.post('/forgot', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!isValidEmail(email)) return res.json({ message: 'If email exists, reset code sent. Check your email.' });
    const user = await User.findOne({ email });
    if (!user) return res.json({ message: 'If email exists, reset code sent. Check your email.' });
    if (user.resetLastSentAt && Date.now() - new Date(user.resetLastSentAt).getTime() < 60 * 1000) return res.json({ message: 'If email exists, reset code sent. Check your email.' });
    const code = crypto.randomInt(100000, 999999).toString();
    user.resetCode = code; user.resetCodeExpires = new Date(Date.now() + 10 * 60 * 1000); user.resetAttempts = 0; user.resetLastSentAt = new Date();
    await user.save();
    console.log(`Reset code for ${email}: ${code} (DEV ONLY)`);
    res.json({ message: 'If email exists, reset code sent. Check your email.' });
  } catch (e) { res.status(500).json({ message: 'Failed' }); }
});

router.post('/reset', async (req, res) => {
  try {
    const { email, code, newPassword } = req.body;
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanCode = String(code || '').trim();
    if (!isValidEmail(cleanEmail)) return res.status(400).json({ message: 'Invalid email' });
    if (!/^\d{6}$/.test(cleanCode)) return res.status(400).json({ message: 'Code must be 6 digits' });
    if (!newPassword || String(newPassword).length < 6) return res.status(400).json({ message: 'New password must be at least 6 characters' });
    if (String(newPassword).length > 100) return res.status(400).json({ message: 'Password too long' });
    const user = await User.findOne({ email: cleanEmail });
    if (!user || !user.resetCode) return res.status(400).json({ message: 'Wrong code or expired' });
    if (user.resetCodeExpires && new Date() > new Date(user.resetCodeExpires)) {
      user.resetCode = null; user.resetCodeExpires = null; await user.save();
      return res.status(400).json({ message: 'Code expired, request new code' });
    }
    if ((user.resetAttempts || 0) >= 5) {
      user.resetCode = null; user.resetCodeExpires = null; user.resetAttempts = 0; await user.save();
      return res.status(429).json({ message: 'Too many wrong attempts, request new code' });
    }
    if (user.resetCode !== cleanCode) {
      user.resetAttempts = (user.resetAttempts || 0) + 1; await user.save();
      return res.status(400).json({ message: `Wrong code. ${5 - user.resetAttempts} attempts left` });
    }
    if (user.password) {
      const same = await bcrypt.compare(newPassword, user.password);
      if (same) return res.status(400).json({ message: 'New password must be different from old' });
    }
    user.password = await bcrypt.hash(newPassword, 10);
    user.resetCode = null; user.resetCodeExpires = null; user.resetAttempts = 0; await user.save();
    res.json({ message: 'Password reset done, login now' });
  } catch (e) { res.status(500).json({ message: 'Reset failed' }); }
});

router.post('/change', auth, async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;
    if (!newPassword || String(newPassword).length < 6) return res.status(400).json({ message: 'New password must be at least 6 characters' });
    if (String(newPassword).length > 100) return res.status(400).json({ message: 'Password too long' });
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (!user.password) {
      user.password = await bcrypt.hash(newPassword, 10); await user.save();
      return res.json({ message: 'Password set, you can now login with password too' });
    }
    if (!oldPassword) return res.status(400).json({ message: 'Old password required' });
    const match = await bcrypt.compare(oldPassword, user.password);
    if (!match) return res.status(400).json({ message: 'Old password wrong' });
    const same = await bcrypt.compare(newPassword, user.password);
    if (same) return res.status(400).json({ message: 'New password must be different' });
    user.password = await bcrypt.hash(newPassword, 10); await user.save();
    res.json({ message: 'Password changed' });
  } catch (e) { res.status(500).json({ message: 'Change failed' }); }
});
module.exports = router;
