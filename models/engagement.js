const mongoose = require('mongoose');

const engagementSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  creatorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  videoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Video', default: null },
  category: { type: String, default: '' },
  event: { type: String, enum: ['view', 'watch_complete', 'like', 'comment', 'share', 'save', 'follow', 'skip', 'not_interested'], required: true }
}, { timestamps: true });

engagementSchema.index({ userId: 1, createdAt: -1 });
engagementSchema.index({ category: 1, event: 1, createdAt: -1 });

module.exports = mongoose.models.Engagement || mongoose.model('Engagement', engagementSchema);
