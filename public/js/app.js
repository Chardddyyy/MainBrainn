import { api } from './api.js';
import { VoiceOrb3D } from './orb3d.js';
import { VisualOffice } from './office.js';
import { VoiceEngine } from './voice.js';

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const SUMMARY_COLORS = {
  gmail: '#38e8ff',
  gcalendar: '#60a5fa',
  messenger: '#c084fc',
  fb_notifications: '#f472b6',
  fb_page: '#fbbf24'
};

let appState = null;
const runningAgents = new Set();
let voiceState = 'idle';
let popupHideTimer = null;

// Initialize Global 3D Pink Particle Background + Compact Home Voice Orb
const orb = new VoiceOrb3D($('orb3dContainer'));

// Initialize Realistic Visual AI Office on Office Page (click Boss, Manager, Janitor, or any Agent to inspect!)
const office = new VisualOffice($('officeCanvas'), {
  onSelectAgent: (entityId) => openOfficeInspector(entityId)
});

// Initialize Always-On Wake-Word + Universal Voice Engine ("MainBrain", "Hey Brain", "Hi Brain")
const voice = new VoiceEngine({
  onLiveTranscript: (text) => {
    $('cmdInput').value = text;
  },
  onAudioRecorded: async (audioBase64, mimeType, clipMode, signal) => {
    if (clipMode === 'awake') {
      showPopupCircle('Thinking', [], 'Understanding your voice...');
    }
    try {
      const res = await api.sendVoiceAudio(audioBase64, mimeType, clipMode, signal);
      if (signal?.aborted) return;
      if (clipMode === 'standby' && !res.woke) return;

      if (res.transcript) {
        $('cmdInput').value = res.transcript;
        office.callTeamMeeting(res.transcript);
      }

      voice.keepAwake(10000);
      orb.pulseBurst();

      if (res.triggeredAgents?.length) {
        res.triggeredAgents.forEach((id) => {
          runningAgents.add(id);
          office.setAgentBubble(id, 'Working...', 99999);
        });
        const names = res.triggeredAgents.map((id) => getAgent(id)?.short_name || id);
        showPopupCircle('Working', names, res.reply);
        office.render(appState?.agents || [], runningAgents);

        setTimeout(() => {
          res.triggeredAgents.forEach((id) => {
            runningAgents.delete(id);
            const a = getAgent(id);
            office.setAgentBubble(id, a ? a.sample_result.split('.')[0] : 'Done!', 6500);
          });
          office.render(appState?.agents || [], runningAgents);
          schedulePopupHide(2600);
        }, 1600);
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
      $('cmdInput').placeholder = 'Listening — speak now...';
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
      $('cmdInput').placeholder = 'Ask anything — or say Hey Brain...';
      const activeNames = [...runningAgents].map((id) => getAgent(id)?.short_name || id);
      showPopupCircle('Speaking', activeNames);
    } else {
      micBtn.classList.remove('listening');
      micBtn.setAttribute('aria-pressed', 'false');
      micLabel.textContent = 'Speak';
      $('cmdInput').placeholder = 'Ask anything — or say Hey Brain...';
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

function getAgent(id) {
  return appState?.agents?.find((a) => a.id === id) || null;
}

function renderSummaries() {
  if (!appState || !$('summaryList')) return;
  const list = appState.summaries || [];
  if (!list.length) {
    $('summaryList').innerHTML = '<p class="empty-note">No summaries yet.</p>';
    return;
  }

  $('summaryList').innerHTML = list
    .map((item) => {
      const connected = item.status === 'connected';
      const bullets = (item.details || []).map((line) => `<li>${esc(line)}</li>`).join('');
      const isFb = item.id.startsWith('fb_') || item.id === 'messenger';

      return `
        <article class="summary-card">
          <div class="summary-head">
            <span class="summary-platform">${esc(item.platform)}</span>
            <span class="summary-status${connected ? ' connected' : ''}">
              ${connected ? 'Connected' : 'Limited by Meta API'}
            </span>
          </div>
          <p class="summary-headline">${esc(item.headline)}</p>
          ${bullets ? `<ul class="summary-items">${bullets}</ul>` : ''}
          ${
            !connected && isFb
              ? `<div class="summary-foot"><a class="summary-auth-link" href="https://mcp.zapier.com/" target="_blank" rel="noopener noreferrer">Manage in Zapier</a></div>`
              : ''
          }
        </article>`;
    })
    .join('');
}

function getSummaryById(id) {
  return (appState?.summaries || []).find((s) => s.id === id) || null;
}

/**
 * Opens the Office Inspector popover with rich live summaries & status
 * when clicking Boss, AI Manager, Janitor, or any of the 10 specialists.
 */
function openOfficeInspector(entityId) {
  const panel = $('officeInspector');
  if (!panel || !appState) return;

  const setPanel = ({ role, name, headline, details = [], runId = null }) => {
    $('oiRole').textContent = role;
    $('oiName').textContent = name;
    $('oiHeadline').textContent = headline;
    $('oiDetails').innerHTML = details.map((d) => `<li>${esc(d)}</li>`).join('');
    $('oiActions').innerHTML = runId
      ? `<button type="button" class="send-btn" data-office-run-now="${esc(runId)}">Run Task Now</button>`
      : '';
    panel.hidden = false;
  };

  if (entityId === 'boss') {
    const activeCount = appState.stats?.activeAgents ?? 10;
    const summaries = (appState.summaries || []).filter((s) => s.status === 'connected');
    return setPanel({
      role: 'Executive Overview',
      name: 'Boss',
      headline: `${activeCount} AI specialists active across the office. ${summaries.length} platforms synced.`,
      details: summaries.map((s) => `${s.platform}: ${s.headline}`)
    });
  }

  if (entityId === 'manager') {
    const working = [...runningAgents].map((id) => getAgent(id)?.short_name || id);
    return setPanel({
      role: 'Operations Director',
      name: 'AI Manager',
      headline: working.length
        ? `Currently overseeing ${working.join(', ')}.`
        : 'All departments running smoothly. Ready to call a Meeting Room sync on your next order.',
      details: [
        'Enforces creator-before-poster workflow (TikTok, FB Reels & Discord wait for creators).',
        'Coordinates team briefings in the Meeting Room whenever you speak an instruction.'
      ]
    });
  }

  if (entityId === 'janitor') {
    return setPanel({
      role: 'Facility Maintenance',
      name: 'Office Janitor',
      headline: 'Keeping the corridors, Gaming Room, Watching Room, and Dining & Pantry spotless.',
      details: ['Patrols all rooms through doors cleanly.', 'Maintains peak office morale for idle bots.']
    });
  }

  const agent = getAgent(entityId);
  if (!agent) return;

  const actor = office.actors?.get(agent.id);
  const statusNow = runningAgents.has(agent.id)
    ? 'Working'
    : !agent.is_enabled
      ? 'Offline'
      : actor?.activity || 'At Workstation';

  // Map specific agents directly to their real live platform summaries!
  const summaryMap = {
    email: 'gmail',
    gcal: 'gcalendar',
    messenger: 'messenger',
    fbreels: 'fb_page',
    fbpage: 'fb_page'
  };
  const linkedSummary = summaryMap[agent.id] ? getSummaryById(summaryMap[agent.id]) : null;

  const details = [];
  if (linkedSummary) {
    details.push(`Live ${linkedSummary.platform}: ${linkedSummary.headline}`);
    (linkedSummary.details || []).slice(0, 3).forEach((d) => details.push(d));
  } else {
    details.push(agent.job);
    details.push(`Latest output: ${agent.sample_result}`);
    if (agent.waiting_for_creators) {
      details.push('Status: Waiting for video creator (2D Story Anim, Affiliate Video, or GTA6 Clipper) to finish first.');
    }
  }

  setPanel({
    role: `${agent.group_name} · ${statusNow}`,
    name: agent.name,
    headline: linkedSummary ? linkedSummary.headline : agent.job,
    details,
    runId: agent.is_enabled ? agent.id : null
  });
}

function renderMobileOfficeFeed() {
  const feed = $('officeMobileFeed');
  if (!feed || !appState) return;
  const rows = (appState.agents || []).map((a) => {
    const isRun = runningAgents.has(a.id);
    const actor = office.actors?.get(a.id);
    const activity = isRun
      ? 'Working'
      : !a.is_enabled
        ? 'Off'
        : actor?.activity
          ? actor.activity
          : a.waiting_for_creators
            ? 'Waiting for creator'
            : 'At desk';
    return `
      <div class="mob-agent-row">
        <div class="mob-agent-left">
          <span class="row-dot" style="--c:${esc(a.color)}"></span>
          <span class="mob-agent-name">${esc(a.short_name)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:10px">
          <span class="mob-agent-state">${esc(activity)}</span>
          <button type="button" class="text-btn accent" data-office-tap="${esc(a.id)}" ${!a.is_enabled || isRun ? 'disabled' : ''}>Run</button>
        </div>
      </div>`;
  });
  feed.innerHTML = rows.join('');
}

function applyState(state) {
  appState = state;
  renderSummaries();
  office.render(state.agents, runningAgents);
  renderMobileOfficeFeed();

  voice.setVoiceEnabled(state.settings.voice_enabled);
  voice.setElevenLabsReady(Boolean(state.settings.elevenlabs_configured));
}

async function handleCommand(text) {
  const clean = String(text || '').trim();
  if (!clean) return;
  orb.pulseBurst();
  office.callTeamMeeting(clean);
  showPopupCircle('Thinking', [], clean);

  try {
    const res = await api.sendCommand(clean);
    if (res.triggeredAgents?.length) {
      res.triggeredAgents.forEach((id) => {
        runningAgents.add(id);
        office.setAgentBubble(id, 'Working...', 99999);
      });
      const names = res.triggeredAgents.map((id) => getAgent(id)?.short_name || id);
      showPopupCircle('Working', names, res.reply);
      office.render(appState?.agents || [], runningAgents);

      setTimeout(() => {
        res.triggeredAgents.forEach((id) => {
          runningAgents.delete(id);
          const a = getAgent(id);
          office.setAgentBubble(id, a ? a.sample_result.split('.')[0] : 'Done!', 6500);
        });
        office.render(appState?.agents || [], runningAgents);
        schedulePopupHide(2600);
      }, 1600);
    } else {
      showPopupCircle('Main Brain', [], res.reply);
      schedulePopupHide(4200);
    }

    applyState(res.state);
    voice.speak(res.reply);
  } catch (err) {
    showPopupCircle('Notice', [], err.message);
    schedulePopupHide(3000);
  }
}

async function handleRunAgent(agentId) {
  if (runningAgents.has(agentId)) return;
  const agent = getAgent(agentId);
  if (agent && !agent.is_enabled) {
    office.setBossBubble(`${agent.short_name} is off`);
    voice.speak(`${agent.name} is switched off.`);
    return;
  }

  runningAgents.add(agentId);
  orb.pulseBurst();
  office.setBossBubble(`Assigned ${agent?.short_name || agentId}`);
  office.setAgentBubble(agentId, 'Working...', 99999);
  office.render(appState?.agents || [], runningAgents);

  try {
    const res = await api.runAgent(agentId);
    setTimeout(() => {
      runningAgents.delete(agentId);
      office.setAgentBubble(agentId, res.agent.sample_result.split('.')[0], 6500);
      office.setBossBubble(`${res.agent.short_name} finished!`);
      applyState(res.state);
      voice.speak(res.reply);
    }, 1000);
  } catch (err) {
    runningAgents.delete(agentId);
    if (err.data?.state) applyState(err.data.state);
    office.render(appState?.agents || [], runningAgents);
    if (err.data?.blocked) {
      office.setAgentBubble(agentId, 'Waiting for creator!', 5500);
      office.setBossBubble('Creator must finish first');
      voice.speak(err.message);
    }
  }
}

// Home Orb & Voice Controls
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

$('officeZoomBtn')?.addEventListener('click', () => {
  const frame = $('officeFrame');
  if (!frame) return;
  const zoomed = frame.classList.toggle('zoomed');
  $('officeZoomBtn').textContent = zoomed ? 'Fit Screen' : 'Zoom & Pan';
});

$('oiClose')?.addEventListener('click', () => {
  if ($('officeInspector')) $('officeInspector').hidden = true;
});

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-office-tap]');
  if (btn) openOfficeInspector(btn.dataset.officeTap);

  const runBtn = e.target.closest('[data-office-run-now]');
  if (runBtn) {
    if ($('officeInspector')) $('officeInspector').hidden = true;
    handleRunAgent(runBtn.dataset.officeRunNow);
  }
});

// Keep mobile live status feed synced every 2.5s while on Office page
setInterval(() => {
  if (appState && !$('page-team')?.hidden) renderMobileOfficeFeed();
}, 2500);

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

// --- Instant 3-Page Router (Home, Office, Summary) ---
const VALID_PAGES = new Set(['home', 'team', 'summary']);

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
  } catch {
    showPopupCircle('Offline', [], 'Could not connect to Main Brain server.');
  }

  voice.armAlwaysOn(true);
  const ensureHandsFree = () => {
    voice.unlockAudio();
    voice.armAlwaysOn(true);
  };
  document.addEventListener('pointerdown', ensureHandsFree, { once: true });
  document.addEventListener('keydown', ensureHandsFree, { once: true });
}

boot();
