require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const Course = require('../modules/Admin/CourseManagement/CourseManagementModel');
const User = require('../modules/Auth/userModel');

async function run() {
  const args = process.argv.slice(2);
  if (args.some(arg => arg !== '--apply')) throw new Error('Use --apply to write confirmed unique matches, or omit it for a report.');
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false });
  for await (const course of Course.find({ instructorId: null }).select('code instructor').lean().cursor()) {
    const matches = course.instructor ? await User.find({ role: 'teacher', name: course.instructor })
      .collation({ locale: 'en', strength: 2 }).select('username status').limit(2).lean() : [];
    if (matches.length !== 1 || matches[0].status === 'Inactive') {
      console.log(course.code, '| Choose an instructor in Course Management');
      continue;
    }
    let status = 'Unique match';
    if (args.includes('--apply')) {
      const result = await Course.updateOne({ _id: course._id, instructorId: null, instructor: course.instructor },
        { $set: { instructorId: matches[0]._id } });
      status = result.modifiedCount ? 'Linked' : 'Course changed since lookup';
    }
    console.log(course.code, '|', status, '|', matches[0].username);
  }
}
run().catch(err => { console.error(err.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
