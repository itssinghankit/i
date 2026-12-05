// Script (from the More menu): voice-over scripts for travel videos.
//   Projects (e.g. "Ladakh trip") → each has sub-projects (e.g. "Day 1 – Leh") → tap one to open its script page.
import { useEffect, useState } from 'react';
import { m as motion } from 'framer-motion';
import { Plus, Pencil, ChevronRight } from 'lucide-react';
import { Empty, Page } from '../../components';
import { keepIfSame, fmt } from '../../lib';
import { scriptApi } from './api.js';
import NameSheet from './NameSheet.jsx';
import ScriptEditor from './ScriptEditor.jsx';

const lines = (s) => (s.blocks || []).filter((b) => b.kind === 'script' && b.text.trim()).length;

export function Script({ refreshKey }) {
  const [projects, setProjects] = useState(null);
  const [counts, setCounts] = useState({});
  const [editProject, setEditProject] = useState(null);
  const [projectId, setProjectId] = useState(null);
  const [subs, setSubs] = useState([]);
  const [editSub, setEditSub] = useState(null);
  const [subId, setSubId] = useState(null);

  const loadProjects = () => scriptApi.projects().then(async (p) => {
    keepIfSame(setProjects)(p);
    const c = {};
    await Promise.all(p.map(async (x) => { c[x._id] = (await scriptApi.subs(x._id)).length; }));
    keepIfSame(setCounts)(c);
  });
  useEffect(() => { loadProjects(); }, [refreshKey]);
  const loadSubs = (id = projectId) => id && scriptApi.subs(id).then(setSubs);
  useEffect(() => { if (projectId) loadSubs(projectId); else setSubs([]); }, [projectId]);

  const project = (projects || []).find((p) => p._id === projectId) || null;
  const sub = subs.find((s) => s._id === subId) || null;

  return (
    <div>
      <div className="small muted bold">Travel video scripts</div>
      <div className="between"><h1>Script</h1>
        <motion.button whileTap={{ scale: 0.88 }} className="icon-btn" style={{ width: 46, height: 46, background: 'var(--grad)', color: '#fff', border: 0 }} onClick={() => setEditProject({})} aria-label="Add project"><Plus size={22} /></motion.button>
      </div>
      {projects && projects.length === 0 && <Empty emoji="🎬" text="Start a project for a trip, like “Ladakh trip”. Add a sub-project for each video or day." />}
      <div style={{ display: 'grid', gap: 10, marginTop: 6 }}>
        {(projects || []).map((p) => (
          <motion.button key={p._id} whileTap={{ scale: 0.98 }} className="card book-card" onClick={() => setProjectId(p._id)}>
            <div className="book-spine" style={{ background: 'var(--grad)', width: 52, height: 52, borderRadius: 16 }}>{p.emoji || '🎬'}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="bold" style={{ fontSize: 16 }}>{p.title}</div>
              <div className="book-meta">{counts[p._id] ?? '…'} sub-project{counts[p._id] === 1 ? '' : 's'}</div>
            </div>
            <ChevronRight size={18} className="ic-4" />
          </motion.button>
        ))}
      </div>

      {/* A project's page: its sub-projects */}
      <Page open={!!project} onClose={() => setProjectId(null)} title={project ? `${project.emoji || '🎬'} ${project.title}` : ''}
        actions={project && <button className="icon-btn" onClick={() => setEditProject(project)} aria-label="Edit project"><Pencil size={18} /></button>}>
        {project && (
          <div>
            <div className="section-head">
              <div className="section-label">Sub-projects · {subs.length}</div>
              <button className="ghost-btn row" style={{ gap: 4, background: 'var(--tint)', color: 'var(--violet)' }} onClick={() => setEditSub({})}><Plus size={15} /> Add</button>
            </div>
            {subs.length === 0 ? <Empty emoji="🗂️" text="Add a sub-project for each video, day or place." /> : (
              <div className="card list">
                {subs.map((s) => (
                  <div key={s._id} className="item" style={{ cursor: 'pointer' }} onClick={() => setSubId(s._id)}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="title">{s.title}</div>
                      <div className="meta">{s.scriptTitle ? `“${s.scriptTitle}” · ` : ''}{lines(s)} script box{lines(s) === 1 ? '' : 'es'}{s.updatedAt ? ` · edited ${fmt(new Date(s.updatedAt).toISOString().slice(0, 10), { day: 'numeric', month: 'short' })}` : ''}</div>
                    </div>
                    <button className="icon-btn" style={{ width: 36, height: 36 }} onClick={(e) => { e.stopPropagation(); setEditSub(s); }} aria-label={`Rename ${s.title}`}><Pencil size={15} /></button>
                    <ChevronRight size={18} className="ic-4" />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Page>

      <ScriptEditor open={!!sub} sub={sub} onClose={() => setSubId(null)}
        onSaved={(saved) => setSubs((list) => list.map((x) => (x._id === saved._id ? saved : x)))} />

      <NameSheet value={editProject} what="project" withIcon deleteNote="Its sub-projects and scripts are deleted too."
        onClose={() => setEditProject(null)}
        onSave={async (data) => {
          const saved = editProject?._id ? await scriptApi.updateProject(editProject._id, data) : await scriptApi.createProject(data);
          setEditProject(null); await loadProjects(); if (!editProject?._id) setProjectId(saved._id);
        }}
        onDelete={async () => { await scriptApi.removeProject(editProject._id); setEditProject(null); setProjectId(null); loadProjects(); }} />
      <NameSheet value={editSub} what="sub-project" deleteNote="Its script is deleted too."
        onClose={() => setEditSub(null)}
        onSave={async (data) => {
          const saved = editSub?._id ? await scriptApi.updateSub(editSub._id, data) : await scriptApi.createSub({ ...data, projectId });
          setEditSub(null); await loadSubs(); loadProjects(); if (!editSub?._id) setSubId(saved._id);
        }}
        onDelete={async () => { await scriptApi.removeSub(editSub._id); setEditSub(null); loadSubs(); loadProjects(); }} />
    </div>
  );
}
