const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const fs = require('fs/promises');
const { removeUploadedFiles } = require('../utils/files');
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

function matchesSignature(bytes, mime) {
  if (mime === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === 'image/png') return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mime === 'application/pdf') return bytes.subarray(0, 5).toString() === '%PDF-';
  if (['video/mp4', 'video/quicktime', 'video/3gpp'].includes(mime)) return bytes.subarray(4, 8).toString() === 'ftyp';
  if (mime === 'video/webm') return bytes.subarray(0, 4).equals(Buffer.from([26, 69, 223, 163]));
  return false;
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

  const uploader = multer({
    storage,
    fileFilter,
    limits: {
      fileSize: options.allowVideo ? VIDEO_MAX_BYTES : IMAGE_MAX_BYTES,
      fields: 50,
      fieldSize: 64 * 1024,
      parts: 65,
      files: options.maxFiles || 3
    }
  });
  for (const method of ['fields', 'array', 'single']) {
    const original = uploader[method].bind(uploader);
    uploader[method] = (...args) => {
      const middleware = original(...args);
      return (req, res, next) => middleware(req, res, async error => {
        const files = req.file ? [req.file] : Array.isArray(req.files) ? req.files : Object.values(req.files || {}).flat();
        try {
          if (error) throw error;
          for (const file of files) {
            if (!isVideoFile(file) && file.size > IMAGE_MAX_BYTES) throw new Error('Cada foto ou PDF pode ter até 10MB.');
            const handle = await fs.open(file.path, 'r');
            let bytes;
            try {
              const buffer = Buffer.alloc(32);
              const result = await handle.read(buffer, 0, 32, 0);
              bytes = buffer.subarray(0, result.bytesRead);
            } finally { await handle.close(); }
            if (!matchesSignature(bytes, file.mimetype)) throw new Error('O conteúdo de um arquivo não corresponde ao tipo informado. Envie um arquivo JPG, PNG, PDF ou vídeo válido.');
          }
          return next();
        } catch (validationError) {
          removeUploadedFiles(files, uploadDir);
          return next(validationError);
        }
      });
    };
  }
  return uploader;
}

module.exports = {
  createUploader,
  allowedMime,
  allowedExt,
  videoMime,
  isVideoFile,
  IMAGE_MAX_BYTES,
  VIDEO_MAX_BYTES,
  matchesSignature
};
