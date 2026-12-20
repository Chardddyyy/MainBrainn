import { api } from './api.js';
import { VoiceOrb3D } from './orb3d.js';
import { VoiceEngine } from './voice.js';

const PLATFORMS = ['TikTok', 'Facebook Reels', 'Discord', 'Facebook Page', 'IT & Business Pages'];

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let appState = null;
const runningAgents = new Set();
let voiceState = 'idle';
let popupHideTimer = null;

// Initialize 3D Organic Blue-to-Magenta Voice Orb
const orb = new VoiceOrb3D($('orb3dContainer'));

// Initialize Always-On Wake-Word + Universal Voice Engine ("Hey", "Hey MainBrain", "MainBrain", "Brain")
const voice = new VoiceEngine({
  onLiveTranscript: (text) => {
    // Write your spoken words live into the text input between Speak and Send!
    $('cmdInput').value = text;
  },
  onAudioRecorded: async (audioBase64, mimeType, clipMode, signal) => {
    if (clipMode === 'awake') {
      showPopupCircle('Thinking', [], 'Understanding your voice...');
    }
    try {
      const res = await api.sendVoiceAudio(audioBase64, mimeType, clipMode, signal);
      if (signal?.aborted) return;
      // In quiet standby, ignore background noise that didn't say "Hey", "MainBrain", or "Brain"
      if (clipMode === 'standby' && !res.woke) {
        return;
      }

      // Show the exact transcribed words in the text field between Speak and Send
      if (res.transcript) {
        $('cmdInput').value = res.transcript;
      }

      // Woke up or answered! Keep Main Brain awake for 22s for follow-up questions
      voice.keepAwake(22000);
      orb.pulseBurst();

      if (res.triggeredAgents?.length) {
        res.triggeredAgents.forEach((id) => runningAgents.add(id));
        const names = res.triggeredAgents.map((id) => getAgent(id)?.short_name || id);
        showPopupCircle('Working', names, res.reply);
        renderAgents();
        setTimeout(() => {
          res.triggeredAgents.forEach((id) => runningAgents.delete(id));
          renderAgents();
          schedulePopupHide(2600);
        }, 1800);
      } else if (res.reply) {
        showPopupCircle('Main Brain', [], res.reply);
        schedulePopupHide(5000);
      }

      if (res.state) applyState(res.state);
      if (res.reply) voice.speak(res.reply);
    } catch (err) {
      if (err?.name === 'AbortError' || signal?.aborted) return;
      if (clipMode === 'awake') {
        showPopupCircle('Notice', [], err.message);
        schedulePopupHide(3000);
      }
    }
  },
  onAudioLevel: (level) => {
    orb.setAudioLevel(level);
  },
  onStateChange: (state) => {
    voiceState = state;
    orb.setVoiceState(state);

    const micBtn = $('micBtn');
    const micLabel = $('micLabel');

    if (state === 'listening') {
      micBtn.classList.add('listening');
      micBtn.setAttribute('aria-pressed', 'true');
      micLabel.textContent = 'Stop';
      $('cmdInput').placeholder = 'Listening — speak now (auto-sends when you pause)...';
      showPopupCircle('Listening', []);
    } else if (state === 'thinking') {
      micBtn.classList.remove('listening');
      micBtn.setAttribute('aria-pressed', 'false');
      micLabel.textContent = 'Thinking...';
      $('cmdInput').placeholder = 'Thinking...';
    } else if (state === 'speaking') {
      micBtn.classList.remove('listening');
      micBtn.setAttribute('aria-pressed', 'false');
      micLabel.textContent = 'Speak';
      $('cmdInput').placeholder = 'Ask anything — e.g. run video pipeline, check email, cut GTA 6 clips...';
      const activeNames = [...runningAgents].map((id) => getAgent(id)?.short_name || id);
      showPopupCircle('Speaking', activeNames);
    } else {
      micBtn.classList.remove('listening');
      micBtn.setAttribute('aria-pressed', 'false');
      micLabel.textContent = 'Speak';
      $('cmdInput').placeholder = 'Ask anything — e.g. run video pipeline, check email, cut GTA 6 clips...';
      if (runningAgents.size === 0) {
        schedulePopupHide();
      }
    }
  },
  onError: (msg) => {
    showPopupCircle('Microphone', [], msg);
    schedulePopupHide(3500);
  }
});

