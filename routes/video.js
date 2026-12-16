const express = require('express');
const mongoose = require('mongoose');
const Video = require('../models/Video');
const User = require('../models/User');
const auth = require('../middleware/auth');
const { uploadVideo, cloudinary } = require('../config/cloudinary');
const createNotification = require('../utils/createNotification');
const creatorDistribution = require('../algorithm/creatorDistribution');
const { checkVideoModeration } = require('../utils/moderation');
const CreatorCampaign = require('../models/CreatorCampaign');
const CreatorDelivery = require('../models/CreatorDelivery');
const models = { Video, CreatorCampaign, CreatorDelivery };
const router = express.Router();
const ALLOWED_CATEGORIES = ['entertainment', 'comedy', 'music', 'sports', 'education', 'gaming', 'food', 'fashion', 'tech', 'news', 'lifestyle', 'dance'];

// Helper: Run moderation in background, don't block user
async function runModeration(video) {
  try {
    const result = await checkVideoModeration(video.videoUrl);
    if (result.approved) {
      await Video.findByIdAndUpdate(video._id, {
        status: 'published',
        visibility: 'public',
        moderationStatus: 'approved',
        moderationReason: 'Clean',
        moderationScores: result.scores || {},
        moderatedAt: new Date()
      });
      await creatorDistribution.startCreatorCampaign({ models, videoId: video._id, creatorId: video.creatorId || video.user }).catch(e => console.log('Campaign start failed:', e.message));
      const creator = await User.findById(video.user).select('username followers').lean();
      if (creator && creator.followers) Promise.allSettled(creator.followers.slice(0, 500).map(fid => createNotification(fid, video.user, 'new_video', video._id, 'video', `${creator.username} posted a new video`))).catch(() => {});
    } else if (result.needsReview) {
      await Video.findByIdAndUpdate(video._id, {
        status: 'review',
        visibility: 'private',
        moderationStatus: 'review',
        moderationReason: result.reason,
        moderationScores: result.scores || {},
        moderatedAt: new Date()
      });
    } else {
      await Video.findByIdAndUpdate(video._id, {
        status: 'rejected',
        visibility: 'private',
        moderationStatus: 'rejected',
        moderationReason: result.reason,
        moderationScores: result.scores || {},
        moderatedAt: new Date()
      });
      if (video.public_id) await cloudinary.uploader.destroy(video.public_id, { resource_type: 'video' }).catch(() => {});
    }
  } catch (e) {
    await Video.findByIdAndUpdate(video._id, { status: 'review', moderationStatus: 'review', moderationReason: 'Moderation error, manual review' }).catch(() => {});
  }
}

// Helper: Build Video doc from fields (used by both / and /from-url)
function cleanVideoFields(body) {
  const { title, caption, hashtags, category, videoType, country, duration } = body;
  const cleanTitle = String(title || '').slice(0, 100);
  const cleanCaption = String(caption || '').slice(0, 500);
  const finalCategory = ALLOWED_CATEGORIES.includes(category) ? category : 'entertainment';
  const cleanVideoType = ['short', 'watch'].includes(videoType) ? videoType : 'short';
  const cleanHashtags = hashtags ? String(hashtags).split(',').map(h => h.trim().replace(/[^a-zA-Z0-9_]/g, '').slice(0, 30)).filter(Boolean).slice(0, 20) : [];
  return {
    title: cleanTitle,
    caption: cleanCaption,
    hashtags: cleanHashtags,
    category: finalCategory,
    categoryId: finalCategory,
    country: country ? String(country).slice(0, 5).toUpperCase() : 'NG',
    videoType: cleanVideoType,
    duration: Math.max(0, Math.min(3600, Number(duration) || 30))
  };
}

