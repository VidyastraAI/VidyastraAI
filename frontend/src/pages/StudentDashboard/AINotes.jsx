import { useEffect, useState } from 'react';
import { Sparkles, Download } from 'lucide-react';
import api from '../../services/api';
import StudyNoteContent from './StudyNoteContent';

const AINotes = ({
  notes,
  expandedNoteId,
  setExpandedNoteId,
  handleDownloadNote,
  lectures = [],
  selectedLectureId = '',
  setSelectedLectureId
}) => {
  const activeId = selectedLectureId || lectures[0]?.id || '';
  const [materials, setMaterials] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!activeId) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      setMaterials(null);
      try {
        const data = await api.getAIMaterials(activeId);
        if (!cancelled) setMaterials(data);
      } catch (err) {
        if (!cancelled) setError(err.message || 'Could not load lecture materials.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeId]);

  const activeLecture = lectures.find(l => l.id === activeId);

  const downloadGeneratedNotes = () => {
    if (!materials?.notes) return;
    const title = activeLecture?.topic || 'Lecture';
    const file = new Blob([`# ${title}\n\n${materials.notes}\n`], { type: 'text/markdown' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_ai_notes.md`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="view-fade-in">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        {lectures.length > 0 && (
          <div className="gorgeous-card" style={{ padding: '20px' }}>
            <label htmlFor="study-lecture" style={{ fontWeight: 700, display: 'block', marginBottom: '8px' }}>
              Processed Lecture Study Materials
            </label>
            <select
              id="study-lecture"
              className="form-control"
              value={activeId}
              onChange={(event) => {
                if (setSelectedLectureId) setSelectedLectureId(event.target.value);
              }}
              disabled={loading}
            >
              {lectures.map(lecture => (
                <option key={lecture.id} value={lecture.id}>{lecture.subject} · {lecture.topic}</option>
              ))}
            </select>

            {loading && <p role="status" style={{ marginTop: '12px' }}>Loading AI-generated notes and slide OCR…</p>}
            {error && <p role="alert" style={{ marginTop: '12px', color: 'var(--danger)' }}>{error}</p>}

            {materials && (
              <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {materials.notes && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--primary)', fontWeight: 700, fontSize: '14px' }}>
                        <Sparkles className="h-4 w-4" /> Automatic Lecture Notes
                      </div>
                      <button
                        type="button"
                        onClick={downloadGeneratedNotes}
                        className="btn-join-class"
                        style={{ padding: '7px 14px', fontSize: '12px' }}
                      >
                        <Download className="h-4 w-4" /> Download AI Notes
                      </button>
                    </div>
                    <StudyNoteContent value={materials.notes} />
                  </div>
                )}

                {Array.isArray(materials.ocr) && materials.ocr.length > 0 && (
                  <details>
                    <summary style={{ cursor: 'pointer', fontWeight: 700, color: 'var(--primary)' }}>
                      Slide OCR & Visual Analysis ({materials.ocr.length} keyframes)
                    </summary>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                      {materials.ocr.map((frame, index) => (
                        <div key={index} style={{ backgroundColor: '#F8FAFC', border: '1px solid var(--border)', borderRadius: '8px', padding: '12px', fontSize: '13px' }}>
                          <strong>{frame.image} ({frame.content_type})</strong>
                          {frame.ocr_text && <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}><strong>OCR:</strong> {frame.ocr_text}</p>}
                          {frame.analysis && <p style={{ margin: '4px 0 0', color: '#475569' }}><strong>Summary:</strong> {frame.analysis}</p>}
                        </div>
                      ))}
                    </div>
                  </details>
                )}

                {materials.transcript && (
                  <details>
                    <summary style={{ cursor: 'pointer', fontWeight: 700, color: 'var(--primary)' }}>
                      Lecture Spoken Transcript
                    </summary>
                    <p style={{ whiteSpace: 'pre-wrap', backgroundColor: '#F8FAFC', padding: '12px', borderRadius: '8px', fontSize: '13px', marginTop: '8px' }}>
                      {materials.transcript}
                    </p>
                  </details>
                )}

                {[['quiz', 'Practice quiz'], ['assignment', 'Assignment']].map(([key, label]) => (
                  materials[key] && (
                    <details key={key}>
                      <summary style={{ cursor: 'pointer', fontWeight: 700, color: 'var(--primary)' }}>{label}</summary>
                      <p style={{ whiteSpace: 'pre-wrap', marginTop: '8px', backgroundColor: '#F8FAFC', padding: '12px', borderRadius: '8px', fontSize: '13px' }}>
                        {materials[key]}
                      </p>
                    </details>
                  )
                ))}

                {Array.isArray(materials.flashcards) && materials.flashcards.length > 0 && (
                  <details>
                    <summary style={{ cursor: 'pointer', fontWeight: 700, color: 'var(--primary)' }}>
                      Flashcards ({materials.flashcards.length})
                    </summary>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
                      {materials.flashcards.map((card, index) => (
                        <details key={index} style={{ backgroundColor: '#F8FAFC', padding: '8px 12px', borderRadius: '6px' }}>
                          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{card.front}</summary>
                          <p style={{ margin: '6px 0 0' }}>{card.back}</p>
                        </details>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            )}
          </div>
        )}

        {!lectures.length && !notes.length && (
          <p>No notes or processed lecture materials are available yet.</p>
        )}

        {notes.map((note) => (
          <div key={note.id} className="gorgeous-card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ backgroundColor: '#EEF2FF', color: 'var(--primary)', fontWeight: '700', fontSize: '11px', padding: '2px 8px', borderRadius: '4px' }}>
                    {note.subject}
                  </span>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Generated: {note.date}</span>
                </div>
                <h3 style={{ fontSize: '16px', fontWeight: '700', margin: '8px 0 6px 0', color: 'var(--text)' }}>
                  {note.title}
                </h3>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {note.tags.map(t => (
                    <span key={t} style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '600' }}>{t}</span>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  onClick={() => setExpandedNoteId(expandedNoteId === note.id ? null : note.id)}
                  style={{ backgroundColor: '#F1F5F9', border: '1px solid #E2E8F0', padding: '8px 14px', borderRadius: '6px', fontSize: '12px', fontWeight: '600', cursor: 'pointer', color: 'var(--text)' }}
                >
                  {expandedNoteId === note.id ? 'Hide Summary' : 'View AI Summary ✦'}
                </button>
                <button
                  onClick={() => handleDownloadNote(note)}
                  className="btn-join-class"
                  style={{ padding: '8px 14px' }}
                >
                  <Download className="h-4 w-4" /> Download notes
                </button>
              </div>
            </div>

            {expandedNoteId === note.id && (
              <div className="note-summary-expandable">
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--primary)', fontWeight: '700', fontSize: '12px', marginBottom: '8px' }}>
                  <Sparkles className="h-4 w-4" /> AI Generated Summary
                </div>
                <p style={{ margin: 0, lineHeight: '1.6' }}>{note.summary}</p>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default AINotes;
