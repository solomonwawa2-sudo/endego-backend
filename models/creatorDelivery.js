const mongoose = require('mongoose');

const creatorDeliverySchema = new mongoose.Schema({
  videoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Video', required: true, index: true },
  creatorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  stage: { type: Number, default: 0 },
  impressionAt: { type: Date, default: Date.now },
  watchDuration: { type: Number, default: 0 },
  qualifiedView: { type: Boolean, default: false },
  completed: { type: Boolean, default: false },
  liked: { type: Boolean, default: false },
  shared: { type: Boolean, default: false },
  commented: { type: Boolean, default: false },
  saved: { type: Boolean, default: false },
  notInterested: { type: Boolean, default: false },
  reported: { type: Boolean, default: false }
}, { timestamps: true });

creatorDeliverySchema.index({ videoId: 1, userId: 1 }, { unique: true });
creatorDeliverySchema.index({ videoId: 1, impressionAt: 1 });

module.exports = mongoose.models.CreatorDelivery || mongoose.model('CreatorDelivery', creatorDeliverySchema);
