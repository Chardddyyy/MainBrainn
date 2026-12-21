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
let pendingHomeEmail = null;

// --- Native Device Notifications (Auto-Enabled on macOS / Windows / Android) ---
let notifPrompted = false;
async function enableDeviceNotifications() {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied' || notifPrompted) return false;
  notifPrompted = true;
  try {
    const perm = await Notification.requestPermission();
    return perm === 'granted';
  } catch {
    return false;
  }
}

function notifyDevice(title, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const n = new Notification(title, {
      body: String(body || '').slice(0, 180),
      tag: 'main-brain-alert'
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    // Ignore on restricted contexts
  }
}

function showHomeApprovalCard(draft) {
  const card = $('homeApprovalCard');
  if (!card || !draft) return;
  pendingHomeEmail = draft;
  card.elements.to.value = draft.to || '';
  card.elements.subject.value = draft.subject || '';
  card.elements.body.value = draft.body || '';
  card.hidden = false;
  notifyDevice('Approval Needed · Real Gmail', `Ready to send email to ${draft.to}: "${draft.subject}"`);
}

function hideHomeApprovalCard() {
  pendingHomeEmail = null;
  const card = $('homeApprovalCard');
  if (card) card.hidden = true;
}

async function approveAndSendHomeEmail() {
  const card = $('homeApprovalCard');
  if (!card || card.hidden) return;
  const btn = card.querySelector('button[type="submit"]');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Sending...';
  }
  try {
    const to = card.elements.to.value.trim();
    const subject = card.elements.subject.value.trim();
    const body = card.elements.body.value.trim();
    const res = await api.sendRealEmail({ to, subject, body });
    hideHomeApprovalCard();
    applyState(res.state);
    office.setAgentBubble('email', 'Email Sent!', 7000);
    office.setBossBubble('Email Delivered!');
    showPopupCircle('Email Sent', ['Email Priority'], res.reply);
    schedulePopupHide(4000);
    notifyDevice('Main Brain · Email Sent', `Delivered to ${to}: "${subject}"`);
    voice.speak(res.reply);
  } catch (err) {
    showPopupCircle('Notice', [], err.message || 'Could not send email.');
    schedulePopupHide(3500);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Approve & Send Email';
    }
  }
}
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

        // Voice approval / cancellation when a Gmail draft is awaiting Master's confirmation!
        if (pendingHomeEmail && /\b(yes|yeah|yep|approve|approved|send|send it|confirm|go ahead|do it)\b/i.test(res.transcript)) {
          $('cmdInput').value = '';
          await approveAndSendHomeEmail();
          return;
        }
        if (pendingHomeEmail && /\b(no|cancel|stop|never mind|abort|discard)\b/i.test(res.transcript)) {
          $('cmdInput').value = '';
          hideHomeApprovalCard();
          showPopupCircle('Cancelled', [], 'Understood, Master. Email draft cancelled.');
          schedulePopupHide(2800);
          return;
        }

        office.callTeamMeeting(res.transcript, 30000);
      }

      voice.keepAwake(10000);
      orb.pulseBurst();

      if (res.action === 'meeting') {
        office.callTeamMeeting('Team Meeting', (res.meetingSeconds || 30) * 1000);
        showPopupCircle('Team Meeting', ['Boss', 'AI Manager'], res.reply);
        notifyDevice('Main Brain · Team Meeting (30s)', 'All agents are meeting in the Meeting Room for 30 seconds before returning to work.');
        schedulePopupHide(4500);
      } else if (res.triggeredAgents?.length) {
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
      if (res.pendingAction?.type === 'send_email') {
        showHomeApprovalCard(res.pendingAction);
      }
      // Automatically clear the chat text box after executing Master's spoken command
      $('cmdInput').value = '';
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
      micBtn.classList.add('listening');
      micBtn.setAttribute('aria-pressed', 'true');
      micLabel.textContent = 'Stop';
      $('cmdInput').placeholder = 'Thinking...';
    } else if (state === 'speaking') {
      micBtn.classList.add('listening');
      micBtn.setAttribute('aria-pressed', 'true');
      micLabel.textContent = 'Stop';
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

function renderNotifItems(items = []) {
  return items
    .map((entry) => {
      if (entry && typeof entry === 'object') {
        return `
          <li>
            <div class="notif-top">
              <span class="notif-who">${esc(entry.who || 'Update')}</span>
              <span class="notif-time">${esc(entry.time || '')}</span>
            </div>
            <div class="notif-text">${esc(entry.text || '')}</div>
          </li>`;
      }
      return `<li><div class="notif-text">${esc(entry)}</div></li>`;
    })
    .join('');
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
      const rowsHtml = renderNotifItems(item.details || []);

      return `
        <article class="summary-card">
          <div class="summary-head">
            <span class="summary-platform">${esc(item.platform)}</span>
            <span class="summary-status${connected ? ' connected' : ''}">
              ${connected ? 'Connected' : 'Pending'}
            </span>
          </div>
          <p class="summary-headline">${esc(item.headline)}</p>
          ${rowsHtml ? `<ul class="summary-items">${rowsHtml}</ul>` : ''}
        </article>`;
    })
    .join('');
}

