export default function AdditionalSections({ courses, course, selected = [], change }) {
  const primary = courses?.find(c => c.code === course);
  if (!primary?.classKey) return null;
  const others = courses.filter(c => c.classKey && c.code !== course && c.catalogCode === primary.catalogCode &&
    c.department === primary.department && c.academicTerm === primary.academicTerm && c.semester === primary.semester);
  if (!others.length) return null;
  return <fieldset style={{ padding: 12, margin: '10px 0', border: '1px solid var(--border, #d6dce5)', borderRadius: 8 }}>
    <legend>Also send to</legend>
    {others.map(c => <label key={c.code} style={{ display: 'block', margin: '4px 0' }}>
      <input type="checkbox" checked={selected.includes(c.code)}
        onChange={() => change(selected.includes(c.code) ? selected.filter(code => code !== c.code) : [...selected, c.code])} />
      {' Section ' + c.section}
    </label>)}
  </fieldset>;
}
