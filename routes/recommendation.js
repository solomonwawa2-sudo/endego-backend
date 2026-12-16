const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const controller = require('../controller/recommendationController');
router.get('/feed', auth, controller.getFeed);
router.get('/for-you', auth, controller.getFeed);
router.post('/track', auth, controller.trackEngagement);
module.exports = router;