function getSummaryById(id) {
  return (appState?.summaries || []).find((s) => s.id === id) || null;
}

/**
 * Opens the Office Inspector popover with rich live summaries, facilitation status,
 * and next-planned office duties when clicking Boss, AI Manager, Janitor, Coffee Rover,
 * or any of the 10 specialists.
 */
function openOfficeInspector(entityId, pendingAction = null) {
  const panel = $('officeInspector');
  if (!panel || !appState) return;
  if (!entityId) {
    panel.hidden = true;
    return;
  }

  const setPanel = ({ role, name, headline, details = [], runId = null, taskPlaceholder = '', extraActionHtml = '', pendingAction = null }) => {
    $('oiRole').textContent = role;
    $('oiName').textContent = name;
    $('oiHeadline').textContent = headline;
    $('oiDetails').innerHTML = renderNotifItems(details);
    const confirmEmailHtml =
      pendingAction?.type === 'send_email'
        ? `
        <form class="oi-confirm-box" id="oiConfirmEmailForm">
          <div class="oi-confirm-title">Ready to Send Real Gmail</div>
          <input type="email" name="to" class="oi-task-input" value="${esc(pendingAction.to)}" required placeholder="Recipient email" />
          <input type="text" name="subject" class="oi-task-input" value="${esc(pendingAction.subject)}" required placeholder="Subject" />
          <textarea name="body" class="oi-task-textarea" rows="3" required placeholder="Message">${esc(pendingAction.body)}</textarea>
          <button type="submit" class="speak-btn oi-send-real-btn">Confirm & Send Email</button>
        </form>`
        : '';
    $('oiActions').innerHTML =
      confirmEmailHtml +
      (runId
        ? `
        <form class="oi-task-form" data-office-task-form="${esc(runId)}">
          <input type="text" class="oi-task-input" name="task" autocomplete="off" placeholder="${esc(taskPlaceholder || `Give ${name} a task...`)}" />
          <button type="submit" class="send-btn">Assign</button>
        </form>
        <button type="button" class="text-btn accent" data-office-run-now="${esc(runId)}">Quick Run Default</button>
      `
        : extraActionHtml);
    panel.hidden = false;
  };

  if (entityId === 'boss') {
    const activeCount = appState.stats?.activeAgents ?? 10;
    const totalRuns = appState.stats?.totalRuns ?? 0;
    const summaries = appState.summaries || [];
    return setPanel({
      role: `Executive Command · ${office.getRoomLabel(office.boss?.room)}`,
      name: 'Boss',
      headline: `${activeCount} AI specialists active · ${totalRuns} completed runs across your office.`,
      details: [
        ...summaries.map((s) => ({
          who: s.platform,
          time: s.status === 'connected' ? 'Live' : 'Pending',
          text: s.headline
        })),
        {
          who: 'Next Action',
          time: 'Ready',
          text: 'Awaiting your next voice or text command to convene the Meeting Room.'
        }
      ]
    });
  }

  if (entityId === 'manager') {
    const agents = appState.agents || [];
    const working = agents.filter((a) => runningAgents.has(a.id));
    const waiting = agents.filter((a) => !runningAgents.has(a.id) && a.waiting_for_creators);
    const completedCount = agents.filter((a) => a.run_count > 0).length;

    const agentRows = agents.map((a) => {
      const actor = office.actors?.get(a.id);
      const stateTag = runningAgents.has(a.id)
        ? 'Working'
        : !a.is_enabled
          ? 'Offline'
          : a.waiting_for_creators
            ? 'Waiting Creator'
            : actor?.activity || (a.run_count > 0 ? `Completed (${a.run_count})` : 'Standby');
      const taskNote = runningAgents.has(a.id)
        ? `Actively executing: ${a.job}`
        : a.waiting_for_creators
          ? 'Queued — will auto-unblock once creator finishes video.'
          : a.run_count > 0
            ? `Last completed: ${a.sample_result}`
            : `Ready in ${office.getRoomLabel(actor?.room)} — next duty: ${a.job}`;
      return { who: a.short_name, time: stateTag, text: taskNote };
    });

    return setPanel({
      role: `Team Facilitator · ${office.getRoomLabel(office.manager?.room)}`,
      name: 'AI Manager',
      headline: working.length
        ? `Facilitating ${working.length} active agent${working.length > 1 ? 's' : ''} (${completedCount}/${agents.length} have completed runs).`
        : `All ${agents.length} agents monitored · ${completedCount} completed, ${waiting.length} waiting on creators.`,
      details: agentRows,
      extraActionHtml: '<button type="button" class="send-btn" data-office-facilitate-all="1">Call Team Check-In</button>'
    });
  }

  if (entityId === 'janitor') {
    const isMoving = (office.janitor?.path?.length || 0) > 0;
    const roomNow = office.getRoomLabel(office.janitor?.room);
    const currentDuty = office.janitor?.currentDuty || 'Sweeping office corridors';
    const nextDuty = office.janitor?.nextDuty || 'Polishing Meeting Room table';
    return setPanel({
      role: `Facility Care · ${roomNow}`,
      name: 'Office Janitor',
      headline: isMoving
        ? `Currently on duty: ${currentDuty}.`
        : `On brief standby in ${roomNow} between cleaning rounds.`,
      details: [
        {
          who: 'Current Activity',
          time: isMoving ? 'In Progress' : 'Standby',
          text: isMoving
            ? currentDuty
            : `Finished cleaning ${roomNow} and inspecting floors before heading to the next room.`
        },
        {
          who: 'Next Planned Duty',
          time: 'Up Next',
          text: nextDuty
        },
        {
          who: 'Daily Route',
          time: 'Schedule',
          text: 'Dining & Pantry → Gaming Room → Watching Room → Meeting Room → Command Center → Video Studio.'
        }
      ]
    });
  }

  if (entityId === 'rover') {
    return setPanel({
      role: 'Autonomous Logistics · Central Corridor',
      name: 'Coffee Rover',
      headline: 'Delivering fresh espresso and snacks between Dining & Pantry, Studio, and Boss Suite.',
      details: [
        {
          who: 'Current Activity',
          time: 'En Route',
          text: 'Cruising the central hallway with fresh coffee cups for active agents.'
        },
        {
          who: 'Next Planned Duty',
          time: 'Up Next',
          text: 'Return to Dining & Pantry to refill espresso tray and check Boss Suite.'
        }
      ]
    });
  }

  const agent = getAgent(entityId);
  if (!agent) return;

  const actor = office.actors?.get(agent.id);
  const roomNow = office.getRoomLabel(actor?.room);
  const isWorking = runningAgents.has(agent.id);
  const statusNow = isWorking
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
    (linkedSummary.details || []).forEach((d) => details.push(d));
  }

  // Show produced drafts/storyboards created by this agent (e.g., 2D Animator, Affiliate Video, GTA 6 Clipper)
  const createdDrafts = (appState.queue || []).filter((q) => q.created_by === agent.id);
  for (const draft of createdDrafts.slice(0, 4)) {
    const platList = Array.isArray(draft.platforms) && draft.platforms.length ? ` · For: ${draft.platforms.join(', ')}` : '';
    details.push({
      who: 'Produced Draft',
      time: String(draft.status || 'draft').toUpperCase(),
      text: `${draft.title}${platList}`
    });
  }

  // Always show what this agent is doing RIGHT NOW and what they will do NEXT in the office
  const breakNotes = {
    Gaming: `Playing a quick match in ${roomNow} while waiting for the next assignment.`,
    Watching: `Watching reference clips in ${roomNow} to stay sharp between tasks.`,
    Eating: `Having a meal break in ${roomNow} before returning to the workstation.`,
    Coffee: `Grabbing fresh coffee in ${roomNow} before the next run.`,
    Break: `Resting in ${roomNow} (currently switched offline).`
  };
  details.push({
    who: 'Office Activity',
    time: statusNow,
    text: isWorking
      ? `Actively working at ${roomNow}: ${agent.job}`
      : breakNotes[statusNow] || `On standby at ${roomNow}, ready for your next command.`
  });

  details.push({
    who: 'Next Planned Duty',
    time: agent.waiting_for_creators ? 'Queued' : 'Ready',
    text: agent.waiting_for_creators
      ? 'Waiting for a video creator (2D Story Anim, Affiliate Video, or GTA6 Clipper) to finish before posting.'
      : `Will head back to workstation to: ${agent.job}`
  });

  // Also include recent timestamped logs for this specific agent!
  const agentLogs = (appState.logs || [])
    .filter((l) => l.actor === agent.name || l.actor === agent.short_name)
    .slice(0, 3);
  for (const log of agentLogs) {
    const timeStr = String(log.created_at || '').split(' ')[1]?.slice(0, 5) || 'Recent';
    details.push({ who: agent.short_name, time: timeStr, text: log.message });
  }

  const taskHints = {
    email: 'e.g. Send email to johnpaul@gmail.com about...',
    gcal: 'e.g. Check tomorrow schedule or add meeting...',
    messenger: 'e.g. Draft auto-reply for Aprosopo inbox...',
    fbpage: 'e.g. Draft IT portfolio post for Facebook...',
    fbreels: 'e.g. Prepare Reels caption for latest video...',
    tiktok: 'e.g. Draft TikTok affiliate hook & hashtags...',
    discord: 'e.g. Prepare Discord community announcement...',
    anim2d: 'e.g. Write 2D animation story about...',
    affil: 'e.g. Create affiliate promo script for...',
    gta6: 'e.g. Clip top GTA 6 trailer moments...'
  };

  setPanel({
    role: `${agent.group_name} · ${statusNow} · ${roomNow}`,
    name: agent.name,
    headline: linkedSummary ? linkedSummary.headline : agent.job,
    details,
    runId: agent.is_enabled ? agent.id : null,
    taskPlaceholder: taskHints[agent.id] || `Give ${agent.short_name} a task...`,
    pendingAction
  });
}

