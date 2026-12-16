const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const os = require('os');
const auth = require('../middleware/auth');
const { cloudinary, uploadVideo, uploadImage } = require('../config/cloudinary');
const router = express.Router();
const TMP_DIR = path.join(os.tmpdir(), 'endego-chunks');
if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR, { recursive: true });
const chunkUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });
const handleUpload = (uploader, field) => (req, res, next) => {
  uploader.single(field)(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ message: 'File too big. Video max 100MB for direct upload, use chunked upload for bigger files' });
      return res.status(400).json({ message: 'Upload failed: ' + err.message });
    }
    if (err) return res.status(400).json({ message: err.message });
    next();
  });
};
router.post('/video', auth, handleUpload(uploadVideo, 'video'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No video file' });
    res.status(201).json({ message: 'Video uploaded to Cloudinary', videoUrl: req.file.path, public_id: req.file.filename, size: req.file.size });
  } catch (e) { res.status(500).json({ message: 'Video upload failed', error: e.message }); }
});
router.post('/image', auth, handleUpload(uploadImage, 'image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No image file' });
    res.status(201).json({ message: 'Image uploaded', imageUrl: req.file.path, public_id: req.file.filename, size: req.file.size });
  } catch (e) { res.status(500).json({ message: 'Image upload failed', error: e.message }); }
});
router.post('/video/chunk/start', auth, async (req, res) => {
  try {
    const { fileName, fileSize, totalChunks } = req.body;
    if (!fileName || !totalChunks) return res.status(400).json({ message: 'fileName and totalChunks required' });
    const uploadId = `${req.user.id}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const uploadDir = path.join(TMP_DIR, uploadId);
    fs.mkdirSync(uploadDir, { recursive: true });
    fs.writeFileSync(path.join(uploadDir, 'meta.json'), JSON.stringify({ fileName, fileSize, totalChunks, userId: req.user.id, createdAt: Date.now() }));
    res.json({ uploadId, message: 'Upload started, send chunks now' });
  } catch (e) { res.status(500).json({ message: 'Start failed', error: e.message }); }
});
router.post('/video/chunk', auth, chunkUpload.single('chunk'), async (req, res) => {
  try {
    const { uploadId, chunkIndex, totalChunks } = req.body;
    if (!uploadId || chunkIndex === undefined) return res.status(400).json({ message: 'uploadId and chunkIndex required' });
    if (!req.file) return res.status(400).json({ message: 'Chunk file required' });
    const uploadDir = path.join(TMP_DIR, uploadId);
    if (!fs.existsSync(uploadDir)) return res.status(404).json({ message: 'Upload session not found, call /start again' });
    fs.writeFileSync(path.join(uploadDir, `${chunkIndex}.chunk`), req.file.buffer);
    const files = fs.readdirSync(uploadDir).filter(f => f.endsWith('.chunk'));
    res.json({ success: true, chunkIndex: Number(chunkIndex), received: files.length, totalChunks: Number(totalChunks), done: files.length >= Number(totalChunks) });
  } catch (e) { res.status(500).json({ message: 'Chunk failed', error: e.message }); }
});
router.post('/video/chunk/complete', auth, async (req, res) => {
  try {
    const { uploadId, fileName } = req.body;
    if (!uploadId) return res.status(400).json({ message: 'uploadId required' });
    const uploadDir = path.join(TMP_DIR, uploadId);
    if (!fs.existsSync(uploadDir)) return res.status(404).json({ message: 'Upload session not found' });
    const metaPath = path.join(uploadDir, 'meta.json');
    const meta = fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, 'utf8')) : { fileName: fileName || 'video.mp4' };
    const chunkFiles = fs.readdirSync(uploadDir).filter(f => f.endsWith('.chunk')).sort((a, b) => parseInt(a) - parseInt(b));
    if (!chunkFiles.length) return res.status(400).json({ message: 'No chunks found' });
    const finalPath = path.join(uploadDir, 'final_' + (meta.fileName || 'video.mp4').replace(/[^a-zA-Z0-9._-]/g, ''));
    const writeStream = fs.createWriteStream(finalPath);
    for (const chunkFile of chunkFiles) writeStream.write(fs.readFileSync(path.join(uploadDir, chunkFile)));
    await new Promise((resolve, reject) => { writeStream.end(() => resolve()); writeStream.on('error', reject); });
    const result = await cloudinary.uploader.upload_large(finalPath, { resource_type: 'video', folder: 'endego/videos', chunk_size: 6000000, eager: [{ width: 720, height: 1280, crop: 'limit', quality: 'auto:good', video_codec: 'auto', format: 'mp4' }], eager_async: true });
    try { fs.rmSync(uploadDir, { recursive: true, force: true }); } catch (e) {}
    // IMPORTANT: Return videoUrl + public_id so frontend can call POST /api/videos/from-url to create Video + run moderation
    res.status(201).json({ message: 'Video uploaded + compressed, now call POST /api/videos/from-url to create video + moderation', videoUrl: result.secure_url, public_id: result.public_id, originalSize: meta.fileSize, compressedSize: result.bytes, duration: result.duration, width: result.width, height: result.height });
  } catch (e) { console.error('Chunk complete failed:', e.message); res.status(500).json({ message: 'Complete failed', error: e.message }); }
});
router.delete('/video/chunk/:uploadId', auth, async (req, res) => {
  try {
    const uploadDir = path.join(TMP_DIR, req.params.uploadId);
    if (fs.existsSync(uploadDir)) fs.rmSync(uploadDir, { recursive: true, force: true });
    res.json({ message: 'Upload cancelled, temp files deleted' });
  } catch (e) { res.status(500).json({ message: 'Cancel failed' }); }
});
module.exports = router;
