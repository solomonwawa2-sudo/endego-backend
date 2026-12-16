const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const multer = require('multer');

// Check if keys dey for .env
if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
  console.error('Cloudinary keys missing in .env');
}

// Connect to Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true
});

// --- VIDEO STORAGE ---
const videoStorage = new CloudinaryStorage({
  cloudinary,
  params: (req, file) => ({
    folder: 'endego/videos',
    resource_type: 'video',
    allowed_formats: ['mp4', 'mov', 'webm'],
    public_id: `${Date.now()}-${Math.round(Math.random() * 1e9)}-${file.originalname.replace(/\.[^/.]+$/, '')}`
  })
});

// --- IMAGE STORAGE ---
const imageStorage = new CloudinaryStorage({
  cloudinary,
  params: (req, file) => ({
    folder: 'endego/images',
    resource_type: 'image',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
    public_id: `${Date.now()}-${Math.round(Math.random() * 1e9)}-${file.originalname.replace(/\.[^/.]+$/, '')}`
  })
});

// --- FILE FILTERS ---
const videoFileFilter = (req, file, cb) => {
  const m = ['video/mp4', 'video/quicktime', 'video/webm', 'video/mpeg'];
  if (m.includes(file.mimetype)) cb(null, true);
  else cb(new Error('Only mp4, mov, webm videos allowed'), false);
};

const imageFileFilter = (req, file, cb) => {
  const m = ['image/jpeg', 'image/png', 'image/webp'];
  if (m.includes(file.mimetype)) cb(null, true);
  else cb(new Error('Only jpg, png, webp images allowed'), false);
};

// --- MULTER UPLOADS ---
const uploadVideo = multer({
  storage: videoStorage,
  fileFilter: videoFileFilter,
  limits: { fileSize: 100 * 1024 * 1024, files: 1 }
});

const uploadImage = multer({
  storage: imageStorage,
  fileFilter: imageFileFilter,
  limits: { fileSize: 10 * 1024 * 1024, files: 1 }
});

module.exports = { cloudinary, uploadVideo, uploadImage };
