const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const ALLOWED_TYPES = ['like', 'comment', 'follow', 'repost', 'share', 'new_video'];
const ALLOWED_TARGET_TYPES = ['video', 'post', 'comment', 'user'];
async function createNotification(receiver, sender, type, targetId, targetType, text) {
  try {
    if (!receiver || !sender) return null; if (receiver.toString() === sender.toString()) return null;
    if (!ALLOWED_TYPES.includes(type)) return null;
    const safeTargetType = ALLOWED_TARGET_TYPES.includes(targetType) ? targetType : 'video';
    let safeTargetId = null; if (targetId && mongoose.Types.ObjectId.isValid(targetId)) safeTargetId = targetId;
    const safeText = typeof text === 'string' ? text.replace(/<script.*?>.*?<\/script>/gi, '').slice(0, 200) : '';
    return await Notification.create({ receiver, sender, type, targetId: safeTargetId, targetType: safeTargetType, text: safeText });
  } catch (err) { console.error('Notification failed (non-blocking):', err.message); return null; }
}
module.exports = createNotification;
