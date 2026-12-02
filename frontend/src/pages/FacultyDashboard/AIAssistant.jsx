import { useEffect, useRef, useState } from 'react';
import { History, MessageSquare, Plus, Send, Trash2 } from 'lucide-react';
import api, { apiRequest } from '../../services/api';
import './AIAssistant.css';

const suggestions = [
  { label: 'Draft a class announcement', prompt: 'Write an email draft postponing assignment 4 by two days.' },
  { label: 'Create SQL practice questions', prompt: 'Generate three SQL practice questions on joins and subqueries.' },
  { label: 'Outline a lecture', prompt: 'Give me a five-point lecture outline on process synchronization.' },
];

async function loadHistory(signal) {
  try {
    return await apiRequest('/faculty/ai/conversations', { signal });
  } catch (error) {
    if (error.status !== 404 || signal.aborted) throw error;
    // During upgrades the new frontend may still be talking to the old backend.
    const [turns, settings] = await Promise.all([
      apiRequest('/faculty/ai/history', { signal }), apiRequest('/faculty/ai', { signal })
    ]);
    if (!Array.isArray(turns)) throw error;
    const legacy = turns.length ? { id: 'legacy', title: 'Previous assistant chat',
      updatedAt: turns.at(-1)?.time, messages: turns } : null;
    return { enabled: settings.conversationHistory !== false, chats: legacy ? [legacy] : [], legacyOnly: true };
  }
}

