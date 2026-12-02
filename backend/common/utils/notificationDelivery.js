const mongoose = require('mongoose');
const Settings = require('../../modules/Admin/Settings/SettingsModel');
const Profile = require('../../modules/Students/Profile/ProfileModel');
const Faculty = require('../../modules/Faculty/Settings/SettingsModel');
const Assignment = require('../../modules/Students/Assignments/AssignmentsModel');
const User = require('../../modules/Auth/userModel');
const { studentCourses } = require('../../modules/Students/Courses/courseProgress');
const findFacultyCourses = require('./facultyCourses');
const { mailConfig, sendEmail } = require('./mail');

const day = 86400000;
const Delivery = mongoose.model('NotificationDelivery', new mongoose.Schema({
  _id: String, leaseUntil: Date, deliveredAt: Date, expiresAt: { type: Date, expires: 0 }
}));

async function deliverOnce(key, send, now) {
  let claim;
  try {
    claim = await Delivery.findOneAndUpdate({
      _id: key, deliveredAt: null, $or: [{ leaseUntil: null }, { leaseUntil: { $lte: now } }]
    }, { $set: { leaseUntil: new Date(+now + 900000), expiresAt: new Date(+now + day * 32) } },
    { upsert: true, returnDocument: 'after' });
  } catch (error) {
    if (error.code === 11000) return;
    throw error;
  }
  try {
    await send();
    await Delivery.updateOne({ _id: key, leaseUntil: claim.leaseUntil }, { $set: { deliveredAt: new Date() } });
  } catch (err) {
    console.error('Notification delivery failed:', err.code || err.name);
  }
}

async function sendSms(to, body) {
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_FROM_NUMBER: from } = process.env;
  const reply = await fetch('https://api.twilio.com/2010-04-01/Accounts/' + encodeURIComponent(sid) + '/Messages.json', {
    method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(sid + ':' + token).toString('base64') },
    body: new URLSearchParams({ From: from, To: to, Body: body }), signal: AbortSignal.timeout(12000)
  });
  if (!reply.ok) throw new Error('SMS provider returned HTTP ' + reply.status);
}

const phone = value => (value || '').replace(/[()\s.-]/g, '');
async function runDeliveries({ now = new Date(), email = sendEmail, sms = sendSms,
  smsEnabled = Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER) } = {}) {
  const config = mailConfig(await Settings.findOne({}).lean());
  if (!config && !smsEnabled) return;
  const monday = new Date(now);
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  const week = monday.toISOString().slice(0, 10);
  const preferences = [];
  if (config) preferences.push({ emailAlerts: true });
  if (smsEnabled) preferences.push({ smsAlerts: true });
  for await (const profile of Profile.find({ $or: preferences }).lean().cursor()) {
    if (!mongoose.isObjectIdOrHexString(profile.studentId)) continue;
    const account = await User.findOne({ _id: profile.studentId, role: 'student', status: { $ne: 'Inactive' } }).select('email').lean();
    if (!account) continue;
    if (config && profile.emailAlerts) {
      await deliverOnce('week/' + week + '/' + account._id, async () => {
        const courses = await studentCourses(profile.studentId);
        const pending = await Assignment.countDocuments({ studentId: profile.studentId, status: 'Pending' });
        const progress = courses.map(c => c.courseCode + ' ' + c.courseName + ' — ' + c.progress + '% complete');
        await email({ email: account.email, subject: 'Your weekly VidyAstra progress',
          message: [...progress, 'Pending assignments: ' + pending].join('\n') }, config);
      }, now);
    }
    const to = phone(profile.phone);
    if (!smsEnabled || !profile.smsAlerts || !/^\+[1-9]\d{7,14}$/.test(to)) continue;
    const due = await Assignment.find({ studentId: profile.studentId, status: 'Pending', dueDate: { $gt: now, $lte: new Date(+now + day) } }).lean();
    for (const task of due) await deliverOnce('due/' + task._id + '/' + task.dueDate.getTime(),
      () => sms(to, task.course + ' assignment due ' + task.dueDate.toISOString().slice(0, 16) + ' UTC: ' + task.title), now);
  }
  if (!smsEnabled) return;
  for await (const faculty of Faculty.find({ smsAlerts: true }).lean().cursor()) {
    const to = phone(faculty.phone);
    if (!mongoose.isObjectIdOrHexString(faculty.facultyId) || !/^\+[1-9]\d{7,14}$/.test(to)) continue;
    const user = await User.findOne({ _id: faculty.facultyId, role: 'teacher', status: { $ne: 'Inactive' } });
    if (!user) continue;
    const courses = await findFacultyCourses(user);
    const submissions = await Assignment.find({ course: { $in: courses.map(c => c.code) }, status: 'Submitted',
      submittedAt: { $gt: new Date(+now - day) } }).select('course title').lean();
    for (const task of submissions) await deliverOnce('submitted/' + user.id + '/' + task._id,
      () => sms(to, 'New submission for ' + task.course + ': ' + task.title + '. Open Assignments to review it.'), now);
  }
}

function startDelivery() {
  if (process.env.NOTIFICATION_DELIVERY_ENABLED !== 'true') return;
  const tick = async () => {
    try { await runDeliveries(); } catch (err) { console.error('Notification check failed:', err.name); }
    setTimeout(tick, 900000).unref();
  };
  void tick();
}
module.exports = { runDeliveries, startDelivery };
