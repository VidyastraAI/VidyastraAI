import { Send } from 'lucide-react';

const AITutor = ({
  chatMessages,
  aiTyping,
  loadingChat,
  chatError,
  chatBottomRef,
  tutorSuggestions,
  chatInput,
  setChatInput,
  handleSendChatMessage,
  lectures,
  lectureId,
  setLectureId
}) => {
  return (
    <div className="view-fade-in">
      <div className="chat-container">
        <div className="form-group" style={{ margin: '12px' }}>
          <label htmlFor="tutor-lecture">Answer using</label>
          <select id="tutor-lecture" className="form-control" value={lectureId} disabled={aiTyping}
            onChange={event => setLectureId(event.target.value)}>
            <option value="">General knowledge</option>
            {lectures.map(lecture => (
              <option key={lecture.id} value={lecture.id}>{lecture.subject} · {lecture.topic}</option>
            ))}
          </select>
        </div>
        {/* Messages panel */}
        <div className="chat-messages-scroll">
          {loadingChat ? <p role="status">Loading conversation…</p> : !chatMessages.length && !aiTyping && <p>Ask a study question or choose a processed lecture for context.</p>}
          {chatMessages.map((msg, idx) => (
            <div key={idx} className={`chat-bubble ${msg.sender}`}>
              <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{msg.text}</p>
              <span className="chat-time">{msg.time}</span>
            </div>
          ))}
          
          {aiTyping && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div className="typing-dots" aria-hidden="true">
                <div className="typing-dot" />
                <div className="typing-dot" />
                <div className="typing-dot" />
              </div>
              <p role="status" style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>
                Thinking…
              </p>
            </div>
          )}
          <div ref={chatBottomRef} />
        </div>
        {chatError && <p role="alert" style={{ margin: '8px 12px', color: 'var(--danger)' }}>{chatError}</p>}

        {/* Suggestion Chips */}
        <div className="chat-chips-container">
          {tutorSuggestions.map((s, idx) => (
            <button 
              key={idx} 
              className="chat-chip"
              disabled={aiTyping || loadingChat}
              onClick={() => handleSendChatMessage(s.label)}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* Send chat block */}
        <div className="chat-input-bar">
          <input
            type="text"
            placeholder="Ask a question"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSendChatMessage(chatInput);
            }}
            className="chat-input-field"
          />
          <button 
            onClick={() => handleSendChatMessage(chatInput)}
            disabled={aiTyping || loadingChat || !chatInput.trim()}
            aria-label="Send question"
            className="chat-send-btn"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default AITutor;
