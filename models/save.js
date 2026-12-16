const mongoose = require('mongoose');

const saveSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  videoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Video', required: true, index: true },
  targetType: { type: String, enum: ['video', 'post'], default: 'video' },
  category: { type: String, default: '' }
}, { timestamps: true });

saveSchema.index({ user: 1, videoId: 1, targetType: 1 }, { unique: true });
saveSchema.index({ videoId: 1 });

module.exports = mongoose.models.Save || mongoose.model('Save', saveSchema);
