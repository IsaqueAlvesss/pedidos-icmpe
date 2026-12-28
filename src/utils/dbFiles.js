const fs = require('fs/promises');
const PDFDocument = require('pdfkit');
const pool = require('../db');

async function readUploadedFile(file) {
  if (!file || !file.path) return null;
  return fs.readFile(file.path);
}

async function buildRequestFileValues(requestId, fileType, files) {
  const values = [];
  for (const file of files || []) {
    // Vídeos ficam só no disco: blobs de até 100MB pesariam demais no MySQL.
    const isVideo = file.mimetype && file.mimetype.startsWith('video/');
    const fileData = isVideo ? null : await readUploadedFile(file);
    values.push([
      requestId,
      fileType,
      file.originalname,
      file.filename,
      file.mimetype,
      file.size,
      fileData
    ]);
  }
  return values;
}

// Devolve os ids gravados, na mesma ordem dos arquivos (null quando o banco não informa).
async function insertRequestFiles(connection, requestId, fileType, files) {
  const values = await buildRequestFileValues(requestId, fileType, files);
  const ids = [];
  if (!values.length) return ids;

  for (const value of values) {
    const out = await connection.query(
      `INSERT INTO request_files
       (request_id, file_type, original_name, stored_name, mime_type, size_bytes, file_data)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      value
    );
    const result = Array.isArray(out) ? out[0] : null;
    ids.push(result && result.insertId ? result.insertId : null);
  }
  return ids;
}

function createPdfBuffer(buildFn, options = {}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument(options);
    const chunks = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('error', reject);
    doc.on('end', () => resolve(Buffer.concat(chunks)));

    try {
      buildFn(doc);
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

async function saveGeneratedDocument({ requestId = null, userId = null, documentType, filename, fileBuffer }) {
  if (!fileBuffer || !fileBuffer.length) return null;

  const [result] = await pool.query(
    `INSERT INTO generated_documents
     (request_id, user_id, document_type, filename, mime_type, size_bytes, file_data)
     VALUES (?, ?, ?, ?, 'application/pdf', ?, ?)`,
    [requestId, userId, documentType, filename, fileBuffer.length, fileBuffer]
  );

  return result.insertId;
}

module.exports = {
  buildRequestFileValues,
  insertRequestFiles,
  createPdfBuffer,
  saveGeneratedDocument
};
