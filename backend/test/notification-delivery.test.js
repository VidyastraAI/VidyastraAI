const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');

test('opted-in course summaries and both SMS reminders are claimed once per event', {
  skip: process.env.VIDYASTRA_LIVE_TEST !== '1'
}, async t => {
  const mongoose = require('mongoose');
  const database = 'vidyastra_delivery_' + randomUUID().replaceAll('-', '');
  await mongoose.connect('mongodb://127.0.0.1:27017/' + database);
  t.after(async () => {
    if (mongoose.connection.name === database) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  const User = require('../modules/Auth/userModel');
  const Profile = require('../modules/Students/Profile/ProfileModel');
  const Course = require('../modules/Admin/CourseManagement/CourseManagementModel');
  const Enroll = require('../modules/Students/Courses/CoursesModel');
  const Settings = require('../modules/Admin/Settings/SettingsModel');
  const Faculty = require('../modules/Faculty/Settings/SettingsModel');
  const Assignment = require('../modules/Students/Assignments/AssignmentsModel');
  const { runDeliveries } = require('../common/utils/notificationDelivery');
  const [student, teacher] = await Promise.all(['student', 'teacher'].map(role => User.create({
    username: role, name: role, email: role + '@example.test', password: randomUUID(), role
  })));
  await Settings.create({ smtpHost: 'mail.example.test', smtpUser: 'test@example.test', smtpPass: 'test-only' });
  await Course.create({ code: 'LAB', name: 'Lab', instructorId: teacher._id, instructor: teacher.name });
  await Enroll.create({ studentId: student.id, courseCode: 'LAB', courseName: 'Lab' });
  await Profile.create({ studentId: student.id, name: student.name, email: student.email, emailAlerts: true,
    smsAlerts: true, phone: '+1 202 555 0100' });
  await Faculty.create({ facultyId: teacher.id, name: teacher.name, email: teacher.email, smsAlerts: true, phone: '+1 202 555 0101' });
  const base = { studentId: student.id, course: 'LAB', dueDate: new Date(Date.now() + 3600000) };
  await Assignment.create({ ...base, title: 'Due soon' }, { ...base, title: 'Uploaded', status: 'Submitted', submittedAt: new Date() });
  const mail = [], messages = [];
  const options = { smsEnabled: true, email: async body => mail.push(body), sms: async (to, body) => messages.push({ to, body }) };
  await Promise.all([runDeliveries(options), runDeliveries(options)]);
  await runDeliveries(options);
  assert.equal(mail.length, 1);
  assert.match(mail[0].message, /LAB Lab/);
  assert.equal(messages.length, 2);
  assert.ok(messages.some(m => m.to === '+12025550100' && m.body.includes('Due soon')));
  assert.ok(messages.some(m => m.to === '+12025550101' && m.body.includes('Uploaded')));
});
