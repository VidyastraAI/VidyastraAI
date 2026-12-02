
import { useState } from 'react';
import { apiRequest } from '../../services/api';

const StudentManagement = ({
  studentSearch,
  setStudentSearch,
  students, onRosterChange, triggerToast
}) => {
  const [edit, setEdit] = useState(null);
  const [saving, setSaving] = useState(false);
  const [courseFilter, setCourseFilter] = useState('');
  const codes = [...new Set(students.flatMap(s => (s.courses || []).map(c => c.code)))].sort();
  const roster = students.filter(s => s.name.toLowerCase().includes(studentSearch.toLowerCase()) ||
    (s.rollNo || '').includes(studentSearch)).flatMap(s => {
    if (!courseFilter) return [s];
    const enrollment = s.courses?.find(c => c.code === courseFilter);
    return enrollment ? [{ ...s, courses: [enrollment], attendance: enrollment.attendance, progress: enrollment.progress }] : [];
  });
  async function save(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/faculty/students/' + edit.id, { method: 'PUT', body: JSON.stringify({
        courseCode: edit.courseCode, attendance: Number(edit.attendance)
      }) });
      await onRosterChange();
      setEdit(null);
      triggerToast('Attendance saved.');
    } catch (err) { triggerToast(err.message, 'error'); }
    finally { setSaving(false); }
  }
  return (
    <div className="view-fade-in">
      <div className="gorgeous-card" style={{ marginBottom: '24px', padding: '16px 20px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontWeight: '700', fontSize: '15px' }}>Student Performance Dashboard</h3>
          <select className="form-control" aria-label="Filter roster by course and section" value={courseFilter}
            onChange={e => { setCourseFilter(e.target.value); setEdit(null); }}>
            <option value="">All courses and sections</option>
            {codes.map(code => <option key={code}>{code}</option>)}
          </select>
          <input
            type="text"
            placeholder="Search students..."
            value={studentSearch}
            onChange={(e) => setStudentSearch(e.target.value)}
            style={{
              height: '36px',
              borderRadius: '8px',
              border: '1px solid var(--border)',
              padding: '0 12px',
              fontSize: '13px',
              outline: 'none',
              width: '260px'
            }}
          />
        </div>
      </div>

      {edit && <form className="gorgeous-card" onSubmit={save}>
        <h3>Attendance for {edit.name}</h3>
        <label>Course <select value={edit.courseCode} onChange={event => {
          const selected = edit.courses.find(c => c.code === event.target.value);
          setEdit({ ...edit, courseCode: selected.code, attendance: selected.attendance ?? '' });
        }}>{edit.courses.map(c => <option key={c.code}>{c.code}</option>)}</select></label>{' '}
        <label>Attendance (%) <input type="number" required min="0" max="100" step="any" value={edit.attendance}
          onChange={event => setEdit({ ...edit, attendance: event.target.value })}/></label>{' '}
        <button disabled={saving} className="faculty-action-btn-styled">Save</button>{' '}
        <button type="button" disabled={saving} onClick={() => setEdit(null)}>Cancel</button>
      </form>}
      <div className="gorgeous-card">
        <div className="fancy-table-container mobile-cards-table">
          <table className="fancy-table" role="table">
            <thead>
              <tr>
                <th>Roll Number</th>
                <th>Student Name</th>
                <th>Attendance Rate</th>
                <th>Syllabus Completion</th>
                <th>Academic Standing</th>
              </tr>
            </thead>
            <tbody>
              {!roster.length && <tr><td colSpan={5}>No students match this selection.</td></tr>}
              {roster.map((std) => (
                  <tr key={std.id || std.rollNo}>
                    <td data-label="Roll number">{std.rollNo}</td>
                    <td data-label="Student" data-mobile-primary="true">
                      <span style={{ fontWeight: '700' }}>{std.name}</span>
                    </td>
                    <td data-label="Attendance">{std.attendance == null ? "No record" : std.attendance + "%"}{' '}
                      {std.courses?.length > 0 && <button type="button" onClick={() => setEdit({
                        id: std.id, name: std.name, courses: std.courses, courseCode: std.courses[0].code,
                        attendance: std.courses[0].attendance ?? ''
                      })}>Edit</button>}</td>
                    <td data-label="Completion">{std.progress}%</td>
                    <td data-label="Standing">
                      <span style={{
                        fontSize: '11px',
                        fontWeight: '700',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        backgroundColor: std.status === 'Active' ? '#D1FAE5' : '#FEE2E2',
                        color: std.status === 'Active' ? '#059669' : '#EF4444'
                      }}>
                        {std.status}
                      </span>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default StudentManagement;
