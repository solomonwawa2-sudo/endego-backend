const mongoose = require('mongoose');

const shareSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  videoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Video', required: true, index: true },
  platform: { type: String, enum: ['whatsapp', 'link', 'tiktok', 'instagram', 'telegram', 'copy', 'other'], default: 'link' }
}, { timestamps: true });

shareSchema.index({ videoId: 1, createdAt: -1 });

module.exports = mongoose.models.Share || mongoose.model('Share', shareSchema);
