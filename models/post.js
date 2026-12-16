const mongoose = require('mongoose');

const postSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  creatorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  caption: { type: String, default: '', maxlength: 1000 },
  mediaUrl: { type: String, default: '' },
  type: { type: String, enum: ['image', 'text', 'video'], default: 'image' },
  category: { type: String, default: 'entertainment' },
  categoryId: { type: String, default: 'entertainment' },
  country: { type: String, default: 'NG', maxlength: 5, uppercase: true },
  status: { type: String, enum: ['published', 'removed'], default: 'published' },
  visibility: { type: String, enum: ['public', 'private'], default: 'public' },
  qualityScore: { type: Number, default: 5 },
  engagementStats: {
    views: { type: Number, default: 0 },
    likes: { type: Number, default: 0 },
    comments: { type: Number, default: 0 },
    shares: { type: Number, default: 0 }
  },
  isDeleted: { type: Boolean, default: false }
}, { timestamps: true });

postSchema.index({ status: 1, visibility: 1, createdAt: -1 });

module.exports = mongoose.models.Post || mongoose.model('Post', postSchema);