// 1. DIRECT UPLOAD (small videos < 100MB) - file via multer
router.post('/', auth, uploadVideo.single('video'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Video file required' });
    const fields = cleanVideoFields(req.body);
    const video = await Video.create({
      user: req.user.id,
      creatorId: req.user.id,
      ...fields,
      videoUrl: req.file.path,
      public_id: req.file.filename || '',
      thumbnail: '',
      status: 'pending',
      visibility: 'private',
      moderationStatus: 'pending',
      qualityScore: 5,
      engagementStats: { views: 0, likes: 0, comments: 0, shares: 0 }
    });
    runModeration(video).catch(() => {});
    await video.populate('user', 'username avatar');
    res.status(201).json({ ...video.toObject(), message: 'Video uploaded, checking for inappropriate content...' });
  } catch (e) { res.status(500).json({ message: 'Video upload failed', error: e.message }); }
});

// 2. CHUNKED UPLOAD (big videos > 100MB) - videoUrl from /api/upload/video/chunk/complete
// Frontend flow: chunk start -> chunk -> complete (get videoUrl) -> call THIS route
router.post('/from-url', auth, async (req, res) => {
  try {
    const { videoUrl, public_id, thumbnail, duration } = req.body;

    // SECURITY: Must be a real URL, must be Cloudinary (no allow user to pass any porn URL from internet)
    if (!videoUrl || typeof videoUrl !== 'string') return res.status(400).json({ message: 'videoUrl required - upload via /api/upload/video/chunk/complete first' });
    if (videoUrl.length > 1000) return res.status(400).json({ message: 'videoUrl too long' });
    if (!videoUrl.startsWith('https://res.cloudinary.com/')) return res.status(400).json({ message: 'videoUrl must be from Cloudinary - upload via chunked upload first' });
    if (!videoUrl.includes('/video/upload/') && !videoUrl.includes('/video/')) return res.status(400).json({ message: 'videoUrl must be a video' });

    const cleanPublicId = public_id ? String(public_id).slice(0, 300) : '';
    const cleanThumbnail = thumbnail ? String(thumbnail).slice(0, 1000) : '';

    const fields = cleanVideoFields(req.body);

    const video = await Video.create({
      user: req.user.id,
      creatorId: req.user.id,
      ...fields,
      duration: duration ? Math.max(0, Math.min(3600, Number(duration) || 30)) : fields.duration,
      videoUrl: videoUrl.trim(),
      public_id: cleanPublicId,
      thumbnail: cleanThumbnail,
      status: 'pending',
      visibility: 'private',
      moderationStatus: 'pending',
      qualityScore: 5,
      engagementStats: { views: 0, likes: 0, comments: 0, shares: 0 }
    });

    // Same moderation as direct upload - no bypass
    runModeration(video).catch(() => {});

    await video.populate('user', 'username avatar');
    res.status(201).json({ ...video.toObject(), message: 'Video uploaded, checking for inappropriate content...' });
  } catch (e) { res.status(500).json({ message: 'Video create failed', error: e.message }); }
});

// ADMIN: Get videos waiting for manual review
router.get('/admin/review', auth, async (req, res) => {
  try {
    if (!req.user.isAdmin) return res.status(403).json({ message: 'Admin only' });
    const videos = await Video.find({ status: 'review', moderationStatus: 'review' }).sort({ createdAt: -1 }).limit(50).populate('user', 'username avatar');
    res.json(videos);
  } catch (e) { res.status(500).json({ message: 'Failed' }); }
});

// ADMIN: Approve / Reject manually
router.post('/admin/review/:id', auth, async (req, res) => {
  try {
    if (!req.user.isAdmin) return res.status(403).json({ message: 'Admin only' });
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'Invalid video id' });
    const { action } = req.body;
    if (!['approve', 'reject'].includes(action)) return res.status(400).json({ message: 'Action must be approve or reject' });
    const video = await Video.findById(req.params.id);
    if (!video) return res.status(404).json({ message: 'Video not found' });
    if (action === 'approve') {
      video.status = 'published'; video.visibility = 'public'; video.moderationStatus = 'approved'; video.moderationReason = 'Approved by admin'; video.moderatedAt = new Date(); video.moderatedBy = req.user.id;
      await video.save();
      await creatorDistribution.startCreatorCampaign({ models, videoId: video._id, creatorId: video.creatorId || video.user }).catch(() => {});
      const creator = await User.findById(video.user).select('username followers').lean();
      if (creator && creator.followers) Promise.allSettled(creator.followers.slice(0, 500).map(fid => createNotification(fid, video.user, 'new_video', video._id, 'video', `${creator.username} posted a new video`))).catch(() => {});
      return res.json({ message: 'Video approved and published', video });
    } else {
      video.status = 'rejected'; video.visibility = 'private'; video.moderationStatus = 'rejected'; video.moderationReason = 'Rejected by admin - inappropriate'; video.moderatedAt = new Date(); video.moderatedBy = req.user.id;
      await video.save();
      if (video.public_id) await cloudinary.uploader.destroy(video.public_id, { resource_type: 'video' }).catch(() => {});
      return res.json({ message: 'Video rejected and deleted', video });
    }
  } catch (e) { res.status(500).json({ message: 'Review failed' }); }
});