function showPopupCircle(label, agentNames = [], replyText = null) {
  clearTimeout(popupHideTimer);
  const circle = $('orbPopupCircle');
  $('popupLabel').textContent = label;
  if (replyText !== null && $('popupReply')) {
    $('popupReply').textContent = replyText;
  }
  $('popupAgents').innerHTML = agentNames
    .map((n) => `<span class="popup-agent-pill">${esc(n)}</span>`)
    .join('');
  circle.classList.add('visible');
}

function schedulePopupHide(delay = 2200) {
  clearTimeout(popupHideTimer);
  popupHideTimer = setTimeout(() => {
    if (voiceState === 'idle' && runningAgents.size === 0) {
      $('orbPopupCircle').classList.remove('visible');
      if ($('popupReply')) $('popupReply').textContent = '';
    }
  }, delay);
}

function setCaption(text) {
  const el = $('hudText');
  if (el) el.textContent = text;
  if ($('popupReply') && text) {
    $('popupReply').textContent = text;
  }
}

function getAgent(id) {
  return appState?.agents?.find((a) => a.id === id) || null;
}

function getAgentName(id) {
  return getAgent(id)?.name || 'Main Brain';
}

function renderSummaries() {
  if (!appState) return;
  $('teamSummary').textContent = `${appState.stats.activeAgents} of ${appState.stats.totalAgents} active`;
  $('progressSummary').textContent = `${appState.stats.activeProjects ?? 0} in progress`;
  $('queueSummary').textContent = `${appState.stats.waitingQueue} waiting`;
  $('runsSummary').textContent = `${appState.stats.totalRuns} runs`;
}

function renderAgents() {
  if (!appState) return;
  const groups = new Map();
  for (const agent of appState.agents) {
    if (!groups.has(agent.group_name)) groups.set(agent.group_name, []);
    groups.get(agent.group_name).push(agent);
  }

  let html = '';
  for (const [groupName, list] of groups.entries()) {
    html += `<div class="group-label">${esc(groupName)}</div>`;
    for (const a of list) {
      const isOff = !a.is_enabled;
      const isRun = runningAgents.has(a.id);
      const waitingDep = Boolean(a.waiting_for_creators);
      const depNames = (a.depends_on || []).map((d) => getAgent(d)?.short_name || d).join(' or ');

      html += `
        <div class="row-item${isOff ? ' off' : ''}${isRun ? ' running' : ''}">
          <span class="row-dot" style="--c:${esc(a.color)}"></span>
          <div class="row-main">
            <div class="row-title">${esc(a.name)}</div>
            <div class="row-sub">${esc(a.job)}</div>
            ${
              waitingDep
                ? `<div class="row-note">Waits for ${esc(depNames)} to finish first</div>`
                : a.last_run_at
                  ? `<div class="row-note">Last run ${esc(a.last_run_at)}</div>`
                  : ''
            }
          </div>
          <div class="row-actions">
            <button class="text-btn accent" type="button" data-run="${esc(a.id)}" ${isOff || isRun ? 'disabled' : ''}>
              ${isRun ? 'Working...' : 'Run'}
            </button>
            <button
              class="switch"
              type="button"
              role="switch"
              aria-checked="${!isOff}"
              aria-label="Toggle ${esc(a.name)}"
              data-toggle="${esc(a.id)}"
            ></button>
          </div>
        </div>`;
    }
  }

  $('agentGroups').innerHTML = html;
}

