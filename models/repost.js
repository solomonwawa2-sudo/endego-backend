const mongoose = require('mongoose');

const repostSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  videoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Video', required: true, index: true },
  caption: { type: String, default: '', maxlength: 300 }
}, { timestamps: true });

repostSchema.index({ user: 1, videoId: 1 }, { unique: true });

module.exports = mongoose.models.Repost || mongoose.model('Repost', repostSchema);
