// Página pública do vídeo de um pedido, aberta pelo link assinado do relatório para o pastor.
// Não precisa de login: quem tem o link assiste. O link vence sozinho (ver utils/videoLinks).
const express = require('express');
const fs = require('fs');
const path = require('path');
const rateLimit = require('express-rate-limit');
const pool = require('../db');
const { readVideoToken, formatDay, LINK_DAYS } = require('../utils/videoLinks');
const { coverForVideo } = require('../utils/videoCovers');

const router = express.Router();
const anexosDir = path.join(__dirname, '..', '..', 'uploads', 'anexos');
const OS_KIND_VALUES = ['OS_SONORIZACAO', ['PRE', 'OS', 'SONORIZACAO'].join('_')];

const pageLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => res.status(429).type('text/plain').send('Muitos acessos seguidos desta conexão. Aguarde alguns minutos e abra o link de novo.')
});

// O player pede o vídeo em vários pedaços (Range) enquanto a pessoa assiste e avança.
const streamLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 2000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => res.status(429).type('text/plain').send('Muitos acessos seguidos desta conexão. Aguarde alguns minutos.')
});

const UNAVAILABLE = {
  invalid: {
    status: 404,
    title: 'Link de vídeo inválido',
    message: 'Confira se o endereço foi copiado inteiro, do jeito que veio no relatório.'
  },
  expired: {
    status: 410,
    title: 'Este link expirou',
    message: `Por segurança, o link do vídeo vale por ${LINK_DAYS} dias. Peça à equipe técnica um relatório novo, com o link atualizado.`
  },
  missing: {
    status: 404,
    title: 'Vídeo indisponível',
    message: 'Este vídeo não está mais no sistema. Fale com a equipe técnica de sonorização.'
  }
};

function privateHeaders(res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

async function findVideo(rawToken) {
  const token = readVideoToken(rawToken);
  if (!token.ok) return { problem: token.reason };
  const [rows] = await pool.query(
    `SELECT rf.id, rf.original_name, rf.stored_name, rf.mime_type, rf.size_bytes,
            r.public_code, r.protocol, r.church_name, r.city, r.created_at
     FROM request_files rf
     INNER JOIN requests r ON r.id = rf.request_id
     WHERE rf.id = ? AND rf.file_type = 'anexo' AND rf.mime_type LIKE 'video/%' AND r.os_kind IN (?, ?)
     LIMIT 1`,
    [token.fileId, ...OS_KIND_VALUES]
  );
  if (!rows || !rows.length) return { problem: 'missing' };
  const file = rows[0];
  const filePath = path.join(anexosDir, path.basename(String(file.stored_name || '')));
  if (!file.stored_name || !fs.existsSync(filePath)) return { problem: 'missing' };
  return { token, file, filePath };
}

function downloadName(file) {
  const code = String(file.public_code || file.protocol || file.id).replace(/[^A-Za-z0-9-]+/g, '');
  const ext = path.extname(String(file.stored_name || '')).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.mp4';
  return `video-${code}${ext}`;
}

router.get('/v/:token', pageLimiter, async (req, res) => {
  privateHeaders(res);
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const found = await findVideo(req.params.token);
    if (found.problem) {
      const info = UNAVAILABLE[found.problem] || UNAVAILABLE.missing;
      return res.status(info.status).render('public/video', { title: info.title, unavailable: info, video: null });
    }
    const cover = await coverForVideo(found.file.id).catch(() => null);
    const base = `/v/${req.params.token}`;
    return res.render('public/video', {
      title: 'Vídeo do pedido',
      unavailable: null,
      video: {
        code: found.file.public_code || found.file.protocol,
        churchName: found.file.church_name,
        city: found.file.city,
        src: `${base}/arquivo`,
        downloadUrl: `${base}/arquivo?baixar=1`,
        poster: cover ? `${base}/capa` : null,
        mimeType: found.file.mime_type,
        sizeMb: (Number(found.file.size_bytes || 0) / (1024 * 1024)).toFixed(1).replace('.', ','),
        validUntil: formatDay(found.token.validUntil)
      }
    });
  } catch (err) {
    console.error(err);
    return res.status(500).render('public/video', {
      title: 'Vídeo indisponível',
      unavailable: { title: 'Não foi possível abrir o vídeo agora', message: 'Tente de novo em alguns minutos.' },
      video: null
    });
  }
});

router.get('/v/:token/arquivo', streamLimiter, async (req, res) => {
  privateHeaders(res);
  try {
    const found = await findVideo(req.params.token);
    if (found.problem) {
      const info = UNAVAILABLE[found.problem] || UNAVAILABLE.missing;
      return res.status(info.status).type('text/plain').send(`${info.title}. ${info.message}`);
    }
    const name = downloadName(found.file);
    const disposition = req.query.baixar === '1' ? 'attachment' : 'inline';
    res.setHeader('Content-Type', found.file.mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', `${disposition}; filename="${name}"`);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    // sendFile atende Range: o player consegue avançar e voltar sem baixar tudo.
    return res.sendFile(found.filePath, { dotfiles: 'deny' }, (sendErr) => {
      if (sendErr && !res.headersSent) res.status(404).type('text/plain').send('Vídeo não encontrado no servidor.');
    });
  } catch (err) {
    console.error(err);
    if (!res.headersSent) return res.status(500).type('text/plain').send('Não foi possível abrir o vídeo agora.');
    return undefined;
  }
});

router.get('/v/:token/capa', pageLimiter, async (req, res) => {
  privateHeaders(res);
  try {
    const token = readVideoToken(req.params.token);
    if (!token.ok) return res.status(404).end();
    const cover = await coverForVideo(token.fileId);
    if (!cover || !cover.image_data) return res.status(404).end();
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    return res.send(cover.image_data);
  } catch (err) {
    console.error(err);
    return res.status(500).end();
  }
});

module.exports = router;
