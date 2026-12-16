const mongoose = require('mongoose');

const creatorCampaignSchema = new mongoose.Schema({
  videoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Video', required: true, unique: true, index: true },
  creatorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  categoryId: { type: String, default: null },
  country: { type: String, default: null },
  status: { type: String, enum: ['pending', 'testing', 'expanding', 'paused', 'rejected', 'completed'], default: 'pending', index: true },
  stage: { type: Number, default: 0 },
  metrics: { type: Object, default: {} },
  performanceScore: { type: Number, default: 0 },
  nextEvaluationAt: { type: Date, default: null },
  lastEvaluatedAt: { type: Date, default: null }
}, { timestamps: true });

creatorCampaignSchema.index({ status: 1, nextEvaluationAt: 1 });

module.exports = mongoose.models.CreatorCampaign || mongoose.model('CreatorCampaign', creatorCampaignSchema);
