const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { stat } = require('node:fs/promises');
const { join, resolve } = require('node:path');
const { test } = require('node:test');

test('dashboard navigation, quiz review, tutor history and classroom recording in Chrome', {
  skip: process.env.VIDYASTRA_BROWSER_TEST !== '1', timeout: 600000
}, async t => {
  const mongoose = require('mongoose');
  const express = require('express');
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const app = require('../app');
  const database = 'vidyastra_browser_' + randomBytes(10).toString('hex');
  const password = randomBytes(16).toString('hex');
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  await mongoose.connect('mongodb://127.0.0.1:27017/' + database);
  const dist = resolve(__dirname, '../../frontend/dist');
  const server = express().use(app).use(express.static(dist)).get('/{*path}', (req, res) =>
    res.sendFile(join(dist, 'index.html'))).listen(0, '127.0.0.1');
  let browser;
  t.after(async () => {
    if (browser) await browser.close();
    server.closeAllConnections();
    await new Promise(done => server.close(done));
    if (mongoose.connection.name === database) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const User = require('../modules/Auth/userModel');
  const accounts = {};
  for (const role of ['student', 'teacher', 'admin']) {
    accounts[role] = await User.create({ name: 'Browser ' + role, username: role, role, password, email: role + '@example.test' });
  }
  await require('../modules/Admin/CourseManagement/CourseManagementModel').create({
    code: 'CS10', name: 'Algorithms', instructor: accounts.teacher.name, instructorId: accounts.teacher._id
  });
  await require('../modules/Students/Courses/CoursesModel').create({
    courseCode: 'CS10', courseName: 'Algorithms', studentId: accounts.student.id
  });
  await require('../modules/Faculty/Settings/SettingsModel').create({ facultyId: accounts.teacher.id, name: 'Browser teacher',
    email: 'teacher@example.test', autoGrader: true });
  const assignments = require('../modules/Students/Assignments/AssignmentsModel');
  const submission = await assignments.create({ studentId: accounts.student.id, course: 'CS10', title: 'Search input',
    description: 'Describe a precondition of binary search.', dueDate: new Date(), submittedAt: new Date(),
    status: 'Submitted', submissionText: 'The array must be in sorted order.' });
  browser = await chromium.launch({ channel: 'chrome', headless: true,
    args: ['--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  for (const [role, path] of [['student', '/sdashboard'], ['teacher', '/fdashboard'], ['admin', '/admin']]) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 },
      permissions: role === 'teacher' ? ['camera', 'microphone'] : [] });
    const response = await context.request.post(origin + '/api/auth/login', { data: { username: role, password } });
    assert.equal(response.status(), 200);
    await context.addInitScript(({ user, token }) => {
      localStorage.setItem('token', token);
      Object.entries({currentUser: user.username, currentUserRole: user.role, currentUserId: user.id, currentUserName: user.name})
        .forEach(([key, value]) => localStorage.setItem(key, value));
    }, await response.json());
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(role + ': ' + e.message));
    page.on('response', r => {
      if (r.url().startsWith(origin + '/api/') && r.status() >= 400) errors.push(role + ': ' + r.status() + ' ' + new URL(r.url()).pathname);
    });
    await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
    const sidebar = page.locator('.sidebar-menu');
    await sidebar.waitFor({ timeout: 20000 });
    const menu = sidebar.getByRole('button');
    const labels = await menu.allTextContents();
    for (let index = 0; index < labels.length; index++) {
      await menu.nth(index).click();
      await page.waitForTimeout(100);
    }
    console.log('Opened ' + labels.length + ' ' + role + ' sections.');
    const tab = name => sidebar.getByRole('button', {name, exact: true}).click();
    if (role === 'student') {
      await tab('AI Quiz');
      await page.locator('#practice-topic').fill('Binary search on a sorted array');
      await page.getByRole('button', {name:'Generate Quiz ✦', exact:true}).click();
      const submit = page.getByRole('button', {name:'Submit Quiz Answers'});
      await submit.waitFor({timeout:220000});
      const questions = page.locator('h4').filter({ hasText: /^Q[1-3]\./ });
      assert.equal(await questions.count(), 3);
      const quiz = await require('../modules/Students/AIQuiz/AIQuizModel').findOne({ studentId: accounts.student.id });
      for (const [i, question] of quiz.questions.entries()) {
        await questions.nth(i).locator('..').getByRole('button', { name: question.correctAnswer, exact: true }).click();
      }
      await submit.click();
      const score = page.getByText(/^Final score:/i);
      await score.waitFor();
      const first = await score.innerText();
      assert.match(first, /3 \/ 3/);
      await page.reload({waitUntil:'domcontentloaded'});
      await tab('AI Quiz');
      await page.getByRole('button',{name:/Review score/}).first().click();
      assert.equal(await score.innerText(), first);
      console.log('Quiz reopened with ' + first);
      await tab('AI Tutor');
      await page.getByPlaceholder('Ask a question').fill('Why can binary search discard half the array?');
      await page.getByRole('button',{name:'Send question'}).click();
      const reply = page.locator('.chat-bubble.ai p').last();
      await reply.waitFor({timeout:210000});
      const answer = await reply.innerText();
      assert.ok(answer.length > 15);
      await page.reload({waitUntil:'domcontentloaded'});
      await tab('AI Tutor');
      await reply.waitFor();
      assert.equal(await reply.innerText(), answer);
      console.log('Saved tutor reply survived reload.');
    } else if (role === 'teacher') {
      await tab('Student Roster');
      await page.getByRole('button', {name:'Edit',exact:true}).click();
      await page.getByLabel('Attendance (%)').fill('82');
      await page.getByRole('button', {name:'Save',exact:true}).click();
      await page.getByText('82%', {exact:false}).first().waitFor();
      await tab('Assignments');
      await page.getByRole('button', {name:'Review & Grade'}).click();
      await page.getByRole('button', {name:'Draft feedback'}).click();
      await page.getByRole('button', {name:'Use draft'}).click({timeout:210000});
      assert.ok((await page.getByPlaceholder('Provide descriptive feedback notes...').inputValue()).length > 10);
      await page.getByPlaceholder('e.g. 45').fill('44');
      await page.getByRole('button', {name:'Save Grade'}).click();
      await page.getByText('Graded (44 / 50)').waitFor();
      assert.equal((await assignments.findById(submission._id)).marks, 44);
      await tab('AI Assistant');
      await page.getByPlaceholder('Ask AI to compile', { exact: false }).fill('Suggest a classroom exercise to introduce binary search.');
      await page.getByRole('button', { name: 'Send message', exact: true }).click();
      const facultyAnswer = page.locator('.chat-bubble.ai p').last();
      await facultyAnswer.waitFor({timeout:210000});
      const saved = await facultyAnswer.innerText();
      assert.ok(saved.length > 15);
      await page.reload({waitUntil:'domcontentloaded'});
      await tab('AI Assistant');
      await facultyAnswer.waitFor();
      assert.equal(await facultyAnswer.innerText(), saved);
      console.log('Verified persistent faculty assistant replies.');
      await tab('Lecture Upload & Quizzes');
      await page.locator('#lecture-course').selectOption('CS10');
      await page.locator('#lecture-topic').fill('Classroom capture check');
      await page.getByRole('button',{name:'Start Recording',exact:true}).click();
      const stop = page.getByRole('button',{name:'Stop Recording'});
      await stop.waitFor({timeout:15000});
      await page.waitForTimeout(1600);
      await stop.click();
      const download = page.waitForEvent('download');
      await page.getByRole('button',{name:'Download Recording'}).click();
      assert.ok((await stat(await (await download).path())).size > 100);
      console.log('Downloaded a nonempty camera and microphone recording.');
    }
    await context.close();
  }
  assert.deepEqual(errors, []);
});
