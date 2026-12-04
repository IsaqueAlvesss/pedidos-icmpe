const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { ensureDir } = require('../utils/files');

const allowedMime = [
  'application/pdf',
  'image/jpeg',
  'image/png'
];

const allowedExt = ['.pdf', '.jpg', '.jpeg', '.png'];

const videoMime = ['video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp'];
const videoExt = ['.mp4', '.mov', '.webm', '.3gp'];
const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const VIDEO_MAX_BYTES = 100 * 1024 * 1024;

function isVideoFile(file) {
  return !!file && videoMime.includes(file.mimetype);
}

function createUploader(uploadDir, options = {}) {
  ensureDir(uploadDir);

  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const hash = crypto.randomBytes(16).toString('hex');
      cb(null, `${hash}${ext}`);
    }
  });

  const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowedMime.includes(file.mimetype) && allowedExt.includes(ext)) {
      return cb(null, true);
    }
    if (options.allowVideo && videoMime.includes(file.mimetype) && videoExt.includes(ext)) {
      return cb(null, true);
    }
    return cb(new Error(options.allowVideo
      ? 'Tipo de arquivo inválido. Envie fotos JPG/PNG e vídeo MP4, MOV ou WEBM.'
      : 'Tipo de arquivo inválido. Envie PDF, JPG ou PNG.'));
  };

  return multer({
    storage,
    fileFilter,
    limits: {
      fileSize: options.allowVideo ? VIDEO_MAX_BYTES : IMAGE_MAX_BYTES,
      files: options.maxFiles || 3
    }
  });
}

module.exports = {
  createUploader,
  allowedMime,
  allowedExt,
  videoMime,
  isVideoFile,
  IMAGE_MAX_BYTES,
  VIDEO_MAX_BYTES
};
