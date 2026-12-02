import AdditionalSections from './AdditionalSections';
import { useState } from 'react';
import { RefreshCw, Upload, X } from 'lucide-react';
import api from '../../services/api';

const LectureCenter = ({
  refreshProcessingQueue,
  refreshingQueue,
  processingTasks,
  courses,
  triggerToast
}) => {
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [retryingId, setRetryingId] = useState(null);
  const [newDocument, setNewDocument] = useState({
    course: '',
    title: '',
    file: null
  });

  const handleUploadDocument = async () => {
    if (!newDocument.course || !newDocument.title || !newDocument.file) {
      triggerToast("Please fill all fields and attach a file.", "error");
      return;
    }
    setIsSubmitting(true);
    try {
      await api.uploadStaticDocument(newDocument.file, newDocument.course, newDocument.title, newDocument.additionalCourses);
      await refreshProcessingQueue();
      triggerToast("Document uploaded successfully to the course library!", "success");
      setIsUploading(false);
      setNewDocument({ course: '', title: '', file: null });
    } catch (err) {
      console.error(err);
      triggerToast("Upload failed: " + err.message, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const retry = async (id) => {
    setRetryingId(id);
    try {
      await api.retryLectureProcessing(id);
      await refreshProcessingQueue();
    } catch (err) {
      triggerToast(err.message, "error");
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <div className="view-fade-in">
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginBottom: '16px' }}>
        <button 
          onClick={refreshProcessingQueue}
          disabled={refreshingQueue}
          style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'white', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
        >
          <RefreshCw className={`h-4 w-4 ${refreshingQueue ? 'animate-spin' : ''}`} /> Sync Center
        </button>
        <button 
          onClick={() => setIsUploading(true)}
          className="faculty-action-btn-styled"
          style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
        >
          <Upload className="h-4 w-4" /> Upload Material
        </button>
      </div>

      <div className="gorgeous-card" style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-muted)' }}>
            AI Pipeline converts recordings into transcripts, summaries, and assessments. Static documents bypass this pipeline.
          </p>
        </div>
      </div>

      <div className="gorgeous-card">
        <div className="fancy-table-container mobile-cards-table">
          <table className="fancy-table" role="table">
            <thead>
              <tr>
                <th>Recorded Topic</th>
                <th>Course</th>
                <th>AI Transcript</th>
                <th>AI Summary Notes</th>
                <th>AI Quiz set</th>
                <th>Date Processed</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {processingTasks.map((task) => (
                <tr key={task.id}>
                  <td data-label="Topic" data-mobile-primary="true">
                    <span style={{ fontWeight: '700' }}>{task.topic}</span>
                    {task.status !== 'Failed' && task.statusMessage && (
                      <p role="status" style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--primary)' }}>
                        {task.statusMessage}
                      </p>
                    )}
                    {task.error && <p role="status" style={{ margin: '4px 0', color: 'var(--danger)' }}>{task.error}</p>}
                  </td>
                  <td data-label="Course">{task.course}</td>
                  <td data-label="Transcript">
                    <span className={`badge-status ${task.transcript === 'Success' ? 'success' : task.transcript.startsWith('Processing') ? 'processing' : 'queue'}`}
                      style={{
                        fontSize: '11px',
                        fontWeight: '700',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        backgroundColor: task.transcript === 'Success' ? '#D1FAE5' : task.transcript.startsWith('Processing') ? '#DBEAFE' : '#F1F5F9',
                        color: task.transcript === 'Success' ? '#059669' : task.transcript.startsWith('Processing') ? '#2563EB' : '#64748B'
                      }}
                    >
                      {task.transcript}
                    </span>
                  </td>
                  <td data-label="Study notes">
                    <span className={`badge-status ${task.summary === 'Success' ? 'success' : task.summary.startsWith('Processing') ? 'processing' : 'queue'}`}
                      style={{
                        fontSize: '11px',
                        fontWeight: '700',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        backgroundColor: task.summary === 'Success' ? '#D1FAE5' : task.summary.startsWith('Processing') ? '#DBEAFE' : '#F1F5F9',
                        color: task.summary === 'Success' ? '#059669' : task.summary.startsWith('Processing') ? '#2563EB' : '#64748B'
                      }}
                    >
                      {task.summary}
                    </span>
                  </td>
                  <td data-label="Quiz">
                    <span className={`badge-status ${task.quiz === 'Success' ? 'success' : task.quiz.startsWith('Processing') ? 'processing' : 'queue'}`}
                      style={{
                        fontSize: '11px',
                        fontWeight: '700',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        backgroundColor: task.quiz === 'Success' ? '#D1FAE5' : task.quiz.startsWith('Processing') ? '#DBEAFE' : '#F1F5F9',
                        color: task.quiz === 'Success' ? '#059669' : task.quiz.startsWith('Processing') ? '#2563EB' : '#64748B'
                      }}
                    >
                      {task.quiz}
                    </span>
                  </td>
                  <td data-label="Processed">{task.date}</td>
                  <td data-label="Action" data-mobile-action="true">
                    {task.canRetry && <button className="btn btn-default" disabled={retryingId !== null} onClick={() => retry(task.id)}>{task.quizOnlyRetry ? 'Retry quiz' : 'Retry'}</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Floating upload document form */}
      {isUploading && (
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
              <h3 style={{ margin: 0, fontWeight: '700', fontSize: '16px' }}>Upload Static Material</h3>
              <button 
                onClick={() => setIsUploading(false)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>Course</label>
                <select 
                  value={newDocument.course}
                  onChange={(e) => setNewDocument({...newDocument, course: e.target.value, additionalCourses: []})}
                  style={{ width: '100%', height: '38px', borderRadius: '6px', border: '1px solid var(--border)', padding: '0 10px', outline: 'none', backgroundColor: 'white' }}
                >
                  <option value="">Select a Course...</option>
                  {(courses || []).map(c => (
                    <option key={c.code} value={c.code}>{c.name} ({c.code})</option>
                  ))}
                </select>
                <AdditionalSections courses={courses} course={newDocument.course} selected={newDocument.additionalCourses}
                  change={additionalCourses => setNewDocument({ ...newDocument, additionalCourses })} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>Material Title</label>
                <input
                  type="text"
                  placeholder="e.g. Syllabus, Notes, References"
                  value={newDocument.title}
                  onChange={(e) => setNewDocument({...newDocument, title: e.target.value})}
                  style={{ width: '100%', height: '38px', borderRadius: '6px', border: '1px solid var(--border)', padding: '0 10px', outline: 'none' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>Document (PDF, DOCX, TXT, or Markdown)</label>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  onChange={(e) => setNewDocument({...newDocument, file: e.target.files[0]})}
                  style={{ width: '100%', borderRadius: '8px', border: '1px dashed var(--border)', padding: '16px', fontSize: '13px', outline: 'none' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                <button 
                  onClick={() => setIsUploading(false)}
                  disabled={isSubmitting}
                  style={{ backgroundColor: '#F1F5F9', border: '1px solid #E2E8F0', padding: '8px 16px', borderRadius: '6px', fontSize: '13px', fontWeight: '600', cursor: 'pointer', color: 'var(--text)' }}
                >
                  Cancel
                </button>
                <button 
                  onClick={handleUploadDocument}
                  disabled={isSubmitting}
                  className="faculty-action-btn-styled"
                >
                  {isSubmitting ? "Uploading..." : "Upload Material"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LectureCenter;
