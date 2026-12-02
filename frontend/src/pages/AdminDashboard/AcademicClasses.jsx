import { useState } from 'react';
import { apiRequest } from '../../services/api';
import './AcademicClasses.css';

function classesFrom(courses) {
  const classes = new Map();
  for (const course of courses) {
    if (!course.classKey) continue;
    if (!classes.has(course.classKey)) classes.set(course.classKey, { ...course, subjects: [] });
    classes.get(course.classKey).subjects.push(course);
  }
  return [...classes.values()].sort((a, b) => a.classKey.localeCompare(b.classKey, undefined, { numeric: true }));
}

function label(c) {
  return [c.department, 'Semester ' + c.semester, 'Section ' + c.section, c.academicTerm].join(' · ');
}

function toggle(values, value) {
  return values.includes(value) ? values.filter(v => v !== value) : [...values, value];
}

export function AcademicPlacement({ user, setUser, courses }) {
  const classes = classesFrom(courses);
  const current = classes.find(c => c.classKey === user.academicClass);
  if (user.role === 'Admin') return null;
  if (!classes.length) return <p className="academic-hint">Create a class under Course Management to assign required courses or teaching sections.</p>;
  if (user.role === 'Student') return <div className="form-group-control">
    <label className="form-label-styled">Academic class
      <select className="form-select-styled" value={user.academicClass || ''} onChange={e => setUser({ ...user, academicClass: e.target.value })}>
        <option value="">Unassigned</option>
        {classes.map(c => <option key={c.classKey} value={c.classKey}>{label(c)}</option>)}
      </select>
    </label>
    {current && <p className="academic-hint">Required courses · {current.subjects.map(c => c.catalogCode + ' ' + c.name).join(', ')}</p>}
  </div>;
  const selected = user.teachingCourses || [];
  return <fieldset className="academic-checks"><legend>Teaching assignments</legend>
    {classes.map(c => <div key={c.classKey}><strong>{label(c)}</strong>{c.subjects.map(subject => {
      const unavailable = subject.instructorId && subject.instructorId !== user.id && subject.instructorId !== user._id;
      return <label key={subject.code}><input type="checkbox" checked={selected.includes(subject.code)} disabled={Boolean(unavailable)}
        onChange={() => setUser({ ...user, teachingCourses: toggle(selected, subject.code) })} />
        {subject.catalogCode} · {subject.name}{unavailable ? ' (' + subject.instructor + ')' : ''}</label>;
    })}</div>)}
  </fieldset>;
}

export default function AcademicClasses({ courses, users, refresh, notify }) {
  const classes = classesFrom(courses);
  const catalog = courses.filter(c => !c.classKey);
  const [draft, setDraft] = useState({ program: '', semester: '1', term: '', sections: '', subjects: [] });
  const [source, setSource] = useState('');
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const origin = classes.find(c => c.classKey === source);
  const next = classes.filter(c => c.department === origin?.department && Number(c.semester) === Number(origin?.semester) + 1 && c.academicTerm !== origin?.academicTerm);
  const count = users.filter(u => u.academicClass === source && u.role === 'Student').length;

  async function submit(event, promotion) {
    event.preventDefault();
    setBusy(true);
    try {
      const body = promotion ? { from: source, to: target } : { ...draft, sections: draft.sections.split(',').map(s => s.trim()).filter(Boolean) };
      const result = await apiRequest(promotion ? '/admin/classes/promote' : '/admin/classes', { method: 'POST', body: JSON.stringify(body) });
      await refresh();
      notify(promotion ? result.promoted + ' students promoted.' : 'Curriculum saved and class rosters updated.');
      if (promotion) { setSource(''); setTarget(''); }
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(false); }
  }

  return <section className="academic-panel">
    <h3>Academic classes</h3>
    {classes.length > 0 && <details><summary>Class directory ({classes.length})</summary><ul>{classes.map(c =>
      <li key={c.classKey}><strong>{label(c)}</strong><br/>{c.subjects.map(s => s.catalogCode + ' ' + s.name).join(', ')}</li>)}</ul></details>}
    <details open={!classes.length || undefined}><summary>Set up a semester curriculum</summary>
      <form onSubmit={e => submit(e, false)}>
        <div className="academic-grid">
          {[['program','Program','CSE'], ['term','Academic term','2026-ODD'], ['sections','Sections','A, B']].map(([key,title,example]) =>
            <label key={key}>{title}<input required className="form-input-text" placeholder={example} value={draft[key]}
              onChange={e => setDraft({ ...draft, [key]: e.target.value })}/></label>)}
          <label>Semester<input className="form-input-text" type="number" min="1" max="12" required value={draft.semester}
            onChange={e => setDraft({ ...draft, semester: e.target.value })}/></label>
        </div>
        <fieldset className="academic-checks"><legend>Required subjects for every section</legend>
          {!catalog.length && <p>Create a catalog course first.</p>}
          {catalog.map(c => <label key={c.code}><input type="checkbox" checked={draft.subjects.includes(c.code)}
            onChange={() => setDraft({ ...draft, subjects: toggle(draft.subjects, c.code) })}/>{c.code} · {c.name}</label>)}
        </fieldset>
        <p className="academic-hint">Saving adds sections and subjects to this program, term and semester. Students already in these classes receive any added subjects.</p>
        <button className="btn-primary-rect" disabled={busy || !draft.subjects.length}>Save curriculum</button>
      </form>
    </details>
    {classes.length > 0 && <details><summary>Promote a class</summary>
      <form onSubmit={e => submit(e, true)}>
        <div className="academic-grid">
          <label>Current class<select className="form-input-text" required value={source} onChange={e => { setSource(e.target.value); setTarget(''); }}>
            <option value="">Choose class</option>{classes.map(c => <option key={c.classKey} value={c.classKey}>{label(c)}</option>)}</select></label>
          <label>Next class<select className="form-input-text" required value={target} onChange={e => setTarget(e.target.value)}>
            <option value="">Choose destination</option>{next.map(c => <option key={c.classKey} value={c.classKey}>{label(c)}</option>)}</select></label>
        </div>
        {origin && !next.length && <p>Create the next semester in a different academic term first.</p>}
        <p className="academic-hint">Promotion completes the previous required enrollments and keeps each student’s attendance, grades and submissions.</p>
        <button className="btn-primary-rect" disabled={busy || !target || !count}>Promote {source ? count : ''} students</button>
      </form>
    </details>}
  </section>;
}
