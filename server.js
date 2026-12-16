require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/user');
const uploadRoutes = require('./routes/upload');
const postRoutes = require('./routes/post');
const likeRoutes = require('./routes/like');
const commentRoutes = require('./routes/comment');
const videoRoutes = require('./routes/video');
const reportRoutes = require('./routes/report');
const repostRoutes = require('./routes/repost');
const shareRoutes = require('./routes/share');
const saveRoutes = require('./routes/save');
const emailVerificationRoutes = require('./routes/emailVerification');
const passwordRoutes = require('./routes/password');
const notificationRoutes = require('./routes/notification');
const recommendationRoutes = require('./routes/recommendation');
const creatorRoutes = require('./routes/creator');
const app = express();
const PORT = process.env.PORT || 3000;
app.set('trust proxy', 1);
connectDB();
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
const FRONTEND_URL = process.env.FRONTEND_URL;
const allowedOrigins = FRONTEND_URL ? FRONTEND_URL.split(',').map(s => s.trim()) : ['http://localhost:3000', 'http://localhost:5173', 'http://localhost:8080'];
app.use(cors({ origin: (origin, cb) => { if (!origin) return cb(null, true); if (allowedOrigins.includes(origin)) return cb(null, true); return cb(null, false); }, credentials: true }));
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, message: { message: 'Too many login attempts, try again later' }, standardHeaders: true, legacyHeaders: false });
app.use('/api/auth', authLimiter); app.use('/api/email-verification', authLimiter); app.use('/api/password', authLimiter);
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 1000, message: { message: 'Too many requests, calm down, try again in 15 mins' }, standardHeaders: true, legacyHeaders: false, skip: (req) => req.path.startsWith('/auth') || req.path.startsWith('/email-verification') || req.path.startsWith('/password') });
app.use('/api', limiter);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use((req, res, next) => {
  const check = (obj) => { if (obj && typeof obj === 'object') { if (Array.isArray(obj)) return obj.every(check); for (const key of Object.keys(obj)) { if (key.startsWith('$') || key.includes('.')) return false; if (!check(obj[key])) return false; } } return true; };
  if (!check(req.body) || !check(req.query) || !check(req.params)) return res.status(400).json({ message: 'Invalid input' });
  next();
});
app.use((req, res, next) => {
  const clean = (obj) => { if (typeof obj === 'string') return obj.replace(/<script.*?>.*?<\/script>/gi, '').replace(/javascript:/gi, ''); if (Array.isArray(obj)) return obj.map(clean); if (obj && typeof obj === 'object') { for (const k of Object.keys(obj)) obj[k] = clean(obj[k]); } return obj; };
  if (req.body) req.body = clean(req.body);
  next();
});
app.use('/api/auth', authRoutes); app.use('/api/users', userRoutes); app.use('/api/upload', uploadRoutes); app.use('/api/posts', postRoutes); app.use('/api/likes', likeRoutes); app.use('/api/comments', commentRoutes); app.use('/api/videos', videoRoutes); app.use('/api/reports', reportRoutes); app.use('/api/reposts', repostRoutes); app.use('/api/shares', shareRoutes); app.use('/api/saves', saveRoutes); app.use('/api/email-verification', emailVerificationRoutes); app.use('/api/password', passwordRoutes); app.use('/api/notifications', notificationRoutes); app.use('/api/recommend', recommendationRoutes); app.use('/api/creator', creatorRoutes);
app.get('/', (req, res) => res.send('Server is running'));
app.get('/health', (req, res) => res.json({ status: 'ok', db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' }));
app.use((req, res) => res.status(404).json({ message: 'Road no exist' }));
app.use((err, req, res, next) => { console.error('SERVER ERROR:', err); res.status(500).json({ message: 'Something went wrong, try again' }); });
const server = app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
try {
  const CreatorCampaign = require('./models/CreatorCampaign');
  const { evaluateCreatorVideo } = require('./algorithm/creatorDistribution');
  const models = { CreatorCampaign, Video: require('./models/Video'), CreatorDelivery: require('./models/CreatorDelivery') };
  setInterval(async () => {
    try {
      const due = await CreatorCampaign.find({ status: { $in: ['testing', 'expanding'] }, nextEvaluationAt: { $lte: new Date() } }).limit(20).lean();
      for (const c of due) { const vid = c.videoId || c.video; if (vid) await evaluateCreatorVideo({ models, videoId: vid }).catch(() => {}); }
    } catch (e) { console.log('Auto-evaluate failed', e.message); }
  }, 5 * 60 * 1000);
  console.log('Auto-evaluate started (every 5 mins)');
} catch (e) { console.log('Auto-evaluate not started:', e.message); }
process.on('unhandledRejection', (err) => console.error('UNHANDLED REJECTION:', err));
process.on('uncaughtException', (err) => { console.error('UNCAUGHT EXCEPTION:', err); server.close(() => process.exit(1)); });
const graceful = async () => { console.log('Shutting down gently...'); server.close(async () => { try { await mongoose.connection.close(); } catch (e) {} process.exit(0); }); };
process.on('SIGTERM', graceful); process.on('SIGINT', graceful);