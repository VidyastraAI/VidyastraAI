const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtemp, mkdir, readFile, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { gunzipSync } = require('node:zlib');
const { randomBytes, createHash } = require('node:crypto');
const { mongo } = require('mongoose');
const { createBackup } = require('../modules/Admin/SystemManagement/backup');
const { isBackupDue, makeBackupService } = require('../modules/Admin/SystemManagement/backupSchedule');

test('backup preserves BSON, uploads and AI artifacts with verified chunk digests', async t => {
  const tmp = await mkdtemp(join(tmpdir(), 'vidyastra-backup-unit-'));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const uploads = join(tmp, 'uploads');
  const outputs = join(tmp, 'outputs');
  const backups = join(tmp, 'archive');
  await mkdir(uploads);
  await mkdir(outputs);
  await mkdir(join(outputs, 'job-synthetic'));
  const video = randomBytes(300000);
  await writeFile(join(uploads, 'lesson.webm'), video);
  await writeFile(join(outputs, 'job-synthetic', 'notes.txt'), 'test notes');
  await writeFile(join(outputs, 'ignored.tmp'), 'nothing');
  const id = new mongo.BSON.ObjectId();
  const db = {
    databaseName: 'synthetic',
    async *listCollections() { yield { name: 'lessons', type: 'collection' }; },
    collection: () => ({
      indexes: async () => [{ key: { _id: 1 }, name: '_id_' }],
      find: () => ({ async *[Symbol.asyncIterator]() { yield { _id: id }; }, async close() {} })
    })
  };
  const sources = { 'backend/uploads': uploads, 'AI_Architecture/outputs': outputs };
  await assert.rejects(createBackup(db, join(uploads, 'bad-destination'), sources), /inside the source/);
  const { filename } = await createBackup(db, backups, sources);
  const lines = gunzipSync(await readFile(join(backups, filename))).toString().trim().split('\n').map(s => mongo.BSON.EJSON.parse(s));
  assert.equal(lines[0].version, 2);
  assert.equal(String(lines[2].document._id), String(id));
  const start = lines.findIndex(r => r.asset === 'backend/uploads/lesson.webm');
  const end = lines.findIndex(r => r.endAsset === 'backend/uploads/lesson.webm');
  assert.equal(end - start - 1, 3);
  assert.deepEqual(Buffer.concat(lines.slice(start + 1, end).map(r => Buffer.from(r.chunk, 'base64'))), video);
  assert.equal(lines[end].sha256, createHash('sha256').update(video).digest('hex'));
  assert.ok(lines.some(r => r.asset === 'AI_Architecture/outputs/job-synthetic/notes.txt'));
  assert.ok(!lines.some(r => r.asset?.endsWith('ignored.tmp')));
  assert.deepEqual(lines.at(-1), { complete: true });
});

test('backup schedule requires affirmative opt-in and prevents duplicate runs', async () => {
  const day = 86400000;
  const now = new Date('2026-03-01T00:00:00Z').getTime();
  const marker = new Date(now - 7 * day);
  const current = { autoBackup: true, backupFrequency: 'Weekly', backupScheduleSince: marker };
  assert.equal(isBackupDue(current, now - 1), false);
  assert.equal(isBackupDue(current, now), true);
  assert.equal(isBackupDue({ ...current, backupScheduleSince: undefined }, now), false);
  assert.equal(isBackupDue({ ...current, autoBackup: false }, now), false);
  assert.equal(isBackupDue({ ...current, backupFrequency: 'Monthly' }, now), false);
  const db = {};
  let runs = 0;
  const service = makeBackupService({
    settings: { findOne: () => ({ lean: async () => current }),
      updateOne: async (_, update) => Object.assign(current, update.$set) },
    db: () => db, clock: () => now,
    save: async received => { assert.equal(received, db); runs++; return { lastBackup: new Date(now) }; }
  });
  await Promise.all([service.tick(), service.tick()]);
  await service.tick();
  assert.equal(runs, 1);
  assert.equal(isBackupDue(current, now), false);
});