function renderProjects() {
  if (!appState) return;
  const list = appState.projects || [];
  if (!list.length) {
    $('projectList').innerHTML = '<p class="empty-note">No active projects yet.</p>';
    return;
  }

  $('projectList').innerHTML = list
    .map((p) => {
      const done = p.stage === 'completed';
      const names = (p.assigned_agents || []).map((id) => getAgent(id)?.short_name || id).join(', ');
      return `
        <div class="proj-row">
          <div class="proj-head">
            <div class="row-title">${esc(p.title)}</div>
            <span class="proj-pct">${Number(p.progress) || 0}%</span>
          </div>
          <div class="proj-track"><div class="proj-fill" style="width:${Number(p.progress) || 0}%"></div></div>
          <div class="row-sub">${esc(p.current_update)}</div>
          <div class="proj-foot">
            <span class="row-note">${esc(names)}</span>
            <div class="row-actions">
              ${
                done
                  ? `<button type="button" class="text-btn danger" data-proj-delete="${p.id}">Remove</button>`
                  : `<button type="button" class="text-btn accent" data-proj-work="${p.id}">Advance</button>
                     <button type="button" class="text-btn" data-proj-complete="${p.id}">Complete</button>
                     <button type="button" class="text-btn danger" data-proj-delete="${p.id}">Remove</button>`
              }
            </div>
          </div>
        </div>`;
    })
    .join('');
}

function renderQueue() {
  if (!appState) return;
  const items = appState.queue || [];
  if (!items.length) {
    $('queueList').innerHTML = '<p class="empty-note">Nothing waiting in the queue.</p>';
    return;
  }

  $('queueList').innerHTML = items
    .map((q) => {
      const posted = q.status === 'posted';
      return `
        <div class="row-item">
          <div class="row-main">
            <div class="row-title">${esc(q.title)}</div>
            <div class="row-note">${esc(getAgentName(q.created_by))}${posted ? ` · Posted to ${esc(q.platforms.join(', '))}` : ''}</div>
            ${
              posted
                ? ''
                : `<div class="queue-platforms">
                     ${PLATFORMS.map(
                       (p) => `
                         <label>
                           <input type="checkbox" data-platform-id="${q.id}" value="${esc(p)}" ${q.platforms.includes(p) ? 'checked' : ''}>
                           ${esc(p)}
                         </label>`
                     ).join('')}
                   </div>`
            }
          </div>
          <div class="row-actions">
            ${
              posted
                ? `<button type="button" class="text-btn danger" data-delete="${q.id}">Remove</button>`
                : q.status === 'draft'
                  ? `<button type="button" class="text-btn accent" data-approve="${q.id}">Approve</button>
                     <button type="button" class="text-btn danger" data-delete="${q.id}">Delete</button>`
                  : `<button type="button" class="text-btn accent" data-post="${q.id}">Post</button>
                     <button type="button" class="text-btn danger" data-delete="${q.id}">Delete</button>`
            }
          </div>
        </div>`;
    })
    .join('');
}

function renderLogs() {
  if (!appState) return;
  const logs = (appState.logs || []).slice(0, 18);
  if (!logs.length) {
    $('logList').innerHTML = '<li class="empty-note">No activity yet.</li>';
    return;
  }
  $('logList').innerHTML = logs
    .map((entry) => {
      const timeOnly = String(entry.created_at || '').split(' ')[1]?.slice(0, 5) || '';
      return `
        <li class="activity-item">
          <span class="activity-time">${esc(timeOnly)}</span>
          <div>
            <span class="activity-actor">${esc(entry.actor)}</span>
            <span class="activity-msg">${esc(entry.message)}</span>
          </div>
        </li>`;
    })
    .join('');
}

