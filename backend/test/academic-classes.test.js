const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const { join, resolve } = require('node:path');
const { unlink } = require('node:fs/promises');

test('class placement, shared teaching, section delivery and promotion', {
  skip: process.env.VIDYASTRA_CLASS_TEST !== '1', timeout: 120000
}, async t => {
  const mongoose = require('mongoose');
  const express = require('express');
  const app = require('../app');
  const User = require('../modules/Auth/userModel');
  const Course = require('../modules/Admin/CourseManagement/CourseManagementModel');
  const Task = require('../modules/Faculty/ProcessingCenter/ProcessingCenterModel');
  const ai = require('../common/utils/aiClient');
  const { uploadRoot } = require('../common/utils/uploader');
  const database = 'vidyastra_classes_test_' + randomUUID().replaceAll('-', '');
  process.env.JWT_SECRET = randomUUID();
  await mongoose.connect('mongodb://127.0.0.1:27017/' + database, { serverSelectionTimeoutMS: 5000 });
  const dist = resolve(__dirname, '../../frontend/dist');
  const server = express().use(app).use(express.static(dist)).get('/{*path}', (req, res) => res.sendFile(join(dist, 'index.html'))).listen(0, '127.0.0.1');
  let browser;
  const files = [];
  t.after(async () => {
    if (browser) await browser.close();
    server.closeAllConnections();
    await new Promise(done => server.close(done));
    if (mongoose.connection.name === database) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    for (const file of files) await unlink(join(uploadRoot, file));
  });
  await once(server, 'listening');
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const pass = randomUUID();
  async function request(path, token, body, method = body ? 'POST' : 'GET', status) {
    const multipart = body instanceof FormData;
    const result = await fetch(origin + '/api' + path, { method, headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body && !multipart ? { 'Content-Type': 'application/json' } : {})
    }, body: multipart ? body : JSON.stringify(body) });
    const data = await result.json();
    assert.ok(status ? result.status === status : result.ok, method + ' ' + path + ' ' + result.status + ' ' + (data.message || ''));
    return data;
  }
  await User.create({ name: 'Admin', username: 'admin', role: 'admin', email: 'admin@example.test', password: pass });
  const login = username => request('/auth/login', null, { username, password: pass });
  const credentials = await login('admin');
  const admin = credentials.token;
  for (const code of ['ALG','NET','LAB']) await request('/admin/courses', admin, { name: code + ' subject', code });
  const curriculum = { program: 'CSE', semester: 1, term: 'FALL', sections: ['A','B','C'], subjects: ['ALG'] };
  await request('/admin/classes', admin, curriculum);
  await request('/admin/classes', admin, { ...curriculum, semester: 2, term: 'SPRING', sections: ['A'], subjects: ['NET'] });
  const group = s => 'CSE:S1:' + s + ':FALL';
  const alg = s => 'ALG@' + group(s);
  const dest = 'CSE:S2:A:SPRING';
  const newUser = (name, role, placement = {}) => request('/admin/users', admin, { name, role, password: pass, email: name + '@example.test', ...placement });
  const teacher = await newUser('Instructor', 'teacher', { teachingCourses: [alg('A'), alg('B'), 'NET@' + dest] });
  const faculty = (await login(teacher.username)).token;
  const outsider = await newUser('Colleague', 'teacher', { teachingCourses: [alg('C')] });
  await request('/admin/users/' + outsider._id, admin, { teachingCourses: [alg('B')] }, 'PUT', 409);
  const students = {};
  for (const section of ['A','B','C']) {
    const account = await newUser('Student' + section, 'student', { academicClass: group(section) });
    students[section] = { id: account._id, token: (await login(account.username)).token };
  }
  const a = students.A, b = students.B, c = students.C;
  const courses = async student => (await request('/student/courses', student.token)).data;
  await request('/admin/classes', admin, { ...curriculum, sections: ['A'], subjects: ['LAB'] });
  await request('/admin/classes', admin, curriculum);
  assert.deepEqual((await courses(a)).map(row => row.courseCode).sort(), [alg('A'), 'LAB@' + group('A')]);
  assert.equal((await courses(b)).length, 2);
  const catalog = await request('/admin/courses', a.token);
  assert.ok(catalog.length === 2 && catalog.every(row => row.section === 'A'));
  assert.equal((await courses(a))[0].instructor, teacher.name);
  assert.equal((await request('/faculty/courses', faculty)).length, 3);
  await request('/faculty/messages', a.token, { courseCode: alg('A'), subject: 'Lab', text: 'When is the lab?' });
  await request('/student/courses', admin, { courseCode: 'NET', studentId: a.id });
  await request('/faculty/students/' + a.id, faculty, { courseCode: alg('A'), attendance: 87 }, 'PUT');
  const assign = (extra, status) => request('/faculty/assignments', faculty, { course: alg('A'), additionalCourses: extra, title: 'Proof', dueDate: new Date().toISOString() }, 'POST', status);
  await assign([alg('C')], 403);
  await assign(['NET@' + dest], 400);
  await assign([alg('B')], 201);
  const tasks = async student => (await request('/student/assignments', student.token)).data;
  const assignment = (await tasks(a))[0];
  assert.equal((await tasks(b)).length, 1);
  assert.equal((await tasks(c)).length, 0);
  await request('/student/assignments/submit/' + assignment._id, a.token, { submissionText: 'My proof.' }, 'PUT');
  await request('/faculty/assignments/' + assignment._id + '/grade', faculty, { grade: 45 }, 'PUT');
  t.mock.method(ai, 'getJobStatus', async () => ({ status: 'completed', collection_name: 'test-notes' }));
  const lectures = async student => (await request('/student/lecture-library', student.token)).data;
  async function upload(kind, extra) {
    const form = new FormData();
    const doc = kind === 'document';
    form.set(kind, new Blob(['Test lecture']), doc ? 'handout.txt' : 'lecture.webm');
    form.set('course', alg('A'));
    form.set(doc ? 'title' : 'topic', kind);
    form.set('additionalCourses', JSON.stringify(extra));
    const { data } = await request('/faculty/processing-center/' + (doc ? 'upload-document' : 'upload'), faculty, form);
    files.push(doc ? data.resourceUrl.split('/').at(-1) : data.filename);
    for (let n = 0; n < 120; n++) {
      if ((await Task.findById(data._id)).transcriptStatus === 'Completed') return;
      await delay(25);
    }
    assert.fail('Publication did not complete');
  }
  await upload('document', [alg('B')]);
  await upload('video', [alg('B')]);
  await upload('document', []);
  assert.equal((await lectures(a)).length, 3);
  assert.equal((await lectures(b)).length, 2);
  assert.equal((await lectures(c)).length, 0);
  assert.ok((await lectures(b)).every(l => l.hasAI && l.courseCode === alg('B')));

  if (process.env.VIDYASTRA_CLASS_BROWSER === '1') {
    const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const page = await browser.newPage();
    await page.addInitScript(({ user, token }) => {
      for (const [key, value] of Object.entries({ token, currentUser: user.username, currentUserRole: user.role, currentUserId: user.id, currentUserName: user.name })) localStorage.setItem(key, value);
    }, credentials);
    await page.goto(origin + '/admin');
    await page.getByRole('button', { name: 'Course Management' }).click();
    await page.getByText('Set up a semester curriculum', { exact: true }).click();
    await page.getByLabel('Program', { exact: true }).fill('ECE');
    await page.getByLabel('Academic term', { exact: true }).fill('FALL');
    await page.getByLabel('Sections', { exact: true }).fill('A,B');
    await page.getByLabel('Semester', { exact: true }).fill('1');
    await page.getByRole('checkbox', { name: /NET subject/ }).check();
    await page.getByRole('button', { name: 'Save curriculum' }).click();
    await page.getByText('Curriculum saved and class rosters updated.').waitFor();
    await page.getByRole('button', { name: 'User Management' }).click();
    await page.getByRole('button', { name: 'Register User' }).click();
    await page.getByPlaceholder('Enter user first & last name').fill('Browser Learner');
    await page.getByPlaceholder('name@vidyastra.ai').fill('browser@example.test');
    await page.getByPlaceholder('Create user login password').fill(pass);
    await page.getByLabel('Academic class').selectOption(group('B'));
    await page.getByText(/Required courses ·/).waitFor();
    await page.getByRole('button', { name: 'Provision Account' }).click();
    await page.getByRole('row').filter({ hasText: 'Browser Learner' }).waitFor();
    const browserUser = await User.findOne({ username: 'browserlearner' });
    assert.equal(browserUser.academicClass, group('B'));
    await page.getByRole('row').filter({ hasText: 'Colleague' }).getByRole('button', { name: 'Edit', exact: true }).click();
    assert.equal(await page.getByRole('checkbox', { name: /ALG.*Instructor/ }).first().isDisabled(), true);
    await page.getByRole('checkbox', { name: /LAB/ }).first().check();
    await page.getByRole('button', { name: /Save Changes/i }).click();
    await page.getByRole('row').filter({ hasText: 'Colleague' }).getByText('2 teaching assignments').waitFor();
    const facultyPage = await browser.newPage();
    await facultyPage.addInitScript(({ token, user }) => {
      for (const [key, value] of Object.entries({ token, currentUser: user.username, currentUserRole: user.role, currentUserId: user.id, currentUserName: user.name })) localStorage.setItem(key, value);
    }, await login(teacher.username));
    await facultyPage.goto(origin + '/fdashboard/assignments');
    await facultyPage.getByLabel('Filter submissions by course and section').selectOption(alg('B'));
    await facultyPage.getByRole('row').filter({ hasText: /StudentB/ }).waitFor();
    assert.equal(await facultyPage.getByRole('row').filter({ hasText: /StudentA/ }).count(), 0);
    await facultyPage.getByRole('button', { name: 'Create Task/Assignment' }).click();
    await facultyPage.locator('select').filter({ has: facultyPage.locator('option', { hasText: 'Select a Course...' }) }).selectOption(alg('A'));
    await facultyPage.getByRole('checkbox', { name: 'Section B' }).check();
    assert.equal(await facultyPage.getByRole('checkbox', { name: 'Section C' }).count(), 0);
  }

  const promotion = () => request('/admin/classes/promote', admin, { from: group('A'), to: dest });
  assert.equal((await promotion()).promoted, 1);
  assert.equal((await promotion()).promoted, 0);
  const after = await courses(a);
  assert.deepEqual(after.filter(r => r.status === 'Active').map(r => r.courseCode).sort(), ['NET', 'NET@' + dest]);
  assert.equal(after.find(r => r.courseCode === alg('A')).attendance, 87);
  assert.equal((await tasks(a))[0].marks, 45);
  assert.equal((await tasks(a))[0].submissionText, 'My proof.');
  assert.equal((await courses(b)).filter(r => r.status === 'Active').length, 2);
  await assign([], 400);
  await upload('video', []);
  assert.equal((await lectures(a)).length, 3);
  assert.equal(await Course.countDocuments({ classKey: group('A') }), 2);
});
