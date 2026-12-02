const assert = require('node:assert/strict');
const { test } = require('node:test');
const taskModel = require('../modules/Faculty/ProcessingCenter/ProcessingCenterModel');
const controller = require('../modules/Faculty/ProcessingCenter/ProcessingCenterController');
const ai = require('../common/utils/aiClient');

for (const outcome of ['completed', 'failed']) {
  test(`quiz-only retry preserves other stages: ${outcome}`, { timeout: 3000 }, async t => {
    const finished = Promise.withResolvers();
    let retryId;
    const originalJob = 'b378d814-1fbd-43c5-9f4a-fcf61d777599';
    t.mock.method(taskModel, 'findOneAndUpdate', async (filter, update) => {
      assert.equal(filter.facultyId, 'teacher');
      assert.equal(filter.transcriptStatus, 'Completed');
      assert.equal(filter.quizStatus, 'Failed');
      assert.equal(update.$set.quizStatus, 'Processing');
      assert.equal(update.$set.jobId, undefined);
      retryId = update.$set.quizRetryId;
      assert.notEqual(retryId, originalJob);
      return { id: 'task', jobId: originalJob, quizRetryId: retryId };
    });
    t.mock.method(taskModel, 'exists', async filter => filter.quizRetryId === retryId);
    t.mock.method(ai, 'processVideo', () => assert.fail('should not process the lecture again'));
    t.mock.method(ai, 'retryQuiz', async (job, retry) => {
      assert.equal(job, originalJob);
      assert.equal(retry, retryId);
      return { status: outcome };
    });
    t.mock.method(taskModel, 'updateOne', async (filter, update) => {
      finished.resolve({ filter, update });
    });
    let code;
    const response = { status(value) { code = value; return this; }, json(data) { return data; } };
    await controller.retryTask({ params: { id: 'task' }, user: { id: 'teacher' } }, response);
    assert.equal(code, 202);
    const { filter, update } = await finished.promise;
    assert.equal(filter.jobId, originalJob);
    assert.equal(update.$set.quizStatus, outcome === 'completed' ? 'Completed' : 'Failed');
    assert.equal(update.$set.transcriptStatus, undefined);
    assert.equal(update.$set.summaryStatus, undefined);
    assert.equal(update.$unset.quizRetryId, 1);
  });
}