function applyState(state) {
  appState = state;
  renderSummaries();
  renderAgents();
  renderProjects();
  renderQueue();
  renderLogs();

  if ($('voiceEnabledToggle')) $('voiceEnabledToggle').checked = state.settings.voice_enabled;
  voice.setVoiceEnabled(state.settings.voice_enabled);
  voice.setElevenLabsReady(Boolean(state.settings.elevenlabs_configured));
  if ($('elVoiceIdInput') && state.settings.elevenlabs_voice_id) {
    $('elVoiceIdInput').value = state.settings.elevenlabs_voice_id;
  }
  if ($('elStatusText')) {
    const vStr = state.settings.elevenlabs_configured ? 'ElevenLabs' : 'Browser voice';
    const aiStr = state.settings.gemini_configured ? 'Gemini AI' : 'Live web Q&A';
    $('elStatusText').textContent = `${vStr} · ${aiStr}`;
  }
}

async function handleCommand(text) {
  const clean = String(text || '').trim();
  if (!clean) return;
  setCaption(`"${clean}"`);
  orb.pulseBurst();

  try {
    const res = await api.sendCommand(clean);
    if (res.triggeredAgents?.length) {
      res.triggeredAgents.forEach((id) => runningAgents.add(id));
      const names = res.triggeredAgents.map((id) => getAgent(id)?.short_name || id);
      showPopupCircle('Working', names, res.reply);
      renderAgents();

      setTimeout(() => {
        res.triggeredAgents.forEach((id) => runningAgents.delete(id));
        renderAgents();
        schedulePopupHide(2600);
      }, 1800);
    } else {
      showPopupCircle('Main Brain', [], res.reply);
      schedulePopupHide(4200);
    }

    applyState(res.state);
    voice.speak(res.reply);
  } catch (err) {
    setCaption(err.message);
  }
}

async function handleRunAgent(agentId) {
  if (runningAgents.has(agentId)) return;
  const agent = getAgent(agentId);
  if (agent && !agent.is_enabled) {
    const msg = `${agent.name} is switched off.`;
    setCaption(msg);
    voice.speak(msg);
    return;
  }

  runningAgents.add(agentId);
  orb.pulseBurst();
  showPopupCircle('Running', [agent?.short_name || agentId]);
  renderAgents();
  setCaption(`Running ${agent?.name || agentId}...`);

  try {
    const res = await api.runAgent(agentId);
    setTimeout(() => {
      runningAgents.delete(agentId);
      applyState(res.state);
      setCaption(res.agent.sample_result);
      voice.speak(res.reply);
      schedulePopupHide(1400);
    }, 1000);
  } catch (err) {
    runningAgents.delete(agentId);
    if (err.data?.state) applyState(err.data.state);
    renderAgents();
    setCaption(err.message);
    if (err.data?.blocked) {
      showPopupCircle('Waiting for creator', [agent?.short_name || agentId]);
      voice.speak(err.message);
      schedulePopupHide(2600);
    }
  }
}

async function runProjectStep(projectId) {
  const proj = appState?.projects?.find((p) => p.id === projectId);
  if (!proj || proj.stage === 'completed') return;

  const team = (proj.assigned_agents || []).filter((id) => getAgent(id)?.is_enabled);
  const activeTeam = team.length ? team : ['affil'];

  const nextProgress = Math.min(100, (Number(proj.progress) || 0) + 35);
  const nextStage = nextProgress >= 100 ? 'completed' : nextProgress >= 75 ? 'review' : 'in_progress';
  const leadName = getAgent(activeTeam[0])?.name || 'Team';
  const nextUpdate =
    nextStage === 'completed'
      ? `${leadName} finished all deliverables.`
      : nextStage === 'review'
        ? `${leadName} reached ${nextProgress}% and is ready for review.`
        : `${leadName} advanced progress to ${nextProgress}%.`;

  activeTeam.forEach((id) => runningAgents.add(id));
  orb.pulseBurst();
  showPopupCircle(`${nextProgress}%`, activeTeam.map((id) => getAgent(id)?.short_name || id));
  renderAgents();
  setCaption(`${proj.title} — ${nextUpdate}`);

  setTimeout(async () => {
    try {
      const res = await api.updateProject(projectId, {
        progress: nextProgress,
        stage: nextStage,
        current_update: nextUpdate
      });
      activeTeam.forEach((id) => runningAgents.delete(id));
      applyState(res.state);
      voice.speak(`Update on ${proj.title}. ${nextUpdate}`);
      schedulePopupHide(1600);
    } catch (err) {
      activeTeam.forEach((id) => runningAgents.delete(id));
      renderAgents();
      setCaption(err.message);
    }
  }, 1200);
}

