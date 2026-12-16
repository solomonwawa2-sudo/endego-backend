const axios = require('axios');
async function checkVideoModeration(videoUrl) {
  try {
    if (!process.env.SIGHTENGINE_API_USER || !process.env.SIGHTENGINE_API_SECRET) return { approved: false, needsReview: true, reason: 'Moderation service not configured, manual review', scores: {} };
    const res = await axios.get('https://api.sightengine.com/1.0/video/check.json', { params: { stream_url: videoUrl, models: 'nudity-2.0,violence,sexual', api_user: process.env.SIGHTENGINE_API_USER, api_secret: process.env.SIGHTENGINE_API_SECRET }, timeout: 60000 });
    const data = res.data;
    const sexualActivity = data.nudity?.sexual_activity || 0; const sexualDisplay = data.nudity?.sexual_display || 0; const erotic = data.nudity?.erotic || 0; const violence = data.violence?.prob || 0; const gore = data.gore?.prob || 0;
    const maxScore = Math.max(sexualActivity, sexualDisplay, erotic, violence, gore);
    const scores = { sexualActivity, sexualDisplay, erotic, violence, gore, maxScore };
    if (maxScore > 0.7) return { approved: false, needsReview: false, reason: 'Inappropriate content detected (nude / sexual / violence)', scores };
    if (maxScore > 0.4) return { approved: false, needsReview: true, reason: 'Needs manual review - possible inappropriate content', scores };
    return { approved: true, needsReview: false, reason: 'Clean', scores };
  } catch (e) { console.log('Moderation API failed:', e.message); return { approved: false, needsReview: true, reason: 'Moderation check failed, manual review', scores: {} }; }
}
async function checkImageModeration(imageUrl) {
  try {
    if (!process.env.SIGHTENGINE_API_USER || !process.env.SIGHTENGINE_API_SECRET) return { approved: false, needsReview: true, reason: 'Moderation not configured' };
    const res = await axios.get('https://api.sightengine.com/1.0/check.json', { params: { url: imageUrl, models: 'nudity-2.0,sexual,violence,gore', api_user: process.env.SIGHTENGINE_API_USER, api_secret: process.env.SIGHTENGINE_API_SECRET }, timeout: 30000 });
    const nudity = res.data.nudity || {}; const maxScore = Math.max(nudity.sexual_activity || 0, nudity.sexual_display || 0, nudity.erotic || 0, res.data.violence?.prob || 0, res.data.gore?.prob || 0);
    if (maxScore > 0.7) return { approved: false, reason: 'Inappropriate image' }; if (maxScore > 0.4) return { approved: false, needsReview: true, reason: 'Needs manual review' }; return { approved: true };
  } catch (e) { return { approved: false, needsReview: true, reason: 'Moderation check failed' }; }
}
module.exports = { checkVideoModeration, checkImageModeration };