function applyTheme(theme) {
  const mode = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = mode;
  try {
    localStorage.setItem('mainbrain_theme', mode);
  } catch {
    // Ignore storage restriction
  }
  document.querySelectorAll('[data-theme-pick]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.themePick === mode);
  });
}

let settingsToastTimer = null;
function showSettingsToast(msg, isError = false) {
  const el = $('settingsToast');
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle('error', isError);
  el.hidden = false;
  clearTimeout(settingsToastTimer);
  settingsToastTimer = setTimeout(() => {
    el.hidden = true;
  }, 3200);
}

function renderSettingsModal() {
  if (!appState) return;
  const { profile, mcpConnections = [], aiSkills = [], settings = {} } = appState;

  // 1. Account / Profile
  if (profile) {
    $('accountStatusBanner').textContent = `Signed in as ${profile.name} (${profile.email}) · AI calls you "${profile.title}".`;
    $('accName').value = profile.name || '';
    $('accEmail').value = profile.email || '';
    $('accTitle').value = profile.title || 'Master';
    $('accPasswordWrap').hidden = true;
    $('accPassword').required = false;
    $('accSubmitBtn').textContent = 'Save Profile';
  } else {
    $('accountStatusBanner').textContent = 'Create your local account first so your profile and platform MCPs are saved securely.';
    $('accPasswordWrap').hidden = false;
    $('accPassword').required = true;
    $('accSubmitBtn').textContent = 'Create Account';
  }

  // 2. MCP Platforms
  $('mcpAccountHint').innerHTML = profile
    ? 'Edit any platform MCP endpoint below and click <strong>Save</strong>, or click <strong>Open Platform ↗</strong> to go directly to that system.'
    : 'Tip: Create your account in the <strong>Account</strong> tab first, then connect or customize your platform MCPs below.';

  $('mcpList').innerHTML = mcpConnections
    .map((m) => {
      const isConn = m.status === 'connected';
      const safeLaunch = /^https?:\/\//i.test(m.launch_url || '') ? m.launch_url : '';
      return `
        <div class="mcp-item">
          <div class="mcp-item-head">
            <span class="mcp-item-title">${esc(m.platform)}</span>
            <div style="display:flex;align-items:center;gap:10px">
              ${safeLaunch ? `<a class="mcp-open-link" href="${esc(safeLaunch)}" target="_blank" rel="noopener noreferrer">Open Platform ↗</a>` : ''}
              <span class="summary-status${isConn ? ' connected' : ''}">${isConn ? 'Connected' : 'Not Connected'}</span>
            </div>
          </div>
          <p class="mcp-guide">${esc(m.guide)}</p>
          <form class="mcp-row-controls" data-mcp-form="${esc(m.id)}">
            <input type="text" class="mcp-url-input" name="mcp_url" value="${esc(m.mcp_url || '')}" placeholder="https://... or mcp://..." />
            <button type="submit" class="send-btn">Save</button>
          </form>
        </div>`;
    })
    .join('');

  // 3. Theme
  applyTheme(settings.theme || 'dark');

  // 4. AI Skills
  $('skillsList').innerHTML = aiSkills.length
    ? aiSkills
        .map(
          (sk) => `
        <div class="skill-item">
          <div class="skill-item-head">
            <label class="skill-item-left">
              <input type="checkbox" data-skill-toggle="${sk.id}" ${sk.is_enabled ? 'checked' : ''} />
              <div>
                <span class="mcp-item-title">${esc(sk.name)}</span>
                <p class="skill-desc">${esc(sk.description)}</p>
              </div>
            </label>
            <button type="button" class="text-btn" data-skill-delete="${sk.id}">Remove</button>
          </div>
        </div>`
        )
        .join('')
    : '<p class="empty-note">No custom skills yet. Add one above so your AI can learn it.</p>';

  // 5. Special Instructions
  $('alwaysEnglishToggle').checked = Boolean(settings.always_english);
  $('specialInstructionsInput').value = settings.ai_special_instructions || '';
}

