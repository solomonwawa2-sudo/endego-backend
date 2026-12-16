const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema({
  reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  targetId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  targetType: { type: String, enum: ['video', 'post', 'user', 'comment'], required: true },
  reason: { type: String, enum: ['spam', 'harassment', 'nudity', 'violence', 'fake', 'copyright', 'other'], required: true },
  details: { type: String, default: '', maxlength: 500 },
  status: { type: String, enum: ['pending', 'reviewed', 'actioned', 'ignored'], default: 'pending', index: true }
}, { timestamps: true });

reportSchema.index({ reporter: 1, targetId: 1, targetType: 1, reason: 1 }, { unique: true });

module.exports = mongoose.models.Report || mongoose.model('Report', reportSchema);
