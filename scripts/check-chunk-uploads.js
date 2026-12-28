// Envio em partes do formulário público: usa uma pasta temporária própria, sem banco.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

async function main() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'icmpe-envio-'));
  process.env.UPLOAD_TEMP_DIR = path.join(root, 'temp');
  const dest = path.join(root, 'anexos');
  const chunks = require('../src/utils/chunkUploads');
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2500, 7)]);
  const rejects = async (promise, code) => {
    await assert.rejects(promise, (err) => { assert.equal(err.code, code); return true; });
  };

  try {
    // validações do início
    await rejects(chunks.startUpload({ field: 'outro', name: 'a.jpg', type: 'image/jpeg', size: 10 }), 'bad_field');
    await rejects(chunks.startUpload({ field: 'fotos', name: 'a.gif', type: 'image/gif', size: 10 }), 'bad_type');
    await rejects(chunks.startUpload({ field: 'fotos', name: 'a.jpg', type: 'image/jpeg', size: 0 }), 'bad_size');
    await rejects(chunks.startUpload({ field: 'fotos', name: 'a.jpg', type: 'image/jpeg', size: 11 * 1024 * 1024 }), 'too_large');
    await rejects(chunks.startUpload({ field: 'video', name: 'v.mp4', type: 'video/mp4', size: 101 * 1024 * 1024 }), 'too_large');

    // envio em três partes, com uma parte repetida (resposta perdida)
    const { id } = await chunks.startUpload({ field: 'fotos', name: '../../foto<1>.jpg', type: 'image/jpeg', size: jpeg.length });
    assert.match(id, /^[a-f0-9]{32}$/);
    assert.deepEqual(await chunks.appendChunk(id, 0, jpeg.subarray(0, 1000)), { received: 1000, size: jpeg.length });
    const repeated = await chunks.appendChunk(id, 0, jpeg.subarray(0, 1000));
    assert.equal(repeated.conflict, true);
    assert.equal(repeated.received, 1000);
    await chunks.appendChunk(id, 1000, jpeg.subarray(1000, 2000));
    await rejects(chunks.appendChunk(id, 2000, Buffer.alloc(jpeg.length)), 'overflow');
    await rejects(chunks.appendChunk('f'.repeat(32), 0, jpeg), 'not_found');
    await rejects(chunks.appendChunk('../../etc', 0, jpeg), 'not_found');

    // incompleto não pode ser usado
    await rejects(chunks.claimUploads([id], dest), 'uploads_missing');
    await chunks.appendChunk(id, 2000, jpeg.subarray(2000));

    // conteúdo que não bate com o tipo é recusado
    const fake = await chunks.startUpload({ field: 'video', name: 'v.mp4', type: 'video/mp4', size: 64 });
    await chunks.appendChunk(fake.id, 0, Buffer.alloc(64, 1));
    await rejects(chunks.claimUploads([id, fake.id], dest), 'bad_file');

    // completo: vai para a pasta definitiva no formato do multer, e não pode ser usado duas vezes
    const [file] = await chunks.claimUploads([id], dest);
    assert.equal(file.fieldname, 'fotos');
    assert.equal(file.mimetype, 'image/jpeg');
    assert.equal(file.size, jpeg.length);
    assert.equal(file.originalname.includes('/'), false);
    assert.match(file.filename, /^[a-f0-9]{32}\.jpg$/);
    assert.deepEqual(await fs.readFile(path.join(dest, file.filename)), jpeg);
    await rejects(chunks.claimUploads([id], dest), 'uploads_missing');
    await rejects(chunks.claimUploads(Array.from({ length: 13 }, (_, i) => String(i).padStart(32, 'a')), dest), 'too_many');

    // envios parados há mais de 24 h são apagados
    const old = new Date(Date.now() - 25 * 60 * 60 * 1000);
    for (const name of await fs.readdir(process.env.UPLOAD_TEMP_DIR)) await fs.utimes(path.join(process.env.UPLOAD_TEMP_DIR, name), old, old);
    assert(await chunks.cleanupExpired() >= 2);
    assert.deepEqual(await fs.readdir(process.env.UPLOAD_TEMP_DIR), []);
    console.log('OK: envio em partes valida tipo/tamanho, retoma parte repetida, recusa incompleto e conteúdo falso, move uma vez só e limpa envios parados. Sem banco.');
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
