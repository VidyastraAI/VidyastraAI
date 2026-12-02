const assert = require('node:assert/strict');
const { once } = require('node:events');
const { test } = require('node:test');
const { readFile, unlink } = require('node:fs/promises');
const { join } = require('node:path');
const app = require('../app');
const User = require('../modules/Auth/userModel');
const Course = require('../modules/Admin/CourseManagement/CourseManagementModel');
const Lecture = require('../modules/Students/LectureLibrary/LectureLibraryModel');
const ProcessingCenter = require('../modules/Faculty/ProcessingCenter/ProcessingCenterModel');
const Quiz = require('../modules/Students/AIQuiz/AIQuizModel');
const { queueVideo } = require('../modules/Faculty/ProcessingCenter/ProcessingCenterController');
const aiClient = require('../common/utils/aiClient');
const { uploadRoot } = require('../common/utils/uploader');
const Enrollment = require('../modules/Students/Courses/CoursesModel');
const Profile = require('../modules/Students/Profile/ProfileModel');
const Settings = require('../modules/Admin/Settings/SettingsModel');

const id = '000000000000000000000001';
process.env.JWT_SECRET = 'local-workflow-test-secret';

async function serve(t) {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;

  return async (path, method, body, token) => {
    const multipart = body instanceof FormData;
    const response = await fetch(base + path, {
      method,
      headers: {
        ...(multipart ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: multipart || body === undefined ? body : JSON.stringify(body)
    });
    return { status: response.status, data: await response.json() };
  };
}

test('public registration creates a student and issues a usable session', async t => {
  t.mock.method(Settings, 'findOne', () => ({ lean: async () => null }));
  t.mock.method(require('../modules/Admin/Notifications/NotificationsModel'), 'create', async () => ({}));
  t.mock.method(User, 'findOne', async () => null);
  t.mock.method(User, 'create', async fields => {
    assert.equal(fields.role, 'student');
    return { ...fields, _id: id };
  });
  const request = await serve(t);
  const registered = await request('/api/auth/register', 'POST', {
    name: 'Example Student', email: 'student@example.test', username: 'student', password: 'example-password'
  });
  assert.equal(registered.status, 201);
  assert.equal(registered.data.user.role, 'student');
  assert.ok(registered.data.token);
});

test('password reset consumes the token and increments the session version', async t => {
  let resetPending = true;
  t.mock.method(User, 'updateOne', async (filter, update) => {
    assert.notEqual(filter.resetPasswordToken, 'a'.repeat(64));
    assert.ok(filter.resetPasswordExpire.$gt instanceof Date);
    assert.equal(update.$inc.sessionVersion, 1);
    assert.ok(await User.prototype.comparePassword.call(
      { password: update.$set.password }, 'new-example-password'
    ));
    const matchedCount = Number(resetPending);
    resetPending = false;
    return { matchedCount };
  });
  const request = await serve(t);
  const input = { token: 'a'.repeat(64), password: 'new-example-password' };
  assert.equal((await request('/api/auth/reset-password', 'PUT', input)).status, 200);
  assert.equal((await request('/api/auth/reset-password', 'PUT', input)).status, 400);
});

test('completed video publishes without admin review even when documents require it', { timeout: 3000 }, async t => {
  t.mock.method(Settings, 'findOne', () => ({ select: () => ({ lean: async () => ({ requireMaterialReview: true }) }) }));
  const writes = [];
  const done = Promise.withResolvers();
  t.mock.method(ProcessingCenter, 'create', async task => ({ ...task, id }));
  t.mock.method(ProcessingCenter, 'exists', async () => true);
  t.mock.method(User, 'findById', () => ({ select: async () => ({ name: 'Faculty' }) }));
  t.mock.method(aiClient, 'getJobStatus', async () => ({
    status: 'completed', collection_name: 'lecture_example', progress: 100
  }));
  t.mock.method(Lecture, 'updateOne', async (filter, update) => {
    assert.equal(filter._id, id);
    assert.equal(update.$set.collectionName, 'lecture_example');
    assert.equal(update.$setOnInsert.published, true);
    assert.equal(update.$setOnInsert.moderationStatus, undefined);
    assert.equal(update.$set.published, undefined); // Do not republish a manually unpublished recording on retry.
    writes.push('published');
  });
  t.mock.method(ProcessingCenter, 'updateOne', async (filter, update) => {
    if (update.transcriptStatus === 'Completed') {
      writes.push('completed');
      done.resolve();
    }
  });

  await queueVideo({ facultyId: id, course: 'TEST101', topic: 'Test lecture', filename: 'video-test.mp4' });
  await done.promise;
  assert.deepEqual(writes, ['published', 'completed']);
});

test('faculty can publish a legacy pending recording, but cannot submit videos for review or bypass document review', async t => {
  const teacher = { id, _id: id, name: 'Faculty', role: 'teacher', status: 'Active' };
  t.mock.method(User, 'findById', () => ({ select: async () => teacher }));
  t.mock.method(Course, 'find', () => ({ collation: async () => [{ code: 'TEST101' }] }));
  t.mock.method(User, 'countDocuments', () => ({ collation: async () => 1 }));
  const lecture = new Lecture({
    _id: id, title: 'Example lecture', courseCode: 'TEST101', facultyName: 'Faculty',
    facultyId: id, resourceType: 'VIDEO', resourceUrl: 'uploads/example.mp4',
    published: false, moderationStatus: 'Pending'
  });
  t.mock.method(Lecture, 'findOne', async filter => {
    assert.deepEqual(filter.courseCode, { $in: ['TEST101'] });
    return lecture;
  });
  t.mock.method(lecture, 'save', async () => lecture);
  const token = require('jsonwebtoken').sign({ id }, process.env.JWT_SECRET);
  const request = await serve(t);
  const review = '/api/faculty/content-library/' + id + '/review';
  const publish = '/api/student/lecture-library/' + id + '/publication';
  assert.equal((await request(review, 'POST', {}, token)).status, 409);
  const released = await request(publish, 'PATCH', { published: true }, token);
  assert.equal(released.status, 200);
  assert.equal(released.data.data.published, true);
  assert.equal(released.data.data.moderationStatus, undefined);
  assert.equal((await request(publish, 'PATCH', { published: false }, token)).data.data.published, false);
  lecture.moderationStatus = 'Rejected';
  assert.equal((await request(publish, 'PATCH', { published: true }, token)).status, 409);
  lecture.resourceType = 'NOTES';
  lecture.moderationStatus = 'Pending';
  assert.equal((await request(publish, 'PATCH', { published: true }, token)).status, 409);
});

test('faculty uploads a document that validates and is saved under the lecture media directory', async t => {
  const notes = 'Sample course notes.\n'.repeat(52_000); // Larger than the JSON body limit.
  t.mock.method(ProcessingCenter, 'create', async values => ({ ...values, id: String(values._id) }));
  t.mock.method(ProcessingCenter, 'exists', async () => false);
  const teacher = { id, _id: id, name: 'Faculty', role: 'teacher', status: 'Active' };
  t.mock.method(User, 'findOne', async () => ({ ...teacher, comparePassword: async () => true }));
  t.mock.method(User, 'findById', () => ({ select: async () => teacher }));
  t.mock.method(User, 'countDocuments', () => ({ collation: async () => 1 }));
  t.mock.method(Course, 'find', () => ({ collation: async () => [{ code: 'TEST101' }] }));
  t.mock.method(Settings, 'findOne', () => ({ select: () => ({ lean: async () => ({ requireMaterialReview: true }) }) }));
  t.mock.method(Lecture, 'create', async values => {
    assert.equal(values.published, false);
    assert.equal(values.moderationStatus, 'Pending');
    const lecture = new Lecture(values);
    await lecture.validate();
    const filename = lecture.resourceUrl.split('/').at(-1);
    const file = join(uploadRoot, filename);
    t.after(() => unlink(file));
    assert.equal(await readFile(file, 'utf8'), notes);
    return lecture;
  });
  const request = await serve(t);
  const loggedIn = await request('/api/auth/login', 'POST', { username: 'faculty', password: 'example-password' });
  const form = new FormData();
  form.set('course', 'TEST101');
  form.set('title', 'Example notes');
  form.set('document', new Blob([notes], { type: 'text/plain' }), 'notes.txt');
  const uploaded = await request('/api/faculty/processing-center/upload-document', 'POST', form, loggedIn.data.token);
  assert.equal(uploaded.status, 201);
  assert.equal(uploaded.data.data.resourceType, 'NOTES');
  assert.equal(uploaded.data.data.facultyName, 'Faculty');
});

test('a worker failure persists a retryable failure state', { timeout: 3000 }, async t => {
  const done = Promise.withResolvers();
  t.mock.method(ProcessingCenter, 'create', async task => ({ ...task, id }));
  t.mock.method(ProcessingCenter, 'exists', async () => true);
  t.mock.method(aiClient, 'getJobStatus', async () => ({ status: 'failed', error: 'Missing audio track.' }));
  t.mock.method(ProcessingCenter, 'updateOne', async (filter, update) => done.resolve(update));

  await queueVideo({ facultyId: id, course: 'TEST101', topic: 'Test lecture', filename: 'video-test.mp4' });
  const update = await done.promise;
  assert.equal(update.transcriptStatus, 'Failed');
  assert.equal(update.error, 'Missing audio track.');
});

test('a partial worker result keeps the document and reports the missing quiz', { timeout: 3000 }, async t => {
  const done = Promise.withResolvers();
  const message = 'Notes ready. Unavailable materials include quiz, flashcards.';
  t.mock.method(ProcessingCenter, 'create', async task => ({ ...task, id }));
  t.mock.method(ProcessingCenter, 'exists', async () => true);
  t.mock.method(aiClient, 'getJobStatus', async () => ({
    status: 'completed', collection_name: 'lecture_partial', quiz_ready: false, assignment_ready: true, message
  }));
  const save = t.mock.method(Lecture, 'updateOne', async () => ({}));
  t.mock.method(ProcessingCenter, 'updateOne', async (filter, update) => done.resolve(update));
  await queueVideo({ facultyId: id, course: 'TEST101', topic: 'Partial upload', filename: 'document-abcd.txt' });
  const update = await done.promise;
  assert.equal(save.mock.calls[0].arguments[1].$set.collectionName, 'lecture_partial');
  assert.equal(update.transcriptStatus, 'Completed');
  assert.equal(update.summaryStatus, 'Completed');
  assert.equal(update.quizStatus, 'Failed');
  assert.equal(update.statusMessage, message);
});

test('quiz submission returns the persisted result and correct answer', async t => {
  const user = { id, _id: id, name: 'Student', role: 'student', status: 'Active' };
  t.mock.method(User, 'findOne', async () => ({ ...user, comparePassword: async () => true }));
  t.mock.method(User, 'findById', () => ({ select: async () => user }));
  const quiz = new Quiz({
    studentId: id, subject: 'TEST101', title: 'Sample quiz',
    questions: [{ question: 'What is 1 + 1?', options: ['1', '2'], correctAnswer: '2', explanation: 'Addition.' }]
  });
  t.mock.method(Quiz, 'findOne', async () => quiz);
  t.mock.method(Quiz, 'findOneAndUpdate', async (filter, update) => {
    assert.equal(filter.status, 'Pending');
    return new Quiz({ ...quiz.toObject(), ...update });
  });

  const request = await serve(t);
  const loggedIn = await request('/api/auth/login', 'POST', { username: 'student', password: 'example-password' });
  const result = await request(`/api/student/quiz/submit/${quiz.id}`, 'POST', {
    answers: [{ questionId: quiz.questions[0].id, studentAnswer: '2' }]
  }, loggedIn.data.token);
  assert.equal(result.status, 200);
  assert.equal(result.data.score, 1);
  assert.equal(result.data.correctCount, 1);
  assert.equal(result.data.questions[0].correct, 1);
});

test('faculty course matching refuses ambiguous display names', async t => {
  const find = t.mock.method(Course, 'find', filter => {
    assert.deepEqual(filter, { instructorId: id });
    return { collation: async () => [] };
  });
  t.mock.method(User, 'countDocuments', () => ({ collation: async () => 2 }));
  const findFacultyCourses = require('../common/utils/facultyCourses');
  assert.deepEqual(await findFacultyCourses({ id, name: 'Faculty', role: 'teacher' }), []);
  assert.equal(find.mock.callCount(), 1);
});

test('faculty analytics uses recorded attendance and the authenticated faculty ID', async t => {
  const faculty = { id, _id: id, name: 'Faculty', role: 'teacher', status: 'Active' };
  t.mock.method(User, 'findOne', async () => ({ ...faculty, comparePassword: async () => true }));
  t.mock.method(User, 'findById', () => ({ select: async () => faculty }));
  t.mock.method(User, 'countDocuments', () => ({ collation: async () => 1 }));
  t.mock.method(Course, 'find', () => ({ collation: async () => [{ code: 'TEST101' }] }));
  t.mock.method(require('../modules/Students/Progress/ProgressModel'), 'find', () => ({ select: () => ({ sort: () => ({ lean: async () => [] }) }) }));
  t.mock.method(Enrollment, 'find', () => ({ select: () => ({ sort: () => ({ lean: async () => [
    { courseCode: 'TEST101', studentId: 'example-student' }
  ] }) }) }));
  t.mock.method(require('../modules/Students/Assignments/AssignmentsModel'), 'aggregate', async () => []);
  t.mock.method(Lecture, 'aggregate', async () => []);
  t.mock.method(Profile, 'find', () => ({ select: () => ({ lean: async () => [{ attendance: 0 }] }) }));
  t.mock.method(ProcessingCenter, 'countDocuments', async filter => {
    assert.equal(filter.facultyId, id);
    return 2;
  });

  const request = await serve(t);
  const signedIn = await request('/api/auth/login', 'POST', { username: 'faculty', password: 'example-password' });
  const analytics = await request('/api/faculty/analytics', 'GET', undefined, signedIn.data.token);
  assert.equal(analytics.status, 200);
  assert.equal(analytics.data.data.averageAttendance, 0);
  assert.equal(analytics.data.data.completedLectures, 2);
});
