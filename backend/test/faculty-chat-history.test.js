const assert = require('node:assert/strict');
const { test } = require('node:test');
const Model = require('../modules/Faculty/AIAssistant/AIAssistantModel');
const controller = require('../modules/Faculty/AIAssistant/AIAssistantController');
const ai = require('../common/utils/aiClient');

const chatId = '1e86bd2c-9ffd-43fd-9757-8ffa4b362e9c';
const saved = [{ sender: 'user', text: 'Previous question' }, { sender: 'ai', text: 'Previous answer' }];
function response() {
  return { set() { return this; }, json(data) { this.body = data; return this; } };
}
function harness(t, settings) {
  const fetch = t.mock.method(Model, 'findOneAndUpdate', () => ({ select: async () => settings }));
  const write = t.mock.method(Model, 'updateOne', async () => ({ matchedCount: 1 }));
  const worker = t.mock.method(ai, 'request', async () => ({ answer: 'Generated answer' }));
  return { fetch, write, worker };
}

test('new faculty chats ignore all previous conversations and save a distinct chat', async t => {
  const { fetch, worker, write } = harness(t, { conversationHistory: true, history: saved,
    conversations: [{ id: chatId, title: 'Other chat', messages: saved }] });
  const out = response();
  await controller.ask({ user: { id: 'faculty-one' }, body: { prompt: ' New lesson ', remember: true, chatId: null } }, out);
  assert.equal(fetch.mock.calls[0].arguments[0]._id, 'faculty-one');
  assert.deepEqual(worker.mock.calls[0].arguments[1].history, []);
  assert.equal(out.body.chat.title, 'New lesson');
  assert.notEqual(out.body.chat.id, chatId);
  const update = write.mock.calls[0].arguments[1].$push.conversations.$each[0];
  assert.deepEqual(update.messages.map(x => x.text), ['New lesson', 'Generated answer']);
});

test('reopened chats send only their own saved turns and update the matching conversation', async t => {
  const { worker, write } = harness(t, { conversationHistory: true, history: [{ sender: 'user', text: 'Legacy' }],
    conversations: [{ id: chatId, title: 'Other chat', messages: saved }] });
  const out = response();
  await controller.ask({ user: { id: 'faculty-one' }, body: { prompt: 'Follow-up', remember: true, chatId } }, out);
  assert.deepEqual(worker.mock.calls[0].arguments[1].history, [
    { role: 'user', text: 'Previous question' }, { role: 'assistant', text: 'Previous answer' }
  ]);
  assert.equal(write.mock.calls[0].arguments[0]['conversations.id'], chatId);
  assert.equal(out.body.chat.id, chatId);
});

test('history-off mode can use temporary context but creates no saved chat or legacy disclosure', async t => {
  const { worker, write } = harness(t, { conversationHistory: false, history: saved });
  const user = { id: 'faculty-one' };
  const out = response();
  await controller.ask({ user, body: { prompt: 'Follow-up', remember: true, chatId: null, history: saved } }, out);
  assert.equal(worker.mock.calls[0].arguments[1].history.length, 2);
  assert.equal(write.mock.callCount(), 0);
  assert.equal(out.body.chat, null);
  await assert.rejects(controller.getConversation({ user, params: { id: 'legacy' } }, response()), { statusCode: 404 });
});

test('deleting a faculty chat targets one account and one conversation', async t => {
  const write = t.mock.method(Model, 'updateOne', async () => ({ matchedCount: 1 }));
  const out = response();
  await controller.deleteConversation({ user: { id: 'faculty-one' }, params: { id: chatId } }, out);
  assert.deepEqual(write.mock.calls[0].arguments, [
    { _id: 'faculty-one', conversationHistory: true, 'conversations.id': chatId },
    { $pull: { conversations: { id: chatId } } }
  ]);
  assert.deepEqual(out.body, { success: true });
  await controller.deleteConversation({ user: { id: 'faculty-one' }, params: { id: 'legacy' } }, response());
  assert.deepEqual(write.mock.calls[1].arguments, [
    { _id: 'faculty-one', conversationHistory: true, 'history.0': { $exists: true } },
    { $set: { history: [] } }
  ]);
});

test('missing or inaccessible chats return not found without creating records', async t => {
  const write = t.mock.method(Model, 'updateOne', async () => ({ matchedCount: 0 }));
  await assert.rejects(controller.deleteConversation({ user: { id: 'another' }, params: { id: chatId } }, response()), { statusCode: 404 });
  await assert.rejects(controller.deleteConversation({ user: { id: 'another' }, params: { id: 'wrong' } }, response()), { statusCode: 400 });
  assert.equal(write.mock.callCount(), 1);
});
