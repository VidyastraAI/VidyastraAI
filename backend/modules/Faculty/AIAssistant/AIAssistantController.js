const { randomUUID } = require('node:crypto');
const AIAssistant = require('./AIAssistantModel');
const ai = require('../../../common/utils/aiClient');
const AppError = require('../../../common/utils/AppError');

const settingsFor = (id, includeHistory = false) => {
  const query = AIAssistant.findOneAndUpdate({ _id: id }, { $setOnInsert: { _id: id } },
    { upsert: true, returnDocument: 'after' });
  return includeHistory ? query.select(historyFields) : query;
};

exports.getAIAssistant = async (req, res) => res.json(await settingsFor(req.user.id));
exports.getHistory = async (req, res) => {
  const settings = await settingsFor(req.user.id, true);
  res.set('Cache-Control', 'private, no-store').json(settings.conversationHistory ? settings.history : []);
};

exports.updateAIAssistant = async (req, res) => {
  const changes = {};
  for (const field of ['systemPrompt', 'temperature', 'maxTokens', 'conversationHistory', 'status', 'provider', 'model']) {
    if (Object.hasOwn(req.body, field)) changes[field] = req.body[field];
  }
  if (changes.systemPrompt !== undefined && (typeof changes.systemPrompt !== 'string' || changes.systemPrompt.length > 1200) ||
      changes.conversationHistory !== undefined && typeof changes.conversationHistory !== 'boolean' ||
      changes.temperature !== undefined && !Number.isFinite(changes.temperature) ||
      changes.maxTokens !== undefined && !Number.isInteger(changes.maxTokens)) throw new AppError('Invalid assistant settings.', 400);
  if (changes.model !== undefined && changes.model !== 'auto') {
    const { models } = await ai.request('runtime');
    if (!models.includes(changes.model)) throw new AppError('Choose a model configured on this worker.', 400);
  }
  if (changes.conversationHistory === false) Object.assign(changes, { history: [], conversations: [], historyEpoch: randomUUID() });
  try {
    const assistant = await AIAssistant.findOneAndUpdate({ _id: req.user.id }, { $set: changes },
      { upsert: true, runValidators: true, returnDocument: 'after' });
    res.json({ success: true, assistant });
  } catch (err) {
    if (err.name === 'ValidationError') throw new AppError('Invalid assistant settings.', 400);
    throw err;
  }
};

exports.testAIAssistant = async (req, res) => {
  const started = Date.now();
  const settings = await settingsFor(req.user.id);
  await generate(settings, 'Summarize in a few words: water freezes at zero degrees Celsius.', []);
  res.json({ success: true, message: 'The assistant returned an answer.', latencyMs: Date.now() - started });
};

function generate(settings, prompt, history) {
  if (settings.status === 'Inactive') throw new AppError('Your faculty assistant is disabled.', 409);
  return ai.request('copilot', { prompt, system_prompt: settings.systemPrompt, temperature: settings.temperature,
    max_tokens: settings.maxTokens, provider: settings.provider, model: settings.model,
    history: history.slice(-6).map(turn => ({ role: turn.sender === 'ai' ? 'assistant' : 'user', text: turn.text.slice(0, 1200) })) });
}


const historyFields = '+history +conversations';
const LEGACY = 'legacy';
const MAX_CHATS = 16;
const MAX_TURNS = 24;
const idFormat = /^(?:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|legacy)$/;
const titleFor = text => text.replace(/\s+/g, ' ').trim().slice(0, 72) || 'Previous assistant chat';
const timestampFor = turns => turns.at(-1)?.time || null;
const summary = ({ id, title, updatedAt }) => ({ id, title, updatedAt });
function findChat(settings, id) {
  if (id === LEGACY && settings.history?.length) {
    return { id, title: 'Previous assistant chat', updatedAt: timestampFor(settings.history), messages: settings.history };
  }
  return settings.conversations?.find(chat => chat.id === id);
}
exports.getConversations = async (req, res) => {
  const settings = await settingsFor(req.user.id, true);
  const enabled = settings.conversationHistory;
  const chats = enabled ? [...(settings.conversations || []), findChat(settings, LEGACY)].filter(Boolean) : [];
  chats.sort((a, b) => (new Date(b.updatedAt).getTime() || 0) - (new Date(a.updatedAt).getTime() || 0));
  res.set('Cache-Control', 'private, no-store').json({ enabled, chats: chats.map(summary) });
};
exports.getConversation = async (req, res) => {
  const settings = await settingsFor(req.user.id, true);
  const chat = settings.conversationHistory && findChat(settings, req.params.id);
  if (!chat) throw new AppError('Chat not found. Start a new chat.', 404);
  res.set('Cache-Control', 'private, no-store').json({ ...summary(chat), messages: chat.messages });
};

