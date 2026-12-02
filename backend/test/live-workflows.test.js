const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomBytes } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { test } = require('node:test');
const { basename, dirname, join, resolve } = require('node:path');
const { mkdtemp, readFile, rm, unlink } = require('node:fs/promises');
const { gunzipSync } = require('node:zlib');
const { tmpdir } = require('node:os');

test('three roles share saved coursework through Express, MongoDB and the real AI worker', {
  skip: process.env.VIDYASTRA_LIVE_TEST !== '1', timeout: 900_000
}, async t => {
  const mongoose = require('mongoose');
  const app = require('../app');
  const User = require('../modules/Auth/userModel');
  const Task = require('../modules/Faculty/ProcessingCenter/ProcessingCenterModel');
  const { uploadRoot } = require('../common/utils/uploader');
  const database = 'vidyastra_test_' + randomBytes(10).toString('hex');
  const password = randomBytes(15).toString('hex');
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  process.env.BACKUP_DIR = await mkdtemp(join(tmpdir(), 'vidyastra-test-backup-'));
  await mongoose.connect('mongodb://127.0.0.1:27017/' + database, { serverSelectionTimeoutMS: 5000 });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const files = [];
  const jobs = [];
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(done => server.close(done));
    if (mongoose.connection.name === database) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    for (const file of files) await unlink(file).catch(() => {});
    await rm(process.env.BACKUP_DIR, { recursive: true, force: true });
    const jobsRoot = resolve(__dirname, '../../AI_Architecture/outputs/jobs');
    for (const jobDirectory of jobs) {
      if (dirname(jobDirectory) !== jobsRoot || !/^[0-9a-f-]{36}$/.test(basename(jobDirectory))) continue;
      await rm(jobDirectory, { recursive: true, force: true });
    }
  });
  async function request(path, token, body, method = body ? 'POST' : 'GET') {
    const multipart = body instanceof FormData;
    const result = await fetch(origin + '/api' + path, { method,
      headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(!multipart && body ? { 'Content-Type': 'application/json' } : {}) },
      body: multipart ? body : JSON.stringify(body), signal: AbortSignal.timeout(295_000) });
    const data = await result.json();
    assert.ok(result.ok, method + ' ' + path + ' returned ' + result.status + ': ' + (data.message || 'request failed'));
    return data;
  }
  await User.create({ name: 'Test Administrator', role: 'admin', username: 'admin', email: 'admin@example.test', password });
  const auth = async username => (await request('/auth/login', null, { username, password })).token;
  const admin = await auth('admin');
  const faculty = await request('/admin/users', admin, { name: 'Instructor', role: 'teacher', email: 'faculty@example.test', password });
  const teacher = await auth(faculty.username);
  const registration = await request('/auth/register', null, { name: 'Learner', username: 'learner', email: 'learner@example.test', password });
  const student = await auth('learner');
  const code = 'ALG101';
  await request('/admin/courses', admin, { code, name: 'Algorithms', instructorId: faculty._id });
  await request('/student/courses', admin, { studentId: registration.user.id, courseCode: code });
  assert.ok((await request('/faculty/courses', teacher)).some(c => c.code === code));
  assert.ok((await request('/student/courses', student)).data.some(c => c.courseCode === code));
  const thread = await request('/faculty/messages', student, { courseCode: code, subject: 'Course question', text: 'Which chapter is assigned?' });
  await request('/faculty/messages/' + thread._id + '/reply', teacher, { text: 'Chapter two.' });
  assert.equal((await request('/faculty/messages', student))[0].messages.at(-1).text, 'Chapter two.');
  await request('/faculty/messages/announcement', teacher, { title: 'Reading', content: 'Read chapter two.', courseCode: code });
  assert.ok((await request('/student/notifications', student)).data.some(n => n.message === 'Read chapter two.'));
  await request('/faculty/assignments', teacher, { course: code, title: 'Binary search', description: 'State the input requirement.', dueDate: new Date(Date.now() + 86400000).toISOString() });
  const [assignment] = (await request('/student/assignments', student)).data;
  await request('/student/assignments/submit/' + assignment._id, student, { submissionText: 'The input is sorted.' }, 'PUT');
  assert.equal((await request('/faculty/assignments', teacher)).data[0].submissionText, 'The input is sorted.');
  await request('/faculty/assignments/' + assignment._id + '/grade', teacher, { grade: 48, feedback: 'Correct.' }, 'PUT');
  assert.equal((await request('/student/assignments', student)).data[0].marks, 48);
  const health = await request('/admin/health', admin);
  assert.equal(health.dbConnection, 'Healthy');
  assert.equal(health.llmEndpoint, 'Operational');
  console.log('Verified role sign-ins, course enrollment, messaging, announcements, grading and health.');

  const generated = (await request('/student/quiz/generate', student, { topic: 'Binary search in sorted arrays', difficulty: 'Easy' })).data;
  assert.equal(generated.questions.length, 3);
  const answers = generated.questions.map(q => {
    assert.equal(q.correctAnswer, undefined);
    assert.equal(new Set(q.options).size, 4);
    return { questionId: q._id, studentAnswer: q.options[0] };
  });
  const submitted = await request('/student/quiz/submit/' + generated._id, student, { answers });
  const returning = await auth('learner');
  const reopened = (await request('/student/quiz/' + generated._id, returning)).data;
  assert.equal(reopened.status, 'Completed');
  assert.equal(reopened.obtainedMarks, submitted.score);
  assert.equal(submitted.score, reopened.questions.filter(q => q.studentAnswer === q.correctAnswer).length);
  console.log('Verified AI quiz generation, server grading and reopening the saved score.');

  const chat = await request('/student/tutor/ask', student, { question: 'Why does binary search need sorted input?' });
  assert.match(chat.answer, /sort|order|half/i);
  assert.equal((await request('/student/tutor/current', returning)).data.messages.at(-1).message, chat.answer);
  await request('/auth/logout', returning, {});
  const expired = await fetch(origin + '/api/student/profile', { headers: { Authorization: 'Bearer ' + returning } });
  assert.equal(expired.status, 401);
  assert.ok((await request('/student/profile', student)).success);
  console.log('Verified an actual tutor reply, conversation persistence and independent device sign-out.');

  const form = new FormData();
  const source = 'The course lab keeps exactly 17 green sample counters. Binary search on a sorted array compares the target with its middle element and discards half the remaining values at each step.';
  form.set('document', new Blob([source]), 'lab-notes.txt');
  form.set('course', code);
  form.set('title', 'Lab materials');
  const lecture = (await request('/faculty/processing-center/upload-document', teacher, form)).data;
  files.push(join(uploadRoot, basename(lecture.resourceUrl)));
  const lecturePath = '/student/lecture-library/' + lecture._id;
  const list = await request('/student/lecture-library', student);
  const media = await fetch(origin + '/' + list.data[0].resourceUrl);
  assert.equal(await media.text(), source);
  assert.equal((await request(lecturePath + '/watched', student, { watched: true }, 'PUT')).progress, 100);
  await request('/faculty/content-library/' + lecture._id + '/review', teacher, {});
  assert.equal((await request('/student/lecture-library', student)).data.length, 0);
  const queued = (await request('/admin/content-moderation/queue', admin)).find(item => item._id === lecture._id);
  assert.equal(await (await fetch(origin + '/' + queued.resourceUrl)).text(), source);
  await request('/admin/content-moderation/approve/' + lecture._id, admin, {});
  assert.equal((await request('/student/lecture-library', student)).data[0].watched, true);
  await request('/admin/notifications', admin);
  const backup = await request('/admin/system/backup', admin, {});
  const content = gunzipSync(await readFile(join(process.env.BACKUP_DIR, basename(backup.filename)))).toString();
  assert.match(content, /vidyastra-mongodb-ejsonl/);
  assert.match(content, /ALG101/);
  console.log('Verified authorized media, watched progress, moderation and a readable backup.');
  async function waitForMaterials(id) {
    const deadline = Date.now() + 480_000;
    let task = await Task.findById(id).lean();
    assert.ok(task, 'Upload must queue its study materials');
    jobs.push(resolve(__dirname, '../../AI_Architecture/outputs/jobs', task.jobId));
    while (task.transcriptStatus === 'Processing' && Date.now() < deadline) {
      await delay(2500);
      task = await Task.findById(id).lean();
    }
    assert.equal(task.transcriptStatus, 'Completed', task.error || task.statusMessage);
  }
  await waitForMaterials(lecture._id);
  const materials = await request('/ai/materials/' + lecture._id, student);
  for (const key of ['notes', 'flashcards', 'quiz', 'assignment']) assert.ok(materials[key]?.length, key);
  const grounded = await request('/student/tutor/ask', student, { lectureId: lecture._id, question: 'How many green sample counters does the lab keep?' });
  assert.match(grounded.answer, /17|seventeen/i);
  console.log('Verified upload processing, four study materials and a source-grounded tutor answer.');

  const lectureModel = require('../modules/Students/LectureLibrary/LectureLibraryModel');
  const sample = await lectureModel.create({ title: 'Recursion guide', courseCode: code, facultyName: faculty.name,
    resourceType: 'PDF', resourceUrl: 'uploads/recursion_notes.pdf' });
  const guide = (await request('/student/lecture-library', student)).data.find(item => item._id === sample.id);
  const file = await fetch(origin + '/' + guide.resourceUrl);
  assert.equal(file.status, 200);
  assert.equal(Buffer.from(await file.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');

  if (process.env.VIDYASTRA_VIDEO_TEST === '1') {
    const video = new FormData();
    video.set('video', new Blob([await readFile(join(__dirname, '../fixtures/sample_lecture.mp4'))], { type: 'video/mp4' }), 'synchronization.mp4');
    video.set('course', code);
    video.set('topic', 'Process synchronization');
    const recording = (await request('/faculty/processing-center/upload', teacher, video)).data;
    files.push(join(uploadRoot, basename(recording.filename)));
    await waitForMaterials(recording._id);
    const data = await request('/ai/materials/' + recording._id, student);
    assert.match(data.transcript, /worker|counter|lock/i);
    for (const key of ['notes', 'quiz', 'flashcards', 'assignment']) assert.ok(data[key]?.length, key);
    console.log('Verified a narrated video upload, actual speech transcription and all four study materials.');
  }
});
