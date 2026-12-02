const { randomUUID } = require('node:crypto');
const { createWriteStream } = require('node:fs');
const { mkdir, rename, rm } = require('node:fs/promises');
const { resolve, join, relative, sep, isAbsolute } = require('node:path');
const { pipeline } = require('node:stream/promises');
const { createGzip } = require('node:zlib');
const { mongo } = require('mongoose');

const { SOURCES, assetRecords } = require('./backupAssets');

async function* records(db, createdAt, sources) {
  const encode = value => mongo.BSON.EJSON.stringify(value, { relaxed: false }) + '\n';
  yield encode({ format: 'vidyastra-mongodb-ejsonl', version: 2, database: db.databaseName, createdAt, includesAssets: Object.keys(sources) });
  for await (const info of db.listCollections()) {
    if (info.name.startsWith('system.')) continue;
    const collection = db.collection(info.name);
    const indexes = info.type === 'view' ? [] : await collection.indexes();
    yield encode({ collection: info.name, type: info.type, options: info.options, indexes });
    if (info.type === 'view') continue;
    const cursor = collection.find({}, { promoteValues: false });
    try {
      for await (const document of cursor) yield encode({ document });
    } finally {
      await cursor.close();
    }
  }
  for await (const asset of assetRecords(sources)) yield encode(asset);
  yield encode({ complete: true });
}
async function createBackup(db, directory = process.env.BACKUP_DIR || resolve(__dirname, '../../../backups'), sources = SOURCES) {
  if (Object.values(sources).some(root => {
    const path = relative(root, directory);
    return !path || (path !== '..' && !path.startsWith('..' + sep) && !isAbsolute(path));
  })) throw new Error('Backups cannot be stored inside the source directories.');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const createdAt = new Date();
  const name = 'vidyastra-' + createdAt.toISOString().replace(/:/g, '-') + '-' + randomUUID() + '.ejsonl.gz';
  const target = join(directory, name);
  const pending = target + '.partial';
  try {
    await pipeline(records(db, createdAt, sources), createGzip(), createWriteStream(pending, { flags: 'wx', mode: 0o600 }));
    await rename(pending, target);
  } catch (error) {
    await rm(pending, { force: true });
    throw error;
  }
  return { filename: name, lastBackup: createdAt };
}
module.exports = { createBackup };
