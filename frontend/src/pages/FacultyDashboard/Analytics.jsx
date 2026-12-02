import { useEffect, useState } from 'react';
import { Activity, BookOpen, ClipboardList, Film, RefreshCw, Users } from 'lucide-react';
import api from '../../services/api';
import '../dashboard-panels.css';

export default function Analytics() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    api.getFacultyAnalytics({ signal: controller.signal }).then(result => setData(result.data))
      .catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision]);
  const all = data?.courses || [];
  const course = all.find(row => row.code === selected);
  const rows = course ? [course] : all;
  const sum = key => rows.reduce((n, row) => n + row[key], 0);
  const pct = course ? course.attendance : data?.averageAttendance;
  const count = course ? course.attendanceRecords : data?.attendanceRecords;
  const stats = [
    [Users, 'Enrolled students', course ? course.students : data?.totalStudents, course ? course.code : (data?.totalCourses ?? 0) + ' assigned courses'],
    [Activity, 'Average attendance', pct == null ? '—' : pct + '%', count ? 'Based on ' + count + (count === 1 ? ' student' : ' students') : 'No attendance recorded'],
    [ClipboardList, 'Awaiting grading', sum('submitted'), 'Submitted assignments'],
    [Film, 'Published recordings', sum('recordings'), 'Available to students']
  ];
  return <section className="panel-stack" aria-label="Teaching analytics">
    <div className="panel-tools">
      <label className="panel-select">Course <select aria-label="Filter by course" value={course?.code || ''} onChange={e => setSelected(e.target.value)}>
        <option value="">All my courses</option>{all.map(c => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}
      </select></label>
      <button className="panel-button" type="button" disabled={loading} onClick={() => { setLoading(true); setError(''); setRevision(v => v + 1); }}><RefreshCw size={15}/>{loading ? 'Loading…' : 'Refresh'}</button>
    </div>
    {error && <p className="panel-alert" role="alert">{error}</p>}
    {data && <>
      <div className="teaching-stats">{stats.map(([Icon, label, value, hint]) => <article className="gorgeous-card teaching-stat" key={label}>
        <div className="panel-stat-label"><Icon size={17}/>{label}</div><strong>{value}</strong><small>{hint}</small>
      </article>)}</div>
      <div className="gorgeous-card"><h2 className="panel-heading"><BookOpen/>Course performance</h2>
        {rows.length ? <div className="panel-table-scroll"><table className="panel-table">
          <thead><tr><th scope="col">Course</th><th scope="col">Students</th><th scope="col">Course attendance</th><th scope="col">Awaiting submission</th><th scope="col">To grade</th><th scope="col">Graded</th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.code}><th scope="row"><strong>{row.name}</strong><small>{row.code}</small></th><td data-label="Students">{row.students}</td>
            <td data-label="Attendance">{row.attendance == null ? 'No course record' : <div className="attendance-result"><meter min={0} max={100} value={row.attendance} aria-label={row.code + ' attendance'}/><span>{row.attendance}%</span></div>}</td>
            <td data-label="Awaiting submission">{row.pending}</td><td data-label="To grade">{row.submitted}</td><td data-label="Graded">{row.reviewed}</td></tr>)}</tbody>
        </table></div> : <p className="panel-muted">Course performance will appear when a course is assigned to your account.</p>}
      </div>
      {!course && <p className="panel-muted">Completed processing jobs in your courses: {data.completedLectures}.</p>}
    </>}
  </section>;
}
