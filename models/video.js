const mongoose = require('mongoose');

const videoSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  creatorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  title: { type: String, default: '', maxlength: 100 },
  caption: { type: String, default: '', maxlength: 500 },
  hashtags: [{ type: String, maxlength: 30 }],
  category: { type: String, default: 'entertainment', index: true },
  categoryId: { type: String, default: 'entertainment' },
  country: { type: String, default: 'NG', maxlength: 5, uppercase: true },
  videoType: { type: String, enum: ['short', 'watch'], default: 'short', index: true },
  videoUrl: { type: String, required: true },
  public_id: { type: String, default: '' },
  thumbnail: { type: String, default: '' },
  duration: { type: Number, default: 30, min: 0, max: 3600 },
  status: { type: String, enum: ['pending', 'published', 'review', 'rejected', 'removed'], default: 'pending', index: true },
  visibility: { type: String, enum: ['public', 'private'], default: 'private' },
  moderationStatus: { type: String, enum: ['pending', 'approved', 'review', 'rejected'], default: 'pending', index: true },
  moderationReason: { type: String, default: '' },
  moderationScores: { type: Object, default: {} },
  moderatedAt: { type: Date, default: null },
  moderatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  qualityScore: { type: Number, default: 5 },
  views: { type: Number, default: 0 },
  likesCount: { type: Number, default: 0 },
  commentsCount: { type: Number, default: 0 },
  sharesCount: { type: Number, default: 0 },
  savesCount: { type: Number, default: 0 },
  engagementStats: {
    views: { type: Number, default: 0 },
    likes: { type: Number, default: 0 },
    comments: { type: Number, default: 0 },
    shares: { type: Number, default: 0 }
  },
  isDeleted: { type: Boolean, default: false }
}, { timestamps: true });

videoSchema.index({ status: 1, visibility: 1, moderationStatus: 1, createdAt: -1 });
videoSchema.index({ category: 1, status: 1, createdAt: -1 });
videoSchema.index({ videoType: 1, status: 1, createdAt: -1 });

module.exports = mongoose.models.Video || mongoose.model('Video', videoSchema);