// Click the Home orb area to start/stop talking
$('orbStage').addEventListener('click', () => {
  orb.pulseBurst();
  voice.toggleListening();
});

$('micBtn').addEventListener('click', () => voice.toggleListening());

$('cmdForm').addEventListener('submit', (e) => {
  e.preventDefault();
  voice.unlockAudio();
  const val = $('cmdInput').value;
  $('cmdInput').value = '';
  handleCommand(val);
});

$('voiceEnabledToggle')?.addEventListener('change', async (e) => {
  const checked = e.target.checked;
  voice.setVoiceEnabled(checked);
  const res = await api.updateSettings({ voice_enabled: checked });
  applyState(res.state);
});

$('continuousToggle')?.addEventListener('change', async (e) => {
  const checked = e.target.checked;
  voice.setContinuousMode(checked);
  setCaption(checked ? 'Hands-free listening on. Speak whenever you are ready.' : 'Hands-free paused.');
  await api.updateSettings({ continuous_mode: checked });
});

$('projectForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = $('projectInput');
  const title = input.value.trim();
  if (!title) return;
  input.value = '';
  const res = await api.createProject(title);
  applyState(res.state);
  const names = (res.triggeredAgents || []).map((id) => getAgent(id)?.short_name || id);
  orb.pulseBurst();
  showPopupCircle('Assigned', names);
  schedulePopupHide(2200);
  setCaption(`Assigned "${title}" to ${names.join(', ')}.`);
});

$('draftForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = $('draftInput');
  const title = input.value.trim();
  if (!title) return;
  input.value = '';
  const res = await api.addQueueItem(title, ['TikTok']);
  applyState(res.state);
});

document.addEventListener('click', async (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;

  if (btn.dataset.run) {
    handleRunAgent(btn.dataset.run);
  } else if (btn.dataset.toggle) {
    const res = await api.toggleAgent(btn.dataset.toggle);
    applyState(res.state);
    setCaption(`${res.agent.name} is now ${res.agent.is_enabled ? 'on' : 'off'}.`);
  } else if (btn.dataset.projWork) {
    runProjectStep(Number(btn.dataset.projWork));
  } else if (btn.dataset.projComplete) {
    const res = await api.updateProject(Number(btn.dataset.projComplete), {
      progress: 100,
      stage: 'completed',
      current_update: 'Completed.'
    });
    applyState(res.state);
  } else if (btn.dataset.projDelete) {
    const res = await api.deleteProject(Number(btn.dataset.projDelete));
    applyState(res.state);
  } else if (btn.dataset.approve) {
    const res = await api.updateQueueItem(Number(btn.dataset.approve), { status: 'ready' });
    applyState(res.state);
  } else if (btn.dataset.post) {
    try {
      const res = await api.updateQueueItem(Number(btn.dataset.post), { status: 'posted' });
      applyState(res.state);
      const msg = `Posted to ${res.item.platforms.join(', ')}.`;
      setCaption(msg);
      voice.speak(msg);
    } catch (err) {
      setCaption(err.message);
    }
  } else if (btn.dataset.delete) {
    const res = await api.deleteQueueItem(Number(btn.dataset.delete));
    applyState(res.state);
  } else if (btn.dataset.quickCmd) {
    handleCommand(btn.dataset.quickCmd);
  }
});

