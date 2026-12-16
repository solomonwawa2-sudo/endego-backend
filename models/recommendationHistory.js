const mongoose = require('mongoose');

const recommendationHistorySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  contentId: { type: mongoose.Schema.Types.ObjectId, required: true },
  contentType: { type: String, enum: ['video', 'post'], required: true },
  cycleId: { type: Number, required: true },
  shownAt: { type: Date, default: Date.now }
}, { timestamps: true });

recommendationHistorySchema.index({ userId: 1, contentId: 1, contentType: 1, cycleId: 1 }, { unique: true });
recommendationHistorySchema.index({ userId: 1, cycleId: -1 });

module.exports = mongoose.models.RecommendationHistory || mongoose.model('RecommendationHistory', recommendationHistorySchema);
