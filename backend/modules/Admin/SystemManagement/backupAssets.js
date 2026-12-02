const { createHash } = require('node:crypto');
const { lstat, readdir, open } = require('node:fs/promises');
const { join, resolve } = require('node:path');
const PROJECT = resolve(__dirname, '../../../..');
const SOURCES = {
  'backend/uploads': resolve(PROJECT, 'backend/uploads'),
  'AI_Architecture/outputs': resolve(PROJECT, 'AI_Architecture/outputs')
};
async function* walk(root, parts = []) {
  const directory = join(root, ...parts);
  let entries;
  try {
    const item = await lstat(directory);
    if (!item.isDirectory() || item.isSymbolicLink()) throw new Error('Backup source is not a regular directory');
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT' && !parts.length) return;
    throw error;
  }
  for (const entry of entries) {
    const next = [...parts, entry.name];
    if (entry.isDirectory() && !entry.isSymbolicLink()) yield* walk(root, next);
    if (entry.isFile() && !/(?:\.tmp|\.partial)$/.test(entry.name)) yield next;
  }
}
async function* assetRecords(sources) {
  for (const [prefix, root] of Object.entries(sources)) {
    for await (const parts of walk(root)) {
      const asset = [prefix, ...parts].join('/');
      const handle = await open(join(root, ...parts), 'r');
      try {
        const stat = await handle.stat();
        yield { asset, size: stat.size };
        const hash = createHash('sha256');
        const size = 128 * 1024;
        const buffer = Buffer.allocUnsafe(size);
        let total = 0;
        for (;;) {
          const { bytesRead } = await handle.read(buffer, 0, size, null);
          if (!bytesRead) break;
          const bytes = buffer.subarray(0, bytesRead);
          total += bytesRead;
          hash.update(bytes);
          yield { chunk: bytes.toString('base64') };
        }
        if (total !== stat.size || (await handle.stat()).mtimeMs !== stat.mtimeMs) throw new Error('An asset changed during backup; retry after processing finishes');
        yield { endAsset: asset, sha256: hash.digest('hex') };
      } finally {
        await handle.close();
      }
    }
  }
}
module.exports = { SOURCES, assetRecords };