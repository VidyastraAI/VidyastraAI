import AdditionalSections from './AdditionalSections';
import { useState } from 'react';
import { X, Plus } from 'lucide-react';
import api from '../../services/api';

const deadlineLabels = { overdue: 'Overdue', late: 'Submitted late', 'on-time': 'Submitted on time', unknown: 'Timing unavailable' };

function FeedbackDraft({ assignment, apply }) {
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  async function generate() {
    setBusy(true);
    setError('');
    try {
      const prompt = ['Draft short constructive feedback on the student submission below. Identify a strength and an improvement. Leave grading to the instructor.',
        'Task: ' + assignment.assignment, 'Instructions: ' + (assignment.description || ''), 'Student submission: ' + assignment.submission].join('\n');
      const result = await api.askFacultyCopilot(prompt.slice(0, 4000));
      setDraft(result.answer);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <div>
    <button type="button" className="faculty-action-btn-styled" onClick={generate} disabled={busy}>{busy ? 'Drafting…' : 'Draft feedback'}</button>
    {error && <p role="alert">{error}</p>}
    {draft && <><p>{draft}</p><button type="button" onClick={() => { apply(draft); setDraft(''); }}>Use draft</button></>}
  </div>;
}

const AssignmentAssess = ({
  assignments,
  courses,
  activeGradeAssignment,
  setActiveGradeAssignment,
  gradingScore,
  setGradingScore,
  gradingFeedback,
  setGradingFeedback,
  autoGrader, refreshAssignments, submitGradeAction,
  triggerToast
}) => {
  const [courseFilter, setCourseFilter] = useState('');
  const visibleAssignments = assignments.filter(a => !courseFilter || a.course === courseFilter);
  const [isCreating, setIsCreating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newAssignment, setNewAssignment] = useState({
    course: '',
    title: '',
    description: '',
    dueDate: ''
  });

  const handleCreateAssignment = async () => {
    if (!newAssignment.course || !newAssignment.title || !newAssignment.dueDate) {
      triggerToast("Please fill in course, title, and due date.", "error");
      return;
    }
    setIsSubmitting(true);
    try {
      await api.createAssignment(newAssignment.course, newAssignment.title, newAssignment.description, new Date(newAssignment.dueDate).toISOString(), newAssignment.additionalCourses);
      triggerToast("Assignment successfully pushed to enrolled students!", "success");
      setIsCreating(false);
      setNewAssignment({ course: '', title: '', description: '', dueDate: '' });
      await refreshAssignments().catch(err => triggerToast(err.message, "error"));
    } catch (err) {
      console.error(err);
      triggerToast("Failed to create assignment: " + err.message, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="view-fade-in">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, marginBottom: '16px' }}>
        <select className="form-control" aria-label="Filter submissions by course and section" value={courseFilter} onChange={e => setCourseFilter(e.target.value)}>
          <option value="">All courses and sections</option>
          {courses.map(c => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}
        </select>
        <button 
          onClick={() => setIsCreating(true)}
          className="faculty-action-btn-styled"
          style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
        >
          <Plus className="h-4 w-4" /> Create Task/Assignment
        </button>
      </div>

      <div className="gorgeous-card">
        <div className="fancy-table-container mobile-cards-table">
          <table className="fancy-table" role="table">
            <thead>
              <tr>
                <th>Student Name</th>
                <th>Assignment Title</th>
                <th>Course / section</th>
                <th>Submitted Date</th>
                <th>Grading standing</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {!visibleAssignments.length && <tr><td colSpan={6}>No assignments for this selection.</td></tr>}
              {visibleAssignments.map((ass) => (
                <tr key={ass.id}>
                  <td data-label="Student">
                    <span style={{ fontWeight: '700' }}>{ass.student}</span>
                  </td>
                  <td data-label="Assignment" data-mobile-primary="true">{ass.assignment}</td>
                  <td data-label="Course / section">{ass.course}</td>
                  <td data-label="Submitted">
                    {ass.date}
                    {deadlineLabels[ass.deadlineStatus] && <div style={{ marginTop: 4, fontSize: 12 }}>{deadlineLabels[ass.deadlineStatus]}</div>}
                  </td>
                  <td data-label="Grading status">
                    <span className={`badge-status ${ass.status === 'Graded' ? 'success' : 'queue'}`}
                      style={{
                        fontSize: '11px',
                        fontWeight: '700',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        backgroundColor: ass.status === 'Graded' ? '#D1FAE5' : '#FEE2E2',
                        color: ass.status === 'Graded' ? '#059669' : '#EF4444'
                      }}
                    >
                      {ass.status === 'Graded' ? `Graded (${ass.grade})` : ass.status}
                    </span>
                  </td>
                  <td data-label="Action" data-mobile-action="true">
                    {ass.status === 'Pending review' ? (
                      <button 
                        onClick={() => setActiveGradeAssignment(ass)}
                        className="faculty-action-btn-styled"
                      >
                        Review & Grade
                      </button>
                    ) : (
                      <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: '600' }}>{ass.status === 'Graded' ? 'Evaluated' : 'Awaiting submission'}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Floating evaluation form */}
      {activeGradeAssignment && (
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
              <h3 style={{ margin: 0, fontWeight: '700', fontSize: '16px' }}>Evaluate: {activeGradeAssignment.student}</h3>
              <button 
                onClick={() => setActiveGradeAssignment(null)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block' }}>ASSIGNMENT TASK</span>
                <span style={{ fontSize: '13px', fontWeight: '700' }}>{activeGradeAssignment.assignment}</span>
                <p>{activeGradeAssignment.description}</p>
                {deadlineLabels[activeGradeAssignment.deadlineStatus] && <p>{deadlineLabels[activeGradeAssignment.deadlineStatus]}</p>}
                <p style={{ whiteSpace: 'pre-wrap' }}>{activeGradeAssignment.submission || 'No submission text recorded.'}</p>
              </div>

              {autoGrader && activeGradeAssignment.submission && <FeedbackDraft key={activeGradeAssignment.id} assignment={activeGradeAssignment} apply={setGradingFeedback} />}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>Score Gained (Max: 50)</label>
                <input
                  type="number"
                  placeholder="e.g. 45"
                  value={gradingScore}
                  onChange={(e) => setGradingScore(e.target.value)}
                  style={{ width: '100%', height: '38px', borderRadius: '6px', border: '1px solid var(--border)', padding: '0 10px', outline: 'none' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>Feedback & Remarks</label>
                <textarea
                  rows={3}
                  placeholder="Provide descriptive feedback notes..."
                  value={gradingFeedback}
                  onChange={(e) => setGradingFeedback(e.target.value)}
                  style={{ width: '100%', borderRadius: '8px', border: '1px solid var(--border)', padding: '10px', fontSize: '13px', outline: 'none', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button 
                  onClick={() => setActiveGradeAssignment(null)}
                  style={{ backgroundColor: '#F1F5F9', border: '1px solid #E2E8F0', padding: '8px 16px', borderRadius: '6px', fontSize: '13px', fontWeight: '600', cursor: 'pointer', color: 'var(--text)' }}
                >
                  Cancel
                </button>
                <button 
                  onClick={submitGradeAction}
                  className="faculty-action-btn-styled"
                >
                  Save Grade
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating create assignment form */}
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
              <h3 style={{ margin: 0, fontWeight: '700', fontSize: '16px' }}>Create New Assignment</h3>
              <button 
                onClick={() => setIsCreating(false)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>Course</label>
                <select 
                  value={newAssignment.course}
                  onChange={(e) => setNewAssignment({...newAssignment, course: e.target.value, additionalCourses: []})}
                  style={{ width: '100%', height: '38px', borderRadius: '6px', border: '1px solid var(--border)', padding: '0 10px', outline: 'none', backgroundColor: 'white' }}
                >
                  <option value="">Select a Course...</option>
                  {(courses || []).map(c => (
                    <option key={c.code} value={c.code}>{c.name} ({c.code})</option>
                  ))}
                </select>
                <AdditionalSections courses={courses} course={newAssignment.course} selected={newAssignment.additionalCourses}
                  change={additionalCourses => setNewAssignment({ ...newAssignment, additionalCourses })} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>Assignment Title</label>
                <input
                  type="text"
                  placeholder="e.g. Midterm Essay"
                  value={newAssignment.title}
                  onChange={(e) => setNewAssignment({...newAssignment, title: e.target.value})}
                  style={{ width: '100%', height: '38px', borderRadius: '6px', border: '1px solid var(--border)', padding: '0 10px', outline: 'none' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>Description / Prompt</label>
                <textarea
                  rows={3}
                  placeholder="Provide instructions for the students..."
                  value={newAssignment.description}
                  onChange={(e) => setNewAssignment({...newAssignment, description: e.target.value})}
                  style={{ width: '100%', borderRadius: '8px', border: '1px solid var(--border)', padding: '10px', fontSize: '13px', outline: 'none', resize: 'vertical' }}
                />
              </div>

              <div>
                <label htmlFor="faculty-assignment-deadline" style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>Due Date &amp; Time (local)</label>
                <input
                  id="faculty-assignment-deadline" type="datetime-local"
                  value={newAssignment.dueDate}
                  onChange={(e) => setNewAssignment({...newAssignment, dueDate: e.target.value})}
                  style={{ width: '100%', height: '38px', borderRadius: '6px', border: '1px solid var(--border)', padding: '0 10px', outline: 'none' }}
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
                  onClick={handleCreateAssignment}
                  disabled={isSubmitting}
                  className="faculty-action-btn-styled"
                >
                  {isSubmitting ? "Pushing..." : "Push to Students"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AssignmentAssess;
