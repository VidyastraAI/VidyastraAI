import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Captions, Download, Film, ListVideo, Play, RefreshCw, Search } from 'lucide-react';
import api, { mediaUrl } from '../services/api';
import './dashboard-panels.css';

function Recording({ lecture, refresh }) {
  const video = useRef(null);
  const [tab, setTab] = useState('');
  const [materials, setMaterials] = useState(null);
  const [error, setError] = useState('');
  const [playbackError, setPlaybackError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const requested = Boolean(tab && lecture.hasAI);
  useEffect(() => {
    if (!requested || materials) return;
    const controller = new AbortController();
    api.getAIMaterials(lecture.id, { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) setMaterials(result);
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [lecture.id, requested, materials, attempt]);
  const text = tab ? materials?.[tab] : '';
  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = lecture.title.replace(/[^\w-]+/g, '_') + '-' + tab + (tab === 'notes' ? '.md' : '.txt');
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <article className="gorgeous-card archive-player">
    <video ref={video} src={mediaUrl(lecture.resourceUrl)} controls preload="metadata" playsInline aria-label={lecture.title}
      onError={() => setPlaybackError(true)} onLoadedMetadata={() => setPlaybackError(false)} />
    <div className="archive-player-body">
      <div className="archive-byline"><strong>{lecture.subject}</strong><span>{lecture.date}</span>{lecture.status === 'Draft' && <span>Draft</span>}</div>
      <h2>{lecture.title}</h2>{lecture.facultyName && <p className="panel-muted">{lecture.facultyName}</p>}
      {playbackError && <p role="alert" className="panel-alert">This recording could not be played. <button type="button" onClick={() => { video.current?.load(); refresh(); }}>Reload recording</button></p>}
      <div className="archive-material-actions">
        <button className="panel-button" aria-expanded={tab === 'transcript'} onClick={() => setTab(tab === 'transcript' ? '' : 'transcript')}><Captions size={16}/>Transcript</button>
        <button className="panel-button" aria-expanded={tab === 'notes'} onClick={() => setTab(tab === 'notes' ? '' : 'notes')}><BookOpen size={16}/>Study notes</button>
      </div>
      {tab && <section className="archive-material" aria-label={tab === 'notes' ? 'Study notes' : 'Transcript'}>
        {error ? <p role="alert">{error} <button type="button" onClick={() => { setError(''); setAttempt(n => n + 1); }}>Retry</button></p>
          : requested && !materials ? <p role="status">Loading study materials…</p>
          : text ? <><button type="button" className="panel-button" onClick={download}><Download size={15}/>Download {tab}</button><p>{text}</p></>
          : <p>{tab === 'notes' ? 'No study notes are available for this recording.' : 'No transcript is available for this recording.'}</p>}
      </section>}
    </div>
  </article>;
}

export default function LecturesArchive({ library }) {
  const [query, setQuery] = useState('');
  const [course, setCourse] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const videos = useMemo(() => library.items.filter(item => item.resourceType === 'VIDEO'), [library.items]);
  const courses = [...new Set(videos.map(item => item.subject).filter(Boolean))].sort();
  const term = query.trim().toLowerCase();
  const filtered = videos.filter(item => (!course || item.subject === course) &&
    [item.title, item.subject, item.facultyName].some(value => value?.toLowerCase().includes(term)));
  const selected = filtered.find(item => item.id === selectedId) || filtered[0];
  return <section className="panel-stack" aria-label="Lecture archive">
    <div className="panel-tools archive-tools">
      <label className="archive-search"><Search size={16}/><input aria-label="Search recordings" placeholder="Search recordings" value={query} onChange={e => setQuery(e.target.value)}/></label>
      <label className="panel-select">Course <select aria-label="Filter by course" value={course} onChange={e => setCourse(e.target.value)}><option value="">All courses</option>{courses.map(code => <option key={code}>{code}</option>)}</select></label>
      <button className="panel-button" disabled={library.loading} onClick={library.refresh}><RefreshCw size={15}/>Refresh</button>
    </div>
    {library.error && <p className="panel-alert" role="alert">{library.error}</p>}
    {selected ? <div className="archive-grid">
      <Recording key={selected.id} lecture={selected} refresh={library.refresh}/>
      <aside className="gorgeous-card archive-list"><h2 className="panel-heading"><ListVideo/>Recordings <small>{filtered.length}</small></h2>
        <ul>{filtered.map(item => <li key={item.id}><button type="button" aria-current={item.id === selected.id ? 'true' : undefined}
          onClick={() => setSelectedId(item.id)}><span className="archive-play-icon"><Play size={15}/></span><span><strong>{item.title}</strong>
            <small>{[item.subject, item.date].filter(Boolean).join(' · ')}</small></span></button></li>)}</ul></aside>
    </div> : !library.error && <div className="gorgeous-card archive-empty"><Film size={30}/>
      <h2>{library.loading ? 'Loading recordings…' : videos.length ? 'No matching recordings' : 'No recordings yet'}</h2>
      {videos.length > 0 && <button className="panel-button" onClick={() => { setQuery(''); setCourse(''); }}>Clear filters</button>}
    </div>}
  </section>;
}