// USER: Check my video moderation status
router.get('/my/moderation/:id', auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'Invalid video id' });
    const video = await Video.findOne({ _id: req.params.id, user: req.user.id }).select('status moderationStatus moderationReason videoUrl title').lean();
    if (!video) return res.status(404).json({ message: 'Video not found' });
    res.json(video);
  } catch (e) { res.status(500).json({ message: 'Failed' }); }
});

router.get('/feed', async (req, res) => {
  try {
    let page = parseInt(req.query.page) || 1; if (page < 1) page = 1; if (page > 1000) page = 1000;
    let filter = { isDeleted: false, status: 'published', visibility: 'public', moderationStatus: 'approved' };
    if (req.query.type && ['short', 'watch'].includes(req.query.type)) filter.videoType = req.query.type;
    if (req.query.category && ALLOWED_CATEGORIES.includes(req.query.category)) filter.category = req.query.category;
    const videos = await Video.find(filter).sort({ createdAt: -1 }).skip((page - 1) * 10).limit(10).populate('user', 'username avatar');
    res.json(videos);
  } catch (e) { res.status(500).json({ message: 'Feed failed' }); }
});

router.get('/category/:category', async (req, res) => {
  try {
    if (!ALLOWED_CATEGORIES.includes(req.params.category)) return res.status(400).json({ message: 'Invalid category' });
    const videos = await Video.find({ category: req.params.category, isDeleted: false, status: 'published', visibility: 'public', moderationStatus: 'approved' }).sort({ createdAt: -1 }).limit(20).populate('user', 'username avatar');
    res.json(videos);
  } catch (e) { res.status(500).json({ message: 'Failed' }); }
});

router.get('/shorts', async (req, res) => {
  try { const videos = await Video.find({ videoType: 'short', isDeleted: false, status: 'published', visibility: 'public', moderationStatus: 'approved' }).sort({ createdAt: -1 }).limit(20).populate('user', 'username avatar'); res.json(videos); } catch (e) { res.status(500).json({ message: 'Failed' }); }
});

router.get('/watch', async (req, res) => {
  try { const videos = await Video.find({ videoType: 'watch', isDeleted: false, status: 'published', visibility: 'public', moderationStatus: 'approved' }).sort({ createdAt: -1 }).limit(20).populate('user', 'username avatar'); res.json(videos); } catch (e) { res.status(500).json({ message: 'Failed' }); }
});

router.get('/:id', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'Invalid video id' });
    const video = await Video.findOneAndUpdate({ _id: req.params.id, isDeleted: false, status: 'published', visibility: 'public' }, { $inc: { views: 1, 'engagementStats.views': 1 } }, { new: true }).populate('user', 'username avatar');
    if (!video) return res.status(404).json({ message: 'Video not found or still under review' });
    res.json(video);
  } catch (e) { res.status(500).json({ message: 'Failed' }); }
});

router.delete('/:id', auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'Invalid video id' });
    const video = await Video.findById(req.params.id);
    if (!video) return res.status(404).json({ message: 'Not found' });
    if (video.user.toString() !== req.user.id) return res.status(403).json({ message: 'Not your video' });
    video.isDeleted = true; video.status = 'removed'; await video.save();
    await CreatorCampaign.updateOne({ videoId: video._id }, { $set: { status: 'paused' } }).catch(() => {});
    res.json({ message: 'Video deleted' });
  } catch (e) { res.status(500).json({ message: 'Delete failed' }); }
});

module.exports = router;