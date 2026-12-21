async function request(url, options = {}) {
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'Content-Type': 'application/json' },
        ...options
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.error || `Request failed (${res.status})`);
        err.status = res.status;
        err.data = data;
        throw err;
      }
      return data;
    } catch (err) {
      if (err?.name === 'AbortError' || options.signal?.aborted) throw err;
      lastErr = err;
      // Retry once automatically on transient network/socket blips ("Failed to fetch")
      if (attempt === 0 && !err.status) {
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }
      if (!err.status) {
        throw new Error('Temporary connection hiccup — please try again.');
      }
      throw err;
    }
  }
  throw lastErr;
}

export const api = {
  getState: () => request('/api/state'),
  sendCommand: (text) => request('/api/command', { method: 'POST', body: JSON.stringify({ text }) }),
  sendVoiceAudio: (audioBase64, mimeType, mode = 'awake', signal = undefined) =>
    request('/api/voice', { method: 'POST', body: JSON.stringify({ audioBase64, mimeType, mode }), signal }),
  toggleAgent: (id, is_enabled) =>
    request(`/api/agents/${encodeURIComponent(id)}/toggle`, {
      method: 'POST',
      body: JSON.stringify(typeof is_enabled === 'boolean' ? { is_enabled } : {})
    }),
  runAgent: (id, task = '') =>
    request(`/api/agents/${encodeURIComponent(id)}/run`, {
      method: 'POST',
      body: JSON.stringify(task ? { task } : {})
    }),
  sendRealEmail: ({ to, subject, body }) =>
    request('/api/actions/send-email', {
      method: 'POST',
      body: JSON.stringify({ to, subject, body })
    }),
  sendRealMessenger: ({ recipient_id, recipient_name, text }) =>
    request('/api/actions/send-messenger', {
      method: 'POST',
      body: JSON.stringify({ recipient_id, recipient_name, text })
    }),
  addQueueItem: (title, platforms = ['Facebook Reels']) =>
    request('/api/queue', { method: 'POST', body: JSON.stringify({ title, platforms }) }),
  updateQueueItem: (id, patch) =>
    request(`/api/queue/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteQueueItem: (id) => request(`/api/queue/${id}`, { method: 'DELETE' }),
  updateSettings: (patch) =>
    request('/api/settings', { method: 'PATCH', body: JSON.stringify(patch) }),
  createAccount: (payload) =>
    request('/api/account/create', { method: 'POST', body: JSON.stringify(payload) }),
  updateProfile: (payload) =>
    request('/api/account/profile', { method: 'PATCH', body: JSON.stringify(payload) }),
  loginAccount: (payload) =>
    request('/api/account/login', { method: 'POST', body: JSON.stringify(payload) }),
  logoutAccount: () =>
    request('/api/account/logout', { method: 'POST' }),
  deleteAccount: (confirm) =>
    request('/api/account', { method: 'DELETE', body: JSON.stringify({ confirm }) }),
  updatePlan: (plan) =>
    request('/api/account/plan', { method: 'PATCH', body: JSON.stringify({ plan }) }),
  deleteMemory: (id) =>
    request(`/api/data/history/${id}`, { method: 'DELETE' }),
  clearAllMemories: () =>
    request('/api/data/history', { method: 'DELETE' }),
  updateMcp: (id, patch) =>
    request(`/api/mcp/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  addSkill: ({ name, description }) =>
    request('/api/skills', { method: 'POST', body: JSON.stringify({ name, description }) }),
  toggleSkill: (id, is_enabled) =>
    request(`/api/skills/${id}`, { method: 'PATCH', body: JSON.stringify({ is_enabled }) }),
  deleteSkill: (id) =>
    request(`/api/skills/${id}`, { method: 'DELETE' }),
  uploadKnowledgeDoc: (payload) =>
    request('/api/knowledge/upload', { method: 'POST', body: JSON.stringify(payload) }),
  deleteKnowledgeDoc: (id) =>
    request(`/api/knowledge/${id}`, { method: 'DELETE' }),
  createProject: (title, assigned_agents) =>
    request('/api/projects', { method: 'POST', body: JSON.stringify({ title, assigned_agents }) }),
  updateProject: (id, patch) =>
    request(`/api/projects/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteProject: (id) => request(`/api/projects/${id}`, { method: 'DELETE' })
};
