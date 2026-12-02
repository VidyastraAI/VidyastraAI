import { useState } from 'react';
import { Send, Plus, X } from 'lucide-react';
import api from '../../services/api';

const MessagesAnnounce = ({
  refreshInbox, chatThreads,
  courses,
  activeMessageThread,
  setActiveMessageThread,
  messageReplyText,
  setMessageReplyText,
  sendFacultyMessageReply,
  triggerToast
}) => {
  const [isCreating, setIsCreating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newAnnouncement, setNewAnnouncement] = useState({
    courseCode: '',
    title: '',
    content: ''
  });

  const handleCreateAnnouncement = async () => {
    if (!newAnnouncement.courseCode || !newAnnouncement.title || !newAnnouncement.content) {
      triggerToast("Please fill in course, title, and content.", "error");
      return;
    }
    setIsSubmitting(true);
    try {
      await api.createAnnouncement(newAnnouncement.title, newAnnouncement.content, newAnnouncement.courseCode);
      triggerToast("Announcement successfully broadcasted to course students!", "success");
      setIsCreating(false);
      setNewAnnouncement({ courseCode: '', title: '', content: '' });
    } catch (err) {
      console.error(err);
      triggerToast("Failed to create announcement: " + err.message, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="view-fade-in">
      <div className="mobile-message-tools" style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '16px' }}>
        <button type="button" className="faculty-action-btn-styled" onClick={() => refreshInbox().catch(err => triggerToast(err.message, 'error'))}>Refresh inbox</button>
        <button 
          onClick={() => setIsCreating(true)}
          className="faculty-action-btn-styled"
          style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
        >
          <Plus className="h-4 w-4" /> Broadcast Announcement
        </button>
      </div>

      <div className="messages-split-view" data-open-thread={Boolean(activeMessageThread)}>
        {/* Message threads list */}
        <div className="thread-sidebar">
          {!chatThreads.length && <p>No student messages yet.</p>}
          {chatThreads.map((thread) => (
            <div 
              key={thread.id}
              className={`thread-item-wrapper ${activeMessageThread === thread.id ? 'active' : ''}`}
              onClick={() => setActiveMessageThread(thread.id)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '700' }}>{thread.studentName}</h4>
                {thread.unread && (
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#EF4444' }} />
                )}
              </div>
              <p style={{ margin: '4px 0 0 0', fontSize: '12px', fontWeight: '600', color: 'var(--text)' }}>
                {thread.subject}
              </p>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginTop: '6px' }}>
                {thread.messages.at(-1)?.time}
              </span>
            </div>
          ))}
        </div>

        {/* Active Message chat thread */}
        <div className="active-thread-chat">
          <button type="button" className="mobile-thread-back panel-button" onClick={() => setActiveMessageThread(null)}>Back to messages</button>
          {(() => {
            const activeThread = chatThreads.find(t => t.id === activeMessageThread);
            if (!activeThread) return null;
            return (
              <>
                <div className="active-thread-body-scroll">
                  {activeThread.messages.map((m, idx) => (
                    <div key={idx} className={`chat-bubble ${m.sender === 'teacher' ? 'user' : 'ai'}`}>
                      <p style={{ margin: 0 }}>{m.text}</p>
                      <span className="chat-time">{m.time}</span>
                    </div>
                  ))}
                </div>

                <div className="chat-input-bar">
                  <input
                    type="text"
                    placeholder="Type reply message to student..."
                    value={messageReplyText}
                    onChange={(e) => setMessageReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') sendFacultyMessageReply();
                    }}
                    className="chat-input-field"
                  />
                  <button 
                    onClick={sendFacultyMessageReply}
                    className="chat-send-btn"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </div>
              </>
            );
          })()}
        </div>
      </div>

      {/* Floating create announcement form */}
      {isCreating && (
        <div className="mobile-scroll-dialog" style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.4)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 2000
        }}>
          <div className="gorgeous-card" style={{ width: '100%', maxWidth: '500px', backgroundColor: 'white' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '12px', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontWeight: '700', fontSize: '16px' }}>Broadcast Announcement</h3>
              <button 
                onClick={() => setIsCreating(false)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>Target Course</label>
                <select 
                  value={newAnnouncement.courseCode}
                  onChange={(e) => setNewAnnouncement({...newAnnouncement, courseCode: e.target.value})}
                  style={{ width: '100%', height: '38px', borderRadius: '6px', border: '1px solid var(--border)', padding: '0 10px', outline: 'none', backgroundColor: 'white' }}
                >
                  <option value="">Select a Course...</option>
                  {(courses || []).map(c => (
                    <option key={c.code} value={c.code}>{c.name} ({c.code})</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>Announcement Title</label>
                <input
                  type="text"
                  placeholder="e.g. Guest Lecture Tomorrow"
                  value={newAnnouncement.title}
                  onChange={(e) => setNewAnnouncement({...newAnnouncement, title: e.target.value})}
                  style={{ width: '100%', height: '38px', borderRadius: '6px', border: '1px solid var(--border)', padding: '0 10px', outline: 'none' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>Message Body</label>
                <textarea
                  rows={4}
                  placeholder="Write your announcement to the class..."
                  value={newAnnouncement.content}
                  onChange={(e) => setNewAnnouncement({...newAnnouncement, content: e.target.value})}
                  style={{ width: '100%', borderRadius: '8px', border: '1px solid var(--border)', padding: '10px', fontSize: '13px', outline: 'none', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                <button 
                  onClick={() => setIsCreating(false)}
                  disabled={isSubmitting}
                  style={{ backgroundColor: '#F1F5F9', border: '1px solid #E2E8F0', padding: '8px 16px', borderRadius: '6px', fontSize: '13px', fontWeight: '600', cursor: 'pointer', color: 'var(--text)' }}
                >
                  Cancel
                </button>
                <button 
                  onClick={handleCreateAnnouncement}
                  disabled={isSubmitting}
                  className="faculty-action-btn-styled"
                >
                  {isSubmitting ? "Sending..." : "Send Announcement"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MessagesAnnounce;
