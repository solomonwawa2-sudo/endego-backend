const express = require('express');
const crypto = require('crypto');
const User = require('../models/User');
const auth = require('../middleware/auth');
const router = express.Router();

router.post('/send', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.isVerified) return res.status(400).json({ message: 'Email already verified' });
    if (user.verificationLastSentAt && Date.now() - new Date(user.verificationLastSentAt).getTime() < 60 * 1000) return res.status(429).json({ message: 'Wait 60 seconds before requesting new code' });
    const code = crypto.randomInt(100000, 999999).toString();
    user.verificationCode = code;
    user.verificationCodeExpires = new Date(Date.now() + 10 * 60 * 1000);
    user.verificationAttempts = 0;
    user.verificationLastSentAt = new Date();
    await user.save();
    console.log(`Verification code for ${user.email}: ${code} (DEV ONLY)`);
    res.json({ message: 'Code sent to email. Check your email (or server console for dev)' });
  } catch (e) { res.status(500).json({ message: 'Failed to send' }); }
});

router.post('/verify', auth, async (req, res) => {
  try {
    const { code } = req.body;
    if (!code) return res.status(400).json({ message: 'Code required' });
    const cleanCode = String(code).trim();
    if (!/^\d{6}$/.test(cleanCode)) return res.status(400).json({ message: 'Code must be 6 digits' });
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.isVerified) return res.json({ message: 'Email already verified' });
    if (!user.verificationCode) return res.status(400).json({ message: 'No code sent, request new code' });
    if (user.verificationCodeExpires && new Date() > new Date(user.verificationCodeExpires)) {
      user.verificationCode = null; user.verificationCodeExpires = null; await user.save();
      return res.status(400).json({ message: 'Code expired, request new code' });
    }
    if ((user.verificationAttempts || 0) >= 5) {
      user.verificationCode = null; user.verificationCodeExpires = null; user.verificationAttempts = 0; await user.save();
      return res.status(429).json({ message: 'Too many wrong attempts, request new code' });
    }
    if (user.verificationCode !== cleanCode) {
      user.verificationAttempts = (user.verificationAttempts || 0) + 1; await user.save();
      return res.status(400).json({ message: `Wrong code. ${5 - user.verificationAttempts} attempts left` });
    }
    user.isVerified = true; user.verificationCode = null; user.verificationCodeExpires = null; user.verificationAttempts = 0; await user.save();
    return res.json({ message: 'Email verified!' });
  } catch (e) { res.status(500).json({ message: 'Verify failed' }); }
});

module.exports = router;
