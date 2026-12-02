const assert = require('node:assert/strict');
const { test } = require('node:test');
const Assignment = require('../modules/Students/Assignments/AssignmentsModel');
const { deadlineStatus } = require('../modules/Students/Assignments/deadlineStatus');
const student = require('../modules/Students/Assignments/AssignmentsController');

const dueDate = new Date('2026-12-02T16:00:00Z');

test('the server distinguishes pending, overdue, on-time, late, and unknown timestamps', () => {
    const due = dueDate.getTime();
    assert.equal(deadlineStatus({ dueDate, status: 'Pending' }, due), 'pending');
    assert.equal(deadlineStatus({ dueDate, status: 'Pending' }, due + 1), 'overdue');
    assert.equal(deadlineStatus({ dueDate, status: 'Submitted', submittedAt: dueDate }), 'on-time');
    assert.equal(deadlineStatus({ dueDate, status: 'Reviewed', submittedAt: new Date(due + 1) }), 'late');
    assert.equal(deadlineStatus({ dueDate, status: 'Reviewed', updatedAt: new Date(due + 1) }), 'unknown');
    assert.equal(deadlineStatus({ dueDate: null, status: 'Pending' }), 'unknown');
});

test('late submissions remain accepted and repeated saves use the original submission time', async t => {
    const req = {
        user: { id: 'student-test' }, params: { id: 'assignment-test' },
        body: { submissionText: '  my answer  ', submittedAt: '1999-01-01', deadlineStatus: 'on-time' }
    };
    let first = true;
    let saved;
    t.mock.method(Assignment, 'findOneAndUpdate', async (filter, update) => {
        assert.equal(filter.status, 'Pending');
        assert.equal(filter.studentId, req.user.id);
        assert.equal(update.$set.deadlineStatus, undefined);
        if (!first) return null;
        first = false;
        saved = { ...update.$set, dueDate: new Date('2000-01-01') };
        assert.ok(saved.submittedAt.getTime() > saved.dueDate.getTime());
        return saved;
    });
    t.mock.method(Assignment, 'findOne', async () => saved);
    const res = { json(body) { res.result = body; } };
    await student.submitAssignment(req, res);
    assert.equal(res.result.success, true);
    assert.equal(res.result.data.deadlineStatus, 'late');
    const timestamp = res.result.data.submittedAt;
    await student.submitAssignment(req, res);
    assert.equal(res.result.data.submittedAt, timestamp);
    assert.equal(res.result.data.deadlineStatus, 'late');
});

test('faculty sees late timing without guessing from a legacy grading timestamp', async t => {
    const faculty = require('../modules/Faculty/Assignments/AssignmentsController');
    const Course = require('../modules/Admin/CourseManagement/CourseManagementModel');
    const User = require('../modules/Auth/userModel');
    const records = [
        { _id: 'late', studentId: 'student-test', status: 'Reviewed', dueDate, submittedAt: new Date(dueDate.getTime()+1) },
        { _id: 'legacy', studentId: 'student-test', status: 'Reviewed', dueDate, updatedAt: new Date(dueDate.getTime()+2) }
    ];
    t.mock.method(Course, 'find', () => ({ collation: async () => [{ code: 'CS' }] }));
    t.mock.method(User, 'countDocuments', () => ({ collation: async () => 1 }));
    t.mock.method(User, 'find', () => ({ select: () => ({ lean: async () => [{ _id: 'student-test', name: 'Student' }] }) }));
    t.mock.method(Assignment, 'find', () => ({ sort: async () => records }));
    const res = { status(code) { res.code = code; return res; }, json(body) { res.result = body; } };
    await faculty.getAllAssignments({ user: { id: 'faculty', role: 'teacher', name: 'Teacher' }, query: {} }, res);
    assert.equal(res.code, 200);
    assert.equal(res.result.data[0].deadlineStatus, 'late');
    assert.equal(res.result.data[1].deadlineStatus, 'unknown');
    assert.equal(res.result.data[1].submittedDate, undefined);
});
