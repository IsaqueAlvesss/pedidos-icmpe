const fs = require('fs');
const path = require('path');

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function safeUnlink(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (err) {
    // ignore cleanup errors
  }
}

function removeUploadedFiles(files, baseDir) {
  if (!files || !Array.isArray(files)) return;
  files.forEach((file) => {
    const target = baseDir ? path.join(baseDir, file.filename || file.stored_name || '') : file.path;
    if (target) safeUnlink(target);
  });
}

module.exports = {
  ensureDir,
  safeUnlink,
  removeUploadedFiles
};
