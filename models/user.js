const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, lowercase: true, trim: true, minlength: 3, maxlength: 30, index: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  password: { type: String, default: null },
  googleId: { type: String, default: null, sparse: true },
  appleId: { type: String, default: null, sparse: true },
  authProvider: { type: String, enum: ['local', 'google', 'apple'], default: 'local' },
  avatar: { type: String, default: '' },
  bio: { type: String, default: '', maxlength: 150 },
  country: { type: String, default: 'NG', maxlength: 5, uppercase: true },
  interestedCategories: [{ type: String, maxlength: 30 }],
  selectedCategories: [{ type: String, maxlength: 30 }],
  followers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  following: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  isVerified: { type: Boolean, default: false },
  isAdmin: { type: Boolean, default: false },
  isBanned: { type: Boolean, default: false },
  accountStatus: { type: String, enum: ['active', 'suspended', 'banned'], default: 'active' },
  verificationCode: { type: String, default: null },
  verificationCodeExpires: { type: Date, default: null },
  verificationAttempts: { type: Number, default: 0 },
  verificationLastSentAt: { type: Date, default: null },
  resetCode: { type: String, default: null },
  resetCodeExpires: { type: Date, default: null },
  resetAttempts: { type: Number, default: 0 },
  resetLastSentAt: { type: Date, default: null }
}, { timestamps: true });

userSchema.index({ username: 'text' });

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