export default function AIAssistant() {
  const [chat, setChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [pending, setPending] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState(null);
  const [historyError, setHistoryError] = useState('');
  const [historyLoading, setHistoryLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const generation = useRef(0);
  const operation = useRef(0);
  const busy = useRef(false);
  const composer = useRef(null);
  const transcript = useRef(null);

  useEffect(() => () => { generation.current += 1; operation.current += 1; }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadHistory(controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setHistory(data);
      setHistoryError('');
    }).catch(err => {
      if (!controller.signal.aborted) setHistoryError(err.message);
    }).finally(() => {
      if (!controller.signal.aborted) setHistoryLoading(false);
    });
    return () => controller.abort();
  }, [historyOpen, revision]);

  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [messages, pending]);

  function toggleHistory() {
    if (!historyOpen) {
      setHistoryLoading(true);
      setHistoryError('');
    }
    if (historyOpen) setConfirmDelete(null);
    setHistoryOpen(!historyOpen);
  }

  function newChat() {
    generation.current += 1;
    operation.current += 1;
    busy.current = false;
    setChat(null);
    setMessages([]);
    setInput('');
    setError('');
    setPending(false);
    setOpening(false);
    composer.current?.focus();
  }

  async function openChat(id) {
    if (busy.current || opening || deleting) return;
    setConfirmDelete(null);
    const request = ++operation.current;
    generation.current += 1;
    busy.current = false;
    setPending(false);
    setOpening(true);
    setError('');
    try {
      const data = history?.legacyOnly ? history.chats.find(item => item.id === id) :
        await apiRequest('/faculty/ai/conversations/' + encodeURIComponent(id));
      if (!data) throw new Error('That chat is no longer in your history.');
      if (operation.current !== request) return;
      setChat(data);
      setMessages(data.messages || []);
      setInput('');
      if (window.matchMedia('(max-width: 760px)').matches) setHistoryOpen(false);
      setTimeout(() => composer.current?.focus(), 0);
    } catch (err) {
      if (operation.current !== request) return;
      setError(err.message);
      setRevision(value => value + 1);
    } finally {
      if (operation.current === request) setOpening(false);
    }
  }


  async function deleteChat() {
    const target = confirmDelete;
    if (!target || deleting || history?.legacyOnly || pending || opening) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await apiRequest('/faculty/ai/conversations/' + encodeURIComponent(target.id), { method: 'DELETE' });
      setHistory(previous => previous && { ...previous, chats: previous.chats.filter(item => item.id !== target.id) });
      if (chat?.id === target.id) newChat();
      setConfirmDelete(null);
      setRevision(value => value + 1);
    } catch (err) {
      if (err.status === 404 && err.message === 'That chat is no longer in your history.') {
        setHistory(previous => previous && { ...previous, chats: previous.chats.filter(item => item.id !== target.id) });
        if (chat?.id === target.id) newChat();
        setConfirmDelete(null);
        setRevision(value => value + 1);
      } else {
        setDeleteError(err.message || 'Could not delete this chat.');
      }
    } finally {
      setDeleting(false);
    }
  }

  async function send(text) {
    const prompt = text.trim();
    if (!prompt || busy.current || opening || deleting || (historyLoading && !history) || (history?.legacyOnly && chat)) return;
    const current = generation.current;
    const recent = messages.slice(-6).map(({ sender, text }) => ({ sender, text }));
    const turn = { sender: 'user', text: prompt, time: new Date().toISOString() };
    busy.current = true;
    setPending(true);
    setError('');
    setMessages([...messages, turn]);
    setInput('');
    try {
      const result = await api.askFacultyCopilot(prompt, Boolean(history?.enabled && !history.legacyOnly), chat?.id ?? null, recent);
      if (!result.answer?.trim()) throw new Error('The assistant returned an empty answer. Try again.');
      setRevision(value => value + 1);
      if (current !== generation.current) return;
      setChat(result.chat);
      setMessages(previous => [...previous, { sender: 'ai', text: result.answer, time: new Date().toISOString() }]);
    } catch (err) {
      if (current !== generation.current) return;
      setMessages(messages);
      setInput(draft => draft || prompt);
      setError(err.message || 'Could not generate a response. Try again.');
    } finally {
      if (current === generation.current) {
        busy.current = false;
        setPending(false);
      }
    }
  }

  const empty = !messages.length && !pending && !opening;
  return (
    <section className={'view-fade-in assistant-workspace' + (historyOpen ? ' with-history' : '')} aria-label="Faculty AI Assistant">
      <div className="chat-container assistant-chat">
        <div className="assistant-toolbar">
          <div><strong>{chat?.title || 'New conversation'}</strong><small>Faculty AI Assistant</small></div>
          <div className="assistant-actions">
            <button type="button" className="assistant-action" aria-expanded={historyOpen} aria-controls="faculty-chat-history" onClick={toggleHistory}><History size={16} /> History</button>
            <button type="button" className="assistant-action primary" onClick={newChat}><Plus size={16} /> New chat</button>
          </div>
        </div>
        <div className="chat-messages-scroll" ref={transcript} aria-label="Conversation" aria-busy={opening || pending}>
          {opening ? <p role="status">Opening conversation…</p> : empty ? (
            <div className="assistant-welcome">
              <MessageSquare size={26} aria-hidden="true" />
              <h2>What are you teaching today?</h2>
              <p>Draft a lesson, create practice questions, or plan a class announcement.</p>
              <div className="assistant-suggestions">{suggestions.map(s => (
                <button key={s.label} type="button" className="chat-chip" onClick={() => send(s.prompt)}>{s.label}</button>
              ))}</div>
            </div>
          ) : messages.map((msg, idx) => (
            <div key={idx} className={'chat-bubble ' + msg.sender}>
              <p>{msg.text}</p>
              {msg.time && <span className="chat-time">{new Date(msg.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
            </div>
          ))}
          {pending && <p role="status" className="assistant-thinking">Preparing a response…</p>}
        </div>
        {error && <p role="alert" className="assistant-error">{error}</p>}
        <form className="chat-input-bar" onSubmit={event => { event.preventDefault(); send(input); }}>
          <input ref={composer} type="text" disabled={Boolean(history?.legacyOnly && chat)} placeholder="Ask the faculty assistant…" aria-label="Message the faculty assistant"
            className="chat-input-field" value={input} maxLength={4000} onChange={event => setInput(event.target.value)} />
          <button type="submit" className="chat-send-btn" disabled={pending || opening || deleting || (historyLoading && !history) || Boolean(history?.legacyOnly && chat) || !input.trim()} aria-label="Send message"><Send size={17} /></button>
        </form>
      </div>
      {historyOpen && <aside className="assistant-history" id="faculty-chat-history" aria-label="Chat history">
        <h2><History size={17} /> Chat history</h2>
        {historyError ? <p role="alert">{historyError} <button type="button" onClick={() => { setHistoryLoading(true); setRevision(value => value + 1); }}>Retry</button></p>
          : historyLoading && !history ? <p role="status">Loading saved chats…</p>
            : history?.enabled === false ? <p>Chat history is off. You can turn it on in faculty settings.</p>
              : history?.chats.length ? (
                <ul>{history.chats.map(item => (
                  <li key={item.id} className="assistant-history-item">
                    <button type="button" className="assistant-open-chat" aria-current={chat?.id === item.id ? 'true' : undefined}
                      disabled={pending || opening || deleting} onClick={() => openChat(item.id)}>
                      <strong>{item.title}</strong>
                      {item.updatedAt && <small>{new Date(item.updatedAt).toLocaleDateString()}</small>}
                    </button>
                    {!history.legacyOnly && <button type="button" className="assistant-delete-chat" title="Delete chat"
                      aria-label={'Delete ' + item.title} disabled={pending || opening || deleting} onClick={() => { setDeleteError(''); setConfirmDelete(item); }}>
                      <Trash2 size={16} aria-hidden="true" />
                    </button>}
                  </li>
                ))}</ul>
              ) : <p>No saved chats yet. Send a message to start one.</p>}
        {history?.legacyOnly && <p role="status">This server can show your previous chat, but needs a restart to save or delete separate chats.</p>}
        {confirmDelete && <div className="assistant-confirm-delete" role="group" aria-label="Confirm chat deletion">
          <p>Delete <strong>{confirmDelete.title}</strong>? This cannot be undone.</p>
          {deleteError && <p role="alert">{deleteError}</p>}
          <div className="assistant-actions">
            <button type="button" className="assistant-action" disabled={deleting} onClick={() => setConfirmDelete(null)}>Cancel</button>
            <button type="button" className="assistant-action danger" disabled={deleting || pending || opening} onClick={deleteChat}>
              {deleting ? 'Deleting…' : 'Delete chat'}
            </button>
          </div>
        </div>}
        {history?.enabled && !history.legacyOnly && <small className="assistant-history-note">Keeps up to 16 newly created chats and 24 messages per chat.</small>}
      </aside>}
    </section>
  );
}
