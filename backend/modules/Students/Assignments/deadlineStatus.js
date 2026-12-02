function timestamp(value) {
    if (value == null || value === '') return NaN;
    return new Date(value).getTime();
}

function deadlineStatus(assignment, now = Date.now()) {
    const deadline = timestamp(assignment.dueDate);
    if (!Number.isFinite(deadline)) return 'unknown';

    if (assignment.status === 'Pending') return now > deadline ? 'overdue' : 'pending';

    // Grading and other edits change updatedAt, so it is not proof of when historical work arrived.
    const submitted = timestamp(assignment.submittedAt);
    if (!Number.isFinite(submitted)) return 'unknown';
    return submitted > deadline ? 'late' : 'on-time';
}

function withDeadlineStatus(assignment) {
    const record = typeof assignment.toObject === 'function' ? assignment.toObject() : assignment;
    return { ...record, deadlineStatus: deadlineStatus(record) };
}

module.exports = { deadlineStatus, withDeadlineStatus };
