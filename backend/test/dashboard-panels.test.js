const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { readFile, mkdir } = require('node:fs/promises');
const { join, resolve } = require('node:path');
const { test } = require('node:test');

test('admin policies, course analytics and recording archive through both dashboard shells', {
  skip: process.env.VIDYASTRA_PANEL_TEST !== '1', timeout: 150000
}, async t => {
  const mongoose = require('mongoose');
  const express = require('express');
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const name = 'vidyastra_panels_' + randomUUID().replaceAll('-', '');
  process.env.JWT_SECRET = randomUUID();
  await mongoose.connect('mongodb://127.0.0.1:27017/' + name);
  const app = require('../app');
  const dist = resolve(__dirname, '../../frontend/dist');
  const server = express().use(app).use(express.static(dist)).get('/{*path}', (req, res) =>
    res.sendFile(join(dist, 'index.html'))).listen(0, '127.0.0.1');
  let browser;
  t.after(async () => {
    if (browser) await browser.close();
    server.closeAllConnections();
    await new Promise(done => server.close(done));
    if (mongoose.connection.name === name) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const User = require('../modules/Auth/userModel');
  const Course = require('../modules/Admin/CourseManagement/CourseManagementModel');
  const Lecture = require('../modules/Students/LectureLibrary/LectureLibraryModel');
  const password = randomUUID();
  const users = {};
  for (const role of ['admin','teacher','student']) {
    users[role] = await User.create({ role, name: role, username: role, email: role + '@example.test', password });
  }
  await Course.create({ code: 'CS10', name: 'Algorithms', instructorId: users.teacher.id, instructor: users.teacher.name });
  await Course.create({ code: 'CS20', name: 'Data structures', instructorId: users.teacher.id, instructor: users.teacher.name });
  await require('../modules/Students/Courses/CoursesModel').create({ courseCode: 'CS10', courseName: 'Algorithms', studentId: users.student.id, attendance: 0 });
  await require('../modules/Students/Assignments/AssignmentsModel').create({ studentId: users.student.id, course: 'CS10', title: 'Lab', dueDate: new Date(), status: 'Submitted' });
  const partialMessage = 'Notes ready. Unavailable materials include quiz, flashcards.';
  await require('../modules/Faculty/ProcessingCenter/ProcessingCenterModel').create({
    facultyId: users.teacher.id, course: 'CS10', topic: 'Mutex handout', progress: 100,
    transcriptStatus: 'Completed', summaryStatus: 'Completed', quizStatus: 'Failed', statusMessage: partialMessage
  });
  const fields = { facultyName: 'teacher', facultyId: users.teacher.id, resourceType: 'VIDEO', resourceUrl: 'uploads/sample_lecture.mp4' };
  await Lecture.create({ ...fields, courseCode: 'CS10', title: 'Mutex walkthrough', jobId: randomUUID(), collectionName: 'mutex' });
  const draft = await Lecture.create({ ...fields, courseCode: 'CS10', title: 'Draft lecture', published: false });
  const materialCalls = t.mock.method(require('../common/utils/aiClient'), 'getMaterials', async () =>
    ({ notes: 'Use the mutex to protect the shared counter.', transcript: 'Two workers share a counter.' }));
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  async function session(role, path) {
    const ctx = await browser.newContext({ viewport: { width: 1370, height: 840 } });
    const login = await ctx.request.post(origin + '/api/auth/login', { data: { username: role, password } });
    assert.equal(login.status(), 200);
    const credentials = await login.json();
    await ctx.addInitScript(({ user, token }) => {
      Object.entries({ token, currentUser: user.username, currentUserRole: user.role, currentUserId: user.id, currentUserName: user.name })
        .forEach(([key, value]) => localStorage.setItem(key, value));
    }, credentials);
    const page = await ctx.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
    return { page, ctx, headers: { Authorization: 'Bearer ' + credentials.token } };
  }
  async function screenshot(page, file) {
    if (!process.env.VIDYASTRA_PANEL_ARTIFACTS) return;
    await mkdir(process.env.VIDYASTRA_PANEL_ARTIFACTS, { recursive: true });
    await page.screenshot({ path: join(process.env.VIDYASTRA_PANEL_ARTIFACTS, file + '.png') });
  }
  const admin = await session('admin', '/admin');
  await admin.page.locator('.sidebar-menu').getByRole('button', { name: /Settings/i }).click();
  const policy = admin.page.getByRole('switch', { name: /Review new documents/ });
  await policy.waitFor();
  assert.equal(await policy.isChecked(), false);
  await policy.check();
  await admin.page.getByRole('button', { name: 'Save changes' }).click();
  await admin.page.getByText('Settings saved.', { exact: true }).waitFor();
  const stored = await admin.ctx.request.get(origin + '/api/admin/settings', { headers: admin.headers });
  assert.equal((await stored.json()).requireMaterialReview, true);
  await screenshot(admin.page, 'settings');
  await admin.page.setViewportSize({width:390,height:844});
  assert.ok(await admin.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Settings fit a phone');
  const teacher = await session('teacher', '/fdashboard/analytics');
  const { page } = teacher;
  await page.getByRole('heading', {name:'Course performance'}).waitFor();
  const row = page.getByRole('row', { name: /Algorithms/ });
  assert.deepEqual(await row.locator('td').allTextContents(), ['1','0%','0','1','0']);
  await page.getByRole('combobox', {name:'Filter by course'}).selectOption('CS20');
  await page.getByText('No course record', {exact:true}).waitFor();
  assert.equal(await row.count(), 0);
  await page.getByRole('combobox', {name:'Filter by course'}).selectOption('');
  await screenshot(page, 'analytics');
  await page.setViewportSize({width:390,height:844});
  await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth + 1, null, { timeout: 3000 });
  await page.waitForFunction(() => document.querySelector('.sidebar').getBoundingClientRect().right <= 1);
  await screenshot(page, 'analytics-mobile');
  await page.setViewportSize({width:1370,height:840});
  await page.locator('.sidebar-menu').getByRole('button', { name: /Processing Center/i }).click();
  const partialTask = page.getByRole('row').filter({ hasText: 'Mutex handout' });
  await partialTask.getByText(partialMessage, { exact: true }).waitFor();
  assert.equal(await partialTask.getByText('Failed', { exact: true }).count(), 1);
  const result = await teacher.ctx.request.patch(origin + '/api/student/lecture-library/' + draft.id + '/publication', {
    headers: teacher.headers, data: { published:true }
  });
  assert.equal(result.status(), 200);
  const reviewed = await draft.constructor.findById(draft.id);
  assert.equal(reviewed.published, false);
  assert.equal(reviewed.moderationStatus, 'Pending');
  await page.locator('.sidebar-menu').getByRole('button',{name:'Lecture Archive',exact:true}).click();
  await page.getByRole('button', {name:/Mutex walkthrough/}).click();
  await page.waitForFunction(() => document.querySelector('video')?.readyState >= 1);
  await page.locator('video').evaluate(el => el.play());
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0.2);
  await page.locator('video').evaluate(el => el.pause());
  assert.equal(materialCalls.mock.callCount(), 0);
  await page.getByRole('button',{name:'Transcript',exact:true}).click();
  await page.getByText('Two workers share a counter.').waitFor();
  await page.getByRole('button',{name:'Study notes',exact:true}).click();
  await page.getByText('Use the mutex to protect the shared counter.').waitFor();
  assert.equal(materialCalls.mock.callCount(), 1);
  const event = page.waitForEvent('download');
  await page.getByRole('button',{name:'Download notes'}).click();
  assert.match(await readFile(await (await event).path(), 'utf8'), /shared counter/);
  await screenshot(page, 'archive');
  await page.getByLabel('Search recordings').fill('unmatched');
  await page.getByRole('heading', {name:'No matching recordings'}).waitFor();
  await page.getByRole('button',{name:'Clear filters'}).click();
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button', {name:/Mutex walkthrough/}).click();
  await page.waitForFunction(() => document.querySelector('video')?.readyState >= 1);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Mobile page fits viewport');
  await page.locator('video').evaluate(el => el.play());
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0.2);
  await page.locator('video').evaluate(el => el.pause());
  await screenshot(page, 'archive-mobile');
  const student = await session('student', '/archive');
  await student.page.waitForURL('**/sdashboard/archive');
  await student.page.getByRole('heading',{name:'Mutex walkthrough'}).waitFor();
  assert.equal(await student.page.getByRole('button',{name:/Draft lecture/}).count(), 0);
  await student.page.reload({ waitUntil:'domcontentloaded' });
  await student.page.getByRole('heading',{name:'Mutex walkthrough'}).waitFor();
  assert.deepEqual(errors, []);
});