exports.deleteConversation = async (req, res) => {
  const { id } = req.params;
  if (!idFormat.test(id)) throw new AppError('Select a valid chat.', 400);
  const filter = { _id: req.user.id, conversationHistory: true };
  let result;
  if (id === LEGACY) {
    result = await AIAssistant.updateOne({ ...filter, 'history.0': { $exists: true } }, { $set: { history: [] } });
  } else {
    result = await AIAssistant.updateOne({ ...filter, 'conversations.id': id }, { $pull: { conversations: { id } } });
  }
  if (!result.matchedCount) throw new AppError('That chat is no longer in your history.', 404);
  res.set('Cache-Control', 'private, no-store').json({ success: true });
};

function temporaryHistory(raw) {
  return Array.isArray(raw) ? raw.slice(-6).filter(turn => turn && ['user', 'ai'].includes(turn.sender) &&
    typeof turn.text === 'string' && turn.text.trim()).map(turn => ({ sender: turn.sender, text: turn.text.slice(0, 1200) })) : [];
}

exports.ask = async (req, res) => {
  const { prompt, remember, chatId, history } = req.body;
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 4000) throw new AppError('Enter a prompt of up to 4000 characters.', 400);
  const structured = Object.hasOwn(req.body, 'chatId');
  if (structured && chatId !== null && (typeof chatId !== 'string' || !idFormat.test(chatId))) {
    throw new AppError('Select a valid chat.', 400);
  }
  const settings = await settingsFor(req.user.id, true);
  const save = remember === true && settings.conversationHistory;
  const previous = structured && chatId !== null && save ? findChat(settings, chatId) : null;
  if (structured && chatId !== null && !previous) throw new AppError('Chat not found. Start a new chat.', 404);
  const context = previous?.messages || (!structured && save ? settings.history : !save ? temporaryHistory(history) : []);
  const result = await generate(settings, prompt.trim(), context || []);
  if (typeof result.answer !== 'string' || !result.answer.trim()) throw new AppError('The assistant returned an empty answer. Try again.', 502);
  // Bound the maximum document size even for thousands of Unicode characters per turn.
  const answer = result.answer.slice(0, 12000);
  let savedChat = null;
  if (save) {
    const time = new Date();
    const turns = [{ sender: 'user', text: prompt.trim(), time }, { sender: 'ai', text: answer, time }];
    const filter = { _id: req.user.id, conversationHistory: true, historyEpoch: settings.historyEpoch || { $in: [null, ''] } };
    if (!structured || chatId === LEGACY) {
      const legacyFilter = chatId === LEGACY ? { ...filter, 'history.0': { $exists: true } } : filter;
      const updated = await AIAssistant.updateOne(legacyFilter, { $push: { history: { $each: turns, $slice: -40 } } });
      if (updated.matchedCount && structured) savedChat = { id: LEGACY, title: 'Previous assistant chat', updatedAt: time };
    } else if (previous) {
      const updated = await AIAssistant.updateOne({ ...filter, 'conversations.id': chatId }, {
        $set: { 'conversations.$.updatedAt': time },
        $push: { 'conversations.$.messages': { $each: turns, $slice: -MAX_TURNS } }
      });
      if (updated.matchedCount) savedChat = { id: chatId, title: previous.title, updatedAt: time };
    } else {
      const chat = { id: randomUUID(), title: titleFor(prompt), updatedAt: time, messages: turns };
      const updated = await AIAssistant.updateOne(filter, { $push: { conversations: { $each: [chat], $slice: -MAX_CHATS } } });
      if (updated.matchedCount) savedChat = summary(chat);
    }
  }
  res.set('Cache-Control', 'private, no-store').json({ ...result, answer, chat: savedChat });
};