function openSettingsModal(tab = 'account') {
  const modal = $('settingsModal');
  if (!modal) return;
  renderSettingsModal();
  switchSettingsTab(tab);
  modal.hidden = false;
}

function closeSettingsModal() {
  const modal = $('settingsModal');
  if (modal) modal.hidden = true;
}

function switchSettingsTab(tabName) {
  document.querySelectorAll('.s-tab[data-stab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.stab === tabName);
  });
  document.querySelectorAll('.s-pane[data-spane]').forEach((pane) => {
    pane.hidden = pane.dataset.spane !== tabName;
  });
}

function updateAvatarBadge(profile) {
  const el = $('avatarInitials');
  if (!el) return;
  if (profile?.name) {
    const parts = profile.name.trim().split(/\s+/);
    const initials = (parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '');
    el.textContent = initials.toUpperCase() || 'U';
    $('settingsBtn')?.setAttribute('title', `${profile.name} — Open Settings`);
  }
}

function applyState(state) {
  appState = state;
  renderSummaries();
  office.render(state.agents, runningAgents);
  applyTheme(state.settings?.theme || 'dark');
  updateAvatarBadge(state.profile);
  if ($('settingsModal') && !$('settingsModal').hidden) {
    renderSettingsModal();
  }

  voice.setVoiceEnabled(state.settings.voice_enabled);
  voice.setElevenLabsReady(Boolean(state.settings.elevenlabs_configured));
}

