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

function createUploader(uploadDir) {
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
    return cb(new Error('Tipo de arquivo inválido. Envie PDF, JPG ou PNG.'));
  };

  return multer({
    storage,
    fileFilter,
    limits: {
      fileSize: 10 * 1024 * 1024,
      files: 3
    }
  });
}

module.exports = {
  createUploader,
  allowedMime,
  allowedExt
};
