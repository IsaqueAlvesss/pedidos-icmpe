const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const express = require('express');
const { createUploader, matchesSignature } = require('../src/middleware/upload');
const { generatePublicCode, normalizeOsIdentifier } = require('../src/utils/ids');

async function main() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'icm-upload-'));
  const app = express();
  const uploader = createUploader(root, { maxFiles: 11, allowVideo: true });
  app.post('/', uploader.fields([{ name: 'fotos', maxCount: 10 }, { name: 'video', maxCount: 1 }]), (req, res) => res.json({ count: req.files.fotos.length }));
  app.use((error, req, res, next) => res.status(400).json({ error: error.message }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0]);
  const send = async (count, bytes = png) => {
    const form = new FormData();
    for (let i = 0; i < count; i++) form.append('fotos', new Blob([bytes], { type: 'image/png' }), `photo${i}.png`);
    return fetch(url, { method: 'POST', body: form });
  };
  try {
    for (const count of [3, 10]) {
      const response = await send(count);
      assert.equal(response.status, 200);
      assert.equal((await response.json()).count, count);
      for (const name of await fs.readdir(root)) await fs.unlink(path.join(root, name));
    }
    assert.equal((await send(11)).status, 400);
    assert.equal((await send(3, Buffer.from('<script>invalid</script>'))).status, 400);
    assert.deepEqual(await fs.readdir(root), [], 'Uploads rejeitados precisam ser removidos');
    assert(matchesSignature(Buffer.from('%PDF-1.7'), 'application/pdf'));
    assert(!matchesSignature(Buffer.from('%PDF-1.7'), 'image/jpeg'));
    assert(matchesSignature(Buffer.from([255, 216, 255]), 'image/jpeg'));
    assert(matchesSignature(Buffer.from([26, 69, 223, 163]), 'video/webm'));
    assert(matchesSignature(Buffer.from('0000ftypisom'), 'video/mp4'));
    const codes = new Set();
    for (let i = 0; i < 1000; i++) {
      const code = generatePublicCode();
      assert.match(code, /^OS-[A-F0-9]{16}$/);
      assert(code.length <= 20);
      assert.equal(normalizeOsIdentifier(code.toLowerCase()), code);
      assert.equal(normalizeOsIdentifier(code.slice(3)), code);
      codes.add(code);
    }
    assert.equal(codes.size, 1000);
    assert.equal(normalizeOsIdentifier('1234'), 'OS-1234');
    console.log('OK: uploads multipart reais de 3/10 fotos, bloqueio de 11 e de conteúdo falso, limpeza de rejeitados e códigos novos/antigos.');
  } finally {
    await new Promise(resolve => server.close(resolve));
    for (const name of await fs.readdir(root)) await fs.unlink(path.join(root, name));
    await fs.rmdir(root);
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