async function handleCommand(text) {
  const clean = String(text || '').trim();
  if (!clean) return;

  // Voice or text approval while an email draft is awaiting Master's confirmation!
  if (pendingHomeEmail && /^(yes|yeah|yep|approve|approved|send|send it|confirm|go ahead|do it|ok|okay)\b/i.test(clean)) {
    await approveAndSendHomeEmail();
    return;
  }
  if (pendingHomeEmail && /^(no|cancel|stop|never mind|abort|discard)\b/i.test(clean)) {
    hideHomeApprovalCard();
    showPopupCircle('Cancelled', [], 'Understood, Master. Email draft cancelled.');
    schedulePopupHide(2800);
    voice.speak('Understood, Master. Email draft cancelled.');
    return;
  }

  orb.pulseBurst();
  office.callTeamMeeting(clean, 30000);
  showPopupCircle('Thinking', [], clean);

  try {
    const res = await api.sendCommand(clean);
    if (res.action === 'meeting') {
      office.callTeamMeeting('Team Meeting', (res.meetingSeconds || 30) * 1000);
      showPopupCircle('Team Meeting', ['Boss', 'AI Manager'], res.reply);
      notifyDevice('Main Brain · Team Meeting (30s)', 'All agents are meeting in the Meeting Room for 30 seconds before returning to work.');
      schedulePopupHide(4500);
    } else if (res.triggeredAgents?.length) {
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
    if (res.pendingAction?.type === 'send_email') {
      showHomeApprovalCard(res.pendingAction);
    }
    voice.speak(res.reply);
  } catch (err) {
    showPopupCircle('Notice', [], err.message);
    schedulePopupHide(3000);
  }
}

async function handleRunAgent(agentId, customTask = '') {
  if (runningAgents.has(agentId)) return;
  const agent = getAgent(agentId);
  if (agent && !agent.is_enabled) {
    office.setBossBubble(`${agent.short_name} is off`);
    voice.speak(`${agent.name} is switched off.`);
    return;
  }

  runningAgents.add(agentId);
  orb.pulseBurst();
  office.setBossBubble(customTask ? `Task -> ${agent?.short_name || agentId}` : `Assigned ${agent?.short_name || agentId}`);
  office.setAgentBubble(agentId, customTask ? customTask.slice(0, 18) : 'Working...', 99999);
  office.render(appState?.agents || [], runningAgents);

  try {
    const res = await api.runAgent(agentId, customTask);
    setTimeout(() => {
      runningAgents.delete(agentId);
      office.setAgentBubble(agentId, (res.reply || res.agent.sample_result).slice(0, 22), 7500);
      office.setBossBubble(`${res.agent.short_name} finished!`);
      applyState(res.state);
      // Re-open the inspector with the fresh custom task result & confirm box if user is on Office page
      if ((customTask || res.pendingAction) && !document.querySelector('#page-team')?.hidden) {
        openOfficeInspector(agentId, res.pendingAction || null);
      }
      voice.speak(res.reply);
    }, 900);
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

$('haCancelBtn')?.addEventListener('click', () => hideHomeApprovalCard());
$('homeApprovalCard')?.addEventListener('submit', (e) => {
  e.preventDefault();
  approveAndSendHomeEmail();
});

$('oiClose')?.addEventListener('click', () => {
  if ($('officeInspector')) $('officeInspector').hidden = true;
});

// Clicking anywhere outside the open Office Inspector box automatically closes it
document.addEventListener('click', (e) => {
  const panel = $('officeInspector');
  if (!panel || panel.hidden) return;
  if (panel.contains(e.target)) return;
  if (e.target === $('officeCanvas')) return; // Canvas click handler opens another agent or closes on empty space
  panel.hidden = true;
});

$('settingsBtn')?.addEventListener('click', () => openSettingsModal(appState?.profile ? 'mcp' : 'account'));
$('settingsCloseBtn')?.addEventListener('click', () => closeSettingsModal());
$('settingsModal')?.addEventListener('click', (e) => {
  if (e.target === $('settingsModal')) closeSettingsModal();
});

document.addEventListener('click', async (e) => {
  const stab = e.target.closest('.s-tab[data-stab]');
  if (stab) {
    switchSettingsTab(stab.dataset.stab);
    return;
  }

  const themePick = e.target.closest('[data-theme-pick]');
  if (themePick) {
    const mode = themePick.dataset.themePick;
    applyTheme(mode);
    try {
      const res = await api.updateSettings({ theme: mode });
      applyState(res.state);
      showSettingsToast(`Switched to ${mode === 'light' ? 'Light' : 'Dark'} theme.`);
    } catch (err) {
      showSettingsToast(err.message, true);
    }
    return;
  }

  const delSkill = e.target.closest('[data-skill-delete]');
  if (delSkill) {
    try {
      const res = await api.deleteSkill(Number(delSkill.dataset.skillDelete));
      applyState(res.state);
      showSettingsToast('Skill removed.');
    } catch (err) {
      showSettingsToast(err.message, true);
    }
    return;
  }
});

document.addEventListener('change', async (e) => {
  const toggle = e.target.closest('[data-skill-toggle]');
  if (toggle) {
    try {
      const res = await api.toggleSkill(Number(toggle.dataset.skillToggle), toggle.checked);
      applyState(res.state);
      showSettingsToast(`Skill ${toggle.checked ? 'enabled' : 'disabled'}.`);
    } catch (err) {
      showSettingsToast(err.message, true);
    }
  }
});

$('accountForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    name: $('accName').value.trim(),
    email: $('accEmail').value.trim(),
    title: $('accTitle').value.trim() || 'Master',
    password: $('accPassword').value
  };
  try {
    const res = appState?.profile
      ? await api.updateProfile(payload)
      : await api.createAccount(payload);
    $('accPassword').value = '';
    applyState(res.state);
    showSettingsToast(appState?.profile ? 'Profile saved!' : 'Account created! You can now configure MCP Platforms.');
  } catch (err) {
    showSettingsToast(err.message, true);
  }
});

$('addSkillForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('skillNameInput').value.trim();
  const description = $('skillDescInput').value.trim();
  if (!name || !description) return;
  try {
    const res = await api.addSkill({ name, description });
    $('skillNameInput').value = '';
    $('skillDescInput').value = '';
    applyState(res.state);
    showSettingsToast(`AI learned "${name}"!`);
  } catch (err) {
    showSettingsToast(err.message, true);
  }
});

