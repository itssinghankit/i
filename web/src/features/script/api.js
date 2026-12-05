// Script service: the only place that knows the server addresses for this feature.
import { api } from '../../lib';

export const scriptApi = {
  projects: () => api.get('/scriptProjects'),
  createProject: (p) => api.post('/scriptProjects', p),
  updateProject: (id, patch) => api.patch(`/scriptProjects/${id}`, patch),
  removeProject: (id) => api.del(`/scriptProjects/${id}`), // also removes its sub-projects

  subs: (projectId) => api.get(`/scriptSubs?projectId=${encodeURIComponent(projectId)}`),
  createSub: (s) => api.post('/scriptSubs', s),
  updateSub: (id, patch) => api.patch(`/scriptSubs/${id}`, patch), // { title } or { scriptTitle, blocks }
  removeSub: (id) => api.del(`/scriptSubs/${id}`),
  // Gemini → { variations: [3] }. ask = what you want from them (optional, e.g. "funnier").
  rewrite: (id, blockId, text, ask = '') => api.post(`/scriptSubs/${id}/rewrite`, { blockId, text, ...(ask ? { ask } : {}) }),
};

// A short random id for a new box (unique enough inside one script).
export const newId = () => (globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`).slice(0, 36);
