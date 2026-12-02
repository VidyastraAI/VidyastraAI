const assert = require('node:assert/strict');
const { once } = require('node:events');
const { test } = require('node:test');
const app = require('../app');
const User = require('../modules/Auth/userModel');
const Lecture = require('../modules/Students/LectureLibrary/LectureLibraryModel');
const Enrollment = require('../modules/Students/Courses/CoursesModel');
const { serializeLecture } = require('../common/utils/lectureAccess');

test('lecture media uses the latest account and course permissions', async t => {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'synthetic-lecture-media-test-secret';
  t.after(() => {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  });

  const id = '0123456789abcdef01234567';
  const course = 'SYNTHETIC';
  const resourceUrl = 'uploads/recursion_notes.pdf';
  const account = { id, role: 'student', status: 'Active' };
  let enrollments = [{ courseCode: course }];
  let latestQuery;

  t.mock.method(User, 'findById', accountId => {
    assert.equal(accountId, id);
    return { select: async () => account };
  });
  t.mock.method(Enrollment, 'find', scope => {
    assert.deepEqual(scope, { studentId: id });
    return { select: () => ({ lean: async () => enrollments }) };
  });
  t.mock.method(Lecture, 'exists', async query => {
    latestQuery = query;
    return query.courseCode?.$in.includes(course) ?? false;
  });

  const lecture = { id, toObject: () => ({ resourceUrl }) };
  const linked = serializeLecture(lecture, account).resourceUrl;
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(done => { server.closeAllConnections(); server.close(done); }));
  await once(server, 'listening');
  const media = () => fetch('http://127.0.0.1:' + server.address().port + '/' + linked,
    { headers: { Range: 'bytes=0-7' } });

  const permitted = await media();
  assert.equal(permitted.status, 206);
  assert.equal(permitted.headers.get('cache-control'), 'private, no-store');
  assert.ok((await permitted.arrayBuffer()).byteLength > 0);
  assert.deepEqual(latestQuery.published, { $ne: false });
  assert.deepEqual(latestQuery.resourceUrl.$in, [resourceUrl, '/' + resourceUrl]);

  enrollments = [];
  const removed = await media();
  assert.equal(removed.status, 404);
  await removed.arrayBuffer();
  assert.deepEqual(latestQuery.courseCode, { $in: [] });

  account.status = 'Inactive';
  const disabled = await media();
  assert.equal(disabled.status, 403);
  await disabled.arrayBuffer();
});