$('rulesForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const res = await api.updateSettings({
      always_english: $('alwaysEnglishToggle').checked,
      ai_special_instructions: $('specialInstructionsInput').value.trim()
    });
    applyState(res.state);
    showSettingsToast('AI special instructions saved!');
  } catch (err) {
    showSettingsToast(err.message, true);
  }
});

document.addEventListener('submit', async (e) => {
  const mcpForm = e.target.closest('[data-mcp-form]');
  if (mcpForm) {
    e.preventDefault();
    const id = mcpForm.dataset.mcpForm;
    const mcp_url = mcpForm.elements.mcp_url.value.trim();
    try {
      const res = await api.updateMcp(id, { mcp_url });
      applyState(res.state);
      showSettingsToast(`Saved ${res.mcp.platform} MCP settings.`);
    } catch (err) {
      showSettingsToast(err.message, true);
    }
    return;
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if ($('settingsModal') && !$('settingsModal').hidden) closeSettingsModal();
    if ($('officeInspector') && !$('officeInspector').hidden) $('officeInspector').hidden = true;
  }
});

document.addEventListener('submit', async (e) => {
  const emailForm = e.target.closest('#oiConfirmEmailForm');
  if (emailForm) {
    e.preventDefault();
    const btn = emailForm.querySelector('button[type="submit"]');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Sending...';
    }
    try {
      const res = await api.sendRealEmail({
        to: emailForm.elements.to.value.trim(),
        subject: emailForm.elements.subject.value.trim(),
        body: emailForm.elements.body.value.trim()
      });
      applyState(res.state);
      office.setAgentBubble('email', 'Email Sent!', 7000);
      office.setBossBubble('Email Delivered!');
      openOfficeInspector('email');
      voice.speak(res.reply);
    } catch (err) {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Confirm & Send Email';
      }
      alert(err.message || 'Failed to send email.');
    }
    return;
  }

  const form = e.target.closest('[data-office-task-form]');
  if (!form) return;
  e.preventDefault();
  const agentId = form.dataset.officeTaskForm;
  const input = form.querySelector('.oi-task-input');
  const task = input?.value?.trim() || '';
  if (!task) return;
  if ($('officeInspector')) $('officeInspector').hidden = true;
  handleRunAgent(agentId, task);
});

