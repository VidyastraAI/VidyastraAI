import { useEffect, useState } from 'react';
import { apiRequest } from '../../services/api';

export default function CourseMessages({ courses }) {
  const [threads, setThreads] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [course, setCourse] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const selected = threads.find(thread => thread._id === selectedId);

  useEffect(() => {
    let active = true;
    apiRequest('/faculty/messages').then(data => { if (active) setThreads(data); })
      .catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [reload]);

  async function send(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    const endpoint = selected ? '/faculty/messages/' + selected._id + '/reply' : '/faculty/messages';
    const body = selected ? { text: message } : { courseCode: course, subject, text: message };
    try {
      const thread = await apiRequest(endpoint, { method: 'POST', body: JSON.stringify(body) });
      setThreads(previous => [thread, ...previous.filter(item => item._id !== thread._id)]);
      setSelectedId(thread._id);
      setMessage('');
      setSubject('');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <section className="gorgeous-card" style={{ marginTop: 20 }}>
    <h3>Course messages</h3>
    <label>Conversation
      <select className="form-control" value={selectedId} disabled={busy} onChange={event => { setSelectedId(event.target.value); setMessage(''); }}>
        <option value="">New message to an instructor</option>
        {threads.map(thread => <option key={thread._id} value={thread._id}>{thread.courseCode} · {thread.subject}</option>)}
      </select>
    </label>
    <button type="button" className="btn btn-link" onClick={() => { setError(''); setReload(value => value + 1); }}>Refresh inbox</button>
    {selected && <ul>{selected.messages.map(turn => <li key={turn._id}>
      <strong>{turn.sender === 'faculty' ? 'Instructor' : 'You'}</strong> {turn.text}
    </li>)}</ul>}
    <form onSubmit={send}>
      {!selected && <>
        <label>Course<select className="form-control" required value={course} onChange={event => setCourse(event.target.value)}>
          <option value="">Choose a course</option>
          {courses.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}
        </select></label>
        <label>Subject<input className="form-control" required maxLength={160} value={subject} onChange={event => setSubject(event.target.value)} /></label>
      </>}
      <label style={{ display: 'block' }}>Message<textarea className="form-control" required maxLength={4000} value={message}
        onChange={event => setMessage(event.target.value)} /></label>
      {error && <p role="alert">{error}</p>}
      <button className="btn-join-class" disabled={busy || !message.trim() || (!selected && (!course || !subject.trim()))}>
        {busy ? 'Sending…' : selected ? 'Send reply' : 'Send message'}
      </button>
    </form>
  </section>;
}