document.addEventListener('change', async (e) => {
  const cb = e.target;
  if (!cb.dataset.platformId) return;
  const id = Number(cb.dataset.platformId);
  const item = appState.queue.find((q) => q.id === id);
  if (!item) return;
  const nextPlatforms = cb.checked
    ? [...new Set([...item.platforms, cb.value])]
    : item.platforms.filter((p) => p !== cb.value);
  const res = await api.updateQueueItem(id, { platforms: nextPlatforms });
  applyState(res.state);
});

$('openVoiceModalBtn')?.addEventListener('click', () => {
  $('voiceModal').hidden = false;
});

$('closeVoiceModalBtn').addEventListener('click', () => {
  $('voiceModal').hidden = true;
});

$('voiceModal').addEventListener('click', (e) => {
  if (e.target === $('voiceModal')) $('voiceModal').hidden = true;
});

$('elevenLabsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const voiceId = $('elVoiceIdInput').value.trim() || 'NoLUBf40dkvyOmP4uxfh';
  const apiKey = $('elApiKeyInput').value.trim();
  const geminiKey = $('geminiApiKeyInput')?.value.trim() || '';
  const patch = { elevenlabs_voice_id: voiceId };
  if (apiKey) patch.elevenlabs_api_key = apiKey;
  if (geminiKey) patch.gemini_api_key = geminiKey;
  const res = await api.updateSettings(patch);
  $('elApiKeyInput').value = '';
  if ($('geminiApiKeyInput')) $('geminiApiKeyInput').value = '';
  applyState(res.state);
  $('voiceModal').hidden = true;
  showPopupCircle('Settings saved', [], 'Main Brain updated.');
  schedulePopupHide(2200);
  voice.speak('Settings saved. Main Brain is ready.');
});

$('testVoiceBtn').addEventListener('click', () => {
  voice.speak('Main Brain is online and listening to you.');
});

// Press M anywhere outside inputs to talk
document.addEventListener('keydown', (e) => {
  if (
    e.key.toLowerCase() === 'm' &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey &&
    !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')
  ) {
    e.preventDefault();
    voice.toggleListening();
  }
});

// --- Instant Multi-Page Router (Home, Team, Progress, Queue, Activity — Zero Scrolling) ---
const VALID_PAGES = new Set(['home', 'team', 'progress', 'queue', 'activity']);

function navigateTo(pageName, updateHash = true) {
  const target = VALID_PAGES.has(pageName) ? pageName : 'home';

  document.querySelectorAll('.page[data-page]').forEach((el) => {
    el.hidden = el.dataset.page !== target;
  });

  document.querySelectorAll('.nav-links a[data-page-link]').forEach((link) => {
    link.classList.toggle('active', link.dataset.pageLink === target);
  });

  if (updateHash && window.location.hash !== `#${target}`) {
    history.replaceState(null, '', `#${target}`);
  }

  window.scrollTo({ top: 0, behavior: 'instant' });
  orb.setOrbVisible(target === 'home');
  requestAnimationFrame(() => orb.resize());
}

document.addEventListener('click', (e) => {
  const link = e.target.closest('[data-page-link]');
  if (!link) return;
  e.preventDefault();
  navigateTo(link.dataset.pageLink);
});

window.addEventListener('hashchange', () => {
  const h = window.location.hash.replace('#', '');
  navigateTo(h || 'home', false);
});

async function boot() {
  const initial = window.location.hash.replace('#', '') || 'home';
  navigateTo(initial, false);
  try {
    const state = await api.getState();
    applyState(state);
  } catch (err) {
    setCaption(`Could not connect to server: ${err.message}`);
  }

  // Automatically arm hands-free wake-word ("Hey", "MainBrain", "Brain") on page load!
  voice.armAlwaysOn(true);
  // Also unlock audio + ensure hands-free is armed on first tap/key anywhere on the page
  const ensureHandsFree = () => {
    voice.unlockAudio();
    voice.armAlwaysOn(true);
  };
  document.addEventListener('pointerdown', ensureHandsFree, { once: true });
  document.addEventListener('keydown', ensureHandsFree, { once: true });
}

boot();