document.addEventListener('click', (e) => {
  const runBtn = e.target.closest('[data-office-run-now]');
  if (runBtn) {
    if ($('officeInspector')) $('officeInspector').hidden = true;
    handleRunAgent(runBtn.dataset.officeRunNow);
    return;
  }
  const facBtn = e.target.closest('[data-office-facilitate-all]');
  if (facBtn) {
    if ($('officeInspector')) $('officeInspector').hidden = true;
    office.callTeamMeeting('Manager Status Check');
    office.setBossBubble('Checking all agents');
  }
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
  try {
    const savedTheme = localStorage.getItem('mainbrain_theme');
    if (savedTheme === 'light' || savedTheme === 'dark') applyTheme(savedTheme);
  } catch {
    // Ignore
  }
  enableDeviceNotifications();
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
    enableDeviceNotifications();
  };
  document.addEventListener('pointerdown', ensureHandsFree, { once: true });
  document.addEventListener('keydown', ensureHandsFree, { once: true });

  // Auto-refresh live state every 15s so new Gmail, Messenger & Calendar updates appear + alert
  const getKey = (state, id) => {
    const s = (state?.summaries || []).find((x) => x.id === id);
    const top = s?.details?.[0];
    return top ? `${top.who}|${top.time}|${top.text}` : '';
  };
  let lastGmailKey = getKey(appState, 'gmail');
  let lastMessengerKey = getKey(appState, 'messenger');
  let lastCalendarKey = getKey(appState, 'gcalendar');

  setInterval(async () => {
    try {
      const fresh = await api.getState();

      const gmailKey = getKey(fresh, 'gmail');
      if (lastGmailKey && gmailKey && gmailKey !== lastGmailKey) {
        const top = (fresh.summaries || []).find((s) => s.id === 'gmail')?.details?.[0];
        if (top) notifyDevice(`New Gmail · ${top.who}`, top.text);
      }
      if (gmailKey) lastGmailKey = gmailKey;

      const msgKey = getKey(fresh, 'messenger');
      if (lastMessengerKey && msgKey && msgKey !== lastMessengerKey) {
        const top = (fresh.summaries || []).find((s) => s.id === 'messenger')?.details?.[0];
        if (top) notifyDevice(`New Messenger · ${top.who}`, top.text);
      }
      if (msgKey) lastMessengerKey = msgKey;

      const calKey = getKey(fresh, 'gcalendar');
      if (lastCalendarKey && calKey && calKey !== lastCalendarKey) {
        const top = (fresh.summaries || []).find((s) => s.id === 'gcalendar')?.details?.[0];
        if (top) notifyDevice(`Google Calendar · ${top.who}`, `${top.time} — ${top.text}`);
      }
      if (calKey) lastCalendarKey = calKey;

      applyState(fresh);
    } catch {
      // Ignore transient poll errors
    }
  }, 15000);
}

boot();
