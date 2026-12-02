import { useState } from 'react';
import { apiRequest } from '../../services/api';
import AcademicClasses from './AcademicClasses';
import { Search, Plus } from 'lucide-react';

const CourseManagement = ({
  students, onEnrolled, triggerToast, courses, users, refreshClasses,
  courseSearch,
  setCourseSearch,
  setShowAddCourseModal,
  filteredCourses,
  setEditingCourse,
  setShowEditCourseModal
}) => {
  const [courseCode, setCourseCode] = useState('');
  const [studentId, setStudentId] = useState('');
  const [saving, setSaving] = useState(false);

  async function enroll(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/student/courses', { method: 'POST', body: JSON.stringify({ courseCode, studentId }) });
      await onEnrolled();
      triggerToast('Student enrolled in ' + courseCode + '.');
      setStudentId('');
    } catch (error) { triggerToast(error.message, 'error'); }
    finally { setSaving(false); }
  }
  return (
    <div className="animate-fade-in">
      <div className="controls-row">
        <div className="search-input-wrapper">
          <Search className="search-icon-inside h-4 w-4" />
          <input 
            type="text" 
            placeholder="Search courses catalog by name, code or faculty..." 
            className="search-input-field"
            value={courseSearch}
            onChange={(e) => setCourseSearch(e.target.value)}
          />
        </div>
        
        <button 
          className="btn-primary-rect" 
          onClick={() => setShowAddCourseModal(true)}
        >
          <Plus className="h-4 w-4" />
          <span>Create Course</span>
        </button>
      </div>

      <AcademicClasses courses={courses} users={users} refresh={refreshClasses} notify={triggerToast} />
      <form onSubmit={enroll} className="controls-row">
        <select className="form-input-text" aria-label="Course for enrollment" required value={courseCode} onChange={e => setCourseCode(e.target.value)}>
          <option value="">Choose course</option>
          {filteredCourses.filter(c => !c.classKey).map(item => <option key={item.code} value={item.code}>{item.code} · {item.name}</option>)}
        </select>
        <select className="form-input-text" aria-label="Student to enroll" required value={studentId} onChange={e => setStudentId(e.target.value)}>
          <option value="">Choose student</option>
          {students.map(item => <option key={item.id} value={item.id}>{item.name} ({item.username})</option>)}
        </select>
        <button className="btn-primary-rect" disabled={saving || !studentId || !courseCode}>Enroll student</button>
      </form>
      <div className="premium-table-container mobile-cards-table">
        <table className="premium-table" role="table">
          <thead>
            <tr>
              <th>Course Code</th>
              <th>Course Name</th>
              <th>Curriculum Category</th>
              <th>Faculty Assigned</th>
              <th>Students Enrolled</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredCourses.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
                  No matching courses configured.
                </td>
              </tr>
            ) : (
              filteredCourses.map((c) => (
                <tr key={c.code}>
                  <td data-label="Course code"><strong style={{ color: 'var(--primary)' }}>{c.code}</strong></td>
                  <td data-label="Course name" data-mobile-primary="true"><strong style={{ color: 'var(--text)' }}>{c.name}</strong></td>
                  <td data-label="Category">
                    <span style={{ fontSize: '12px', fontWeight: 'bold', padding: '2px 8px', borderRadius: '4px', backgroundColor: '#F1F5F9', color: '#475569' }}>
                      {c.category}
                    </span>
                  </td>
                  <td data-label="Faculty">{c.instructor || 'Unassigned'}</td>
                  <td data-label="Enrolled">
                    <strong style={{ color: '#0F172A' }}>{c.enrolledCount ?? 0}</strong> students
                  </td>
                  <td data-label="Actions" data-mobile-action="true" style={{ textAlign: 'right' }}>
                    {c.classKey ? <span>Assign via User Management</span> : <button 
                      className="btn-action-small"
                      onClick={() => {
                        setEditingCourse(c);
                        setShowEditCourseModal(true);
                      }}
                    >
                      Manage Course
                    </button>}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default CourseManagement;
