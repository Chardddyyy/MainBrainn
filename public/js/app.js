import { api } from './api.js';
import { VoiceOrb3D } from './orb3d.js';
import { VisualOffice } from './office.js';
import { VoiceEngine } from './voice.js';

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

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
  const roleEl = card.querySelector('.oi-role');
  const titleEl = card.querySelector('.ha-title');
  const submitBtn = card.querySelector('button[type="submit"]');
  if (draft.type === 'send_messenger') {
    if (roleEl) roleEl.textContent = 'Awaiting Your Approval · Facebook Page Messenger';
    if (titleEl) titleEl.textContent = `Reply via Aprosopo Page`;
    if (submitBtn) submitBtn.textContent = 'Approve & Send Message';
    card.elements.to.type = 'text';
    card.elements.to.value = draft.recipient_name || '';
    card.elements.subject.required = false;
    card.elements.subject.style.display = 'none';
    card.elements.subject.value = 'Aprosopo Facebook Page';
    card.elements.body.value = draft.text || '';
    card.hidden = false;
    notifyDevice('Approval Needed · FB Messenger', `Ready to message ${draft.recipient_name} via Aprosopo`);
    return;
  }
  if (roleEl) roleEl.textContent = 'Awaiting Your Approval · Real Gmail';
  if (titleEl) titleEl.textContent = 'Confirm Email';
  if (submitBtn) submitBtn.textContent = 'Approve & Send Email';
  card.elements.to.type = 'email';
  card.elements.to.value = draft.to || '';
  card.elements.subject.required = true;
  card.elements.subject.style.display = '';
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
  const isMessenger = pendingHomeEmail?.type === 'send_messenger';
  const btn = card.querySelector('button[type="submit"]');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Sending...';
  }
  try {
    if (isMessenger) {
      const recipient_id = pendingHomeEmail.recipient_id;
      const recipient_name = card.elements.to.value.trim() || pendingHomeEmail.recipient_name;
      const text = card.elements.body.value.trim();
      const res = await api.sendRealMessenger({ recipient_id, recipient_name, text });
      hideHomeApprovalCard();
      applyState(res.state);
      office.setAgentBubble('messenger', 'Reply Sent!', 7000);
      office.setBossBubble('Messenger Sent!');
      showPopupCircle('Message Sent', ['Messenger'], res.reply);
      schedulePopupHide(4000);
      notifyDevice('Main Brain · Messenger Sent', `Sent to ${recipient_name} via Aprosopo Page`);
      return;
    }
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
    showPopupCircle('Notice', [], err.message || 'Could not send message.');
    schedulePopupHide(3500);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = isMessenger ? 'Approve & Send Message' : 'Approve & Send Email';
    }
  }
}
let voiceState = 'idle';
let popupHideTimer = null;

// Initialize Global 3D Pink Particle Background + Compact Home Voice Orb
const orb = new VoiceOrb3D($('orb3dContainer'));

// Initialize Realistic Visual AI Office on Office Page (click any room to zoom in; click any staff to inspect!)
const office = new VisualOffice($('officeCanvas'), {
  onSelectAgent: (entityId) => openOfficeInspector(entityId)
});
office.onZoomChange = (roomId, roomLabel) => {
  const btn = $('officeResetZoomBtn');
  if (!btn) return;
  if (roomId) {
    btn.textContent = `← Full Office · ${roomLabel}`;
    btn.hidden = false;
  } else {
    btn.hidden = true;
  }
};

// Maps connected MCP platforms to the AI specialists HR hires into the Office
const MCP_TO_AGENTS = {
  gmail: ['email'],
  gcalendar: ['gcal'],
  fb_page: ['fbpage', 'fbreels'],
  messenger: ['messenger'],
  tiktok: ['tiktok', 'affil'],
  discord: ['discord'],
  zapier: ['anim2d', 'gta6']
};

let lastHiredAgentIds = null;

function getHiredAgents(state) {
  if (!state) return [];
  // Guest accounts with no sign-in have only core staff (Boss, AI Manager, HR, Janitor, Coffee Rover)
  if (!state.profile) return [];
  const hiredSet = new Set();
  for (const mcp of state.mcpConnections || []) {
    if (mcp.status === 'connected') {
      for (const id of MCP_TO_AGENTS[mcp.id] || []) hiredSet.add(id);
    }
  }
  return (state.agents || []).filter((a) => hiredSet.has(a.id));
}

let cmdClearTimer = null;

function scheduleCmdInputClear(ms = 3500) {
  clearTimeout(cmdClearTimer);
  cmdClearTimer = setTimeout(() => {
    const inp = $('cmdInput');
    if (inp && document.activeElement !== inp) {
      inp.value = '';
    }
  }, ms);
}

// Initialize Always-On Wake-Word + Universal Voice Engine ("MainBrain", "Hey Brain", "Hi Brain")
const voice = new VoiceEngine({
  onLiveTranscript: (text) => {
    clearTimeout(cmdClearTimer);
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
          showPopupCircle('Cancelled', [], `Understood, ${appState?.profile?.title || 'Master'}. Email draft cancelled.`);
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
        office.render(getHiredAgents(appState), runningAgents);

        setTimeout(() => {
          res.triggeredAgents.forEach((id) => {
            runningAgents.delete(id);
            const a = getAgent(id);
            office.setAgentBubble(id, a ? a.sample_result.split('.')[0] : 'Done!', 6500);
          });
          office.render(getHiredAgents(appState), runningAgents);
          schedulePopupHide(2600);
        }, 1600);
      } else if (res.reply) {
        showPopupCircle('Main Brain', [], res.reply);
        schedulePopupHide(5000);
      }

      if (res.state) applyState(res.state);
      if (res.pendingAction?.type === 'send_email' || res.pendingAction?.type === 'send_messenger') {
        showHomeApprovalCard(res.pendingAction);
      }
      // Keep the AI-understood transcript visible in #cmdInput for 3.5s so you can verify what it heard, then auto-clear
      if (res.transcript) {
        $('cmdInput').value = res.transcript;
        scheduleCmdInputClear(3500);
      }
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
      clearTimeout(cmdClearTimer);
      $('cmdInput').value = '';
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
      $('cmdInput').placeholder = 'Ask anything';
      const activeNames = [...runningAgents].map((id) => getAgent(id)?.short_name || id);
      showPopupCircle('Speaking', activeNames);
    } else {
      micBtn.classList.remove('listening');
      micBtn.setAttribute('aria-pressed', 'false');
      micLabel.textContent = 'Speak';
      $('cmdInput').placeholder = 'Ask anything';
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

  // Guest accounts have no personal MCP platforms connected yet
  if (!appState.profile) {
    $('summaryList').innerHTML = `
      <article class="summary-card" style="grid-column: 1 / -1;">
        <div class="summary-head">
          <span class="summary-platform">No Connected MCP Platforms Yet</span>
          <span class="summary-status">Guest Mode</span>
        </div>
        <p class="summary-headline">Sign in and connect your platform MCPs (Gmail, Google Calendar, Facebook Pages, Messenger, TikTok, Discord, or Zapier) to see live summaries here.</p>
        <div style="padding-top:6px;">
          <button type="button" class="speak-btn" data-open-mcp-hire="1">Sign In &amp; Connect Apps (MCP)</button>
        </div>
      </article>`;
    return;
  }

  const connectedMcps = (appState.mcpConnections || []).filter((m) => m.status === 'connected');
  if (!connectedMcps.length) {
    $('summaryList').innerHTML = `
      <article class="summary-card" style="grid-column: 1 / -1;">
        <div class="summary-head">
          <span class="summary-platform">No Active MCPs</span>
          <span class="summary-status">0 Connected</span>
        </div>
        <p class="summary-headline">Connect any platform MCP in Settings to start seeing its live summary card here.</p>
        <div style="padding-top:6px;">
          <button type="button" class="speak-btn" data-open-mcp-hire="1">Connect Apps (MCP)</button>
        </div>
      </article>`;
    return;
  }

  const summaryById = new Map((appState.summaries || []).map((s) => [s.id, s]));

  $('summaryList').innerHTML = connectedMcps
    .map((mcp) => {
      const existing = summaryById.get(mcp.id);
      const hiredIds = MCP_TO_AGENTS[mcp.id] || [];
      const hiredNames = hiredIds.map((id) => getAgent(id)?.short_name || id);

      if (existing) {
        const rowsHtml = renderNotifItems(existing.details || []);
        return `
          <article class="summary-card">
            <div class="summary-head">
              <span class="summary-platform">${esc(mcp.platform)}</span>
              <span class="summary-status connected">Connected</span>
            </div>
            <p class="summary-headline">${esc(existing.headline)}</p>
            ${rowsHtml ? `<ul class="summary-items">${rowsHtml}</ul>` : ''}
          </article>`;
      }

      // Dynamic summary card for any other connected MCP (e.g. Zapier MCP Hub, TikTok, Discord)
      const relatedLogs = (appState.logs || [])
        .filter((l) => hiredIds.some((id) => {
          const a = getAgent(id);
          return a && (l.actor === a.name || l.actor === a.short_name);
        }))
        .slice(0, 3)
        .map((l) => ({
          who: l.actor,
          time: String(l.created_at || '').split(' ')[1]?.slice(0, 5) || 'Recent',
          text: l.message
        }));

      const fallbackDetails = relatedLogs.length
        ? relatedLogs
        : [
            {
              who: 'MCP Endpoint',
              time: 'Active',
              text: mcp.mcp_url || 'Connected via Settings'
            },
            {
              who: 'Assigned Agents',
              time: `${hiredNames.length} Hired`,
              text: hiredNames.length ? `${hiredNames.join(', ')} active in your Office.` : 'Ready for automated workflows.'
            }
          ];

      return `
        <article class="summary-card">
          <div class="summary-head">
            <span class="summary-platform">${esc(mcp.platform)}</span>
            <span class="summary-status connected">Connected</span>
          </div>
          <p class="summary-headline">${esc(mcp.guide || `${mcp.platform} MCP connected and active.`)}</p>
          <ul class="summary-items">${renderNotifItems(fallbackDetails)}</ul>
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

  if (entityId === 'hr') {
    const hired = getHiredAgents(appState);
    const totalPossible = (appState.agents || []).length;
    const onboardingList = [...office.onboardingUntil.entries()]
      .filter(([, until]) => until > performance.now())
      .map(([id, until]) => {
        const a = getAgent(id);
        const secs = Math.max(1, Math.ceil((until - performance.now()) / 1000));
        return {
          who: a?.short_name || id,
          time: `${secs}s left`,
          text: 'Completing 30-second HR onboarding before walking to assigned desk.'
        };
      });
    const details = [
      ...onboardingList,
      {
        who: 'Hiring Policy',
        time: `${hired.length}/${totalPossible} Hired`,
        text: hired.length
          ? `Active team hired via connected MCPs: ${hired.map((a) => a.short_name).join(', ')}.`
          : 'No platform MCPs connected yet. Connect Gmail, Calendar, Facebook, Messenger, TikTok, or Discord to hire specialists!'
      },
      {
        who: 'Core Staff',
        time: 'Always On',
        text: 'Boss, AI Manager, HR Director, Office Janitor, and Coffee Rover keep the office running at all times.'
      }
    ];
    return setPanel({
      role: `Human Resources · ${office.getRoomLabel('executive')}`,
      name: 'HR Director',
      headline: onboardingList.length
        ? `Currently onboarding ${onboardingList.length} newly hired agent${onboardingList.length > 1 ? 's' : ''} (30s briefing).`
        : `${hired.length} of ${totalPossible} specialists hired based on your connected MCP platforms.`,
      details,
      extraActionHtml: '<button type="button" class="send-btn" data-open-mcp-hire="1">Hire via Connect Apps (MCP)</button>'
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

const AVATAR_PRESETS = [
  { id: 'preset:alex', label: 'Alex', bg: '#1d4ed8,#7c3aed', skin: '#f3c6a5', hair: '#1e1b24', shirt: '#0f172a', style: 'short', glasses: true },
  { id: 'preset:maya', label: 'Maya', bg: '#db2777,#7c3aed', skin: '#f1c29b', hair: '#3b1f1a', shirt: '#312e81', style: 'long', glasses: false },
  { id: 'preset:kai',  label: 'Kai',  bg: '#0284c7,#10b981', skin: '#d9a17c', hair: '#18181b', shirt: '#134e4a', style: 'spiky', glasses: false },
  { id: 'preset:luna', label: 'Luna', bg: '#7c3aed,#ec4899', skin: '#f7d5bc', hair: '#4c1d95', shirt: '#1e1b4b', style: 'bob', glasses: true },
  { id: 'preset:leo',  label: 'Leo',  bg: '#ea580c,#eab308', skin: '#e8b896', hair: '#52321e', shirt: '#27272a', style: 'curly', glasses: false },
  { id: 'preset:sora', label: 'Sora', bg: '#2563eb,#06b6d4', skin: '#f4ccb0', hair: '#0f172a', shirt: '#1e293b', style: 'bun', glasses: false }
];

function buildAnimatedPersonSvg(p) {
  const [c1, c2] = p.bg.split(',');
  const gradId = `g_${p.id.replace(/[^a-z0-9]/gi, '')}`;
  const hairBack =
    p.style === 'long'
      ? `<path d="M16 28 C16 14 48 14 48 28 L50 52 L14 52 Z" fill="${p.hair}"/>`
      : p.style === 'bob'
        ? `<path d="M16 28 C16 14 48 14 48 28 L47 43 L17 43 Z" fill="${p.hair}"/>`
        : p.style === 'bun'
          ? `<circle cx="32" cy="13" r="7" fill="${p.hair}"/><path d="M18 28 C18 16 46 16 46 28 Z" fill="${p.hair}"/>`
          : '';
  const hairFront =
    p.style === 'spiky'
      ? `<path d="M18 28 C18 16 25 13 30 16 L33 12 L37 16 C43 14 46 19 46 28 C42 22 22 22 18 28 Z" fill="${p.hair}"/>`
      : p.style === 'curly'
        ? `<circle cx="22" cy="21" r="6" fill="${p.hair}"/><circle cx="32" cy="18" r="6.5" fill="${p.hair}"/><circle cx="42" cy="21" r="6" fill="${p.hair}"/>`
        : `<path d="M18 28 C18 16 46 16 46 28 C41 22 24 22 18 28 Z" fill="${p.hair}"/>`;
  const glasses = p.glasses
    ? `<rect x="22" y="28" width="8" height="5.5" rx="2" fill="none" stroke="#e2e8f0" stroke-width="1.4"/><rect x="34" y="28" width="8" height="5.5" rx="2" fill="none" stroke="#e2e8f0" stroke-width="1.4"/><line x1="30" y1="30.5" x2="34" y2="30.5" stroke="#e2e8f0" stroke-width="1.4"/>`
    : '';
  return `<svg class="avatar-person-svg" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs><linearGradient id="${gradId}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs>
    <rect width="64" height="64" fill="url(#${gradId})"/>
    ${hairBack}
    <path d="M14 64 C16 49 48 49 50 64 Z" fill="${p.shirt}"/>
    <rect x="28" y="42" width="8" height="9" rx="3" fill="${p.skin}"/>
    <g class="av-head">
      <circle cx="32" cy="31" r="13.5" fill="${p.skin}"/>
      ${hairFront}
      <g class="av-eyes">
        <circle cx="26.5" cy="31" r="1.8" fill="#111827"/>
        <circle cx="37.5" cy="31" r="1.8" fill="#111827"/>
      </g>
      ${glasses}
      <path d="M28.5 36.8 Q32 39.6 35.5 36.8" fill="none" stroke="#9a5b3c" stroke-width="1.5" stroke-linecap="round"/>
    </g>
  </svg>`;
}

function renderAvatarInto(el, avatarVal) {
  if (!el) return;
  const val = String(avatarVal || 'preset:alex');
  if (val.startsWith('data:image/')) {
    el.style.background = 'transparent';
    el.innerHTML = `<img src="${val}" alt="Avatar" />`;
    return;
  }
  const preset = AVATAR_PRESETS.find((p) => p.id === val) || AVATAR_PRESETS[0];
  el.style.background = 'transparent';
  el.innerHTML = buildAnimatedPersonSvg(preset);
}

function renderSettingsModal() {
  if (!appState) return;
  const { profile, mcpConnections = [], aiSkills = [], knowledgeDocs = [], settings = {} } = appState;
  const activeAvatar = profile?.avatar || settings.user_avatar || 'preset:alex';

  // 1. Account / Profile + 6 Animated People Avatar Picker (1 row on desktop)
  renderAvatarInto($('accountAvatarPreview'), activeAvatar);
  if ($('accountPreviewName')) {
    $('accountPreviewName').textContent = profile ? `${profile.name} (${profile.title})` : 'Guest Account';
  }
  if ($('avatarPresets')) {
    $('avatarPresets').innerHTML = AVATAR_PRESETS.map((p) => {
      const active = activeAvatar === p.id || (activeAvatar === 'preset:initials' && p.id === 'preset:alex');
      return `
        <button type="button" class="avatar-preset-btn${active ? ' active' : ''}" data-avatar-pick="${esc(p.id)}">
          <span class="avatar-circle avatar-mini">${buildAnimatedPersonSvg(p)}</span>
          <span>${esc(p.label)}</span>
        </button>`;
    }).join('');
  }

  if (profile) {
    $('accountStatusBanner').textContent = `${profile.email} · Signed in with full access to connected apps.`;
    $('accName').value = profile.name || '';
    if ($('accUsername')) $('accUsername').value = profile.username || '';
    $('accEmail').value = profile.email || '';
    if ($('accPhone')) $('accPhone').value = profile.phone || '';
    if ($('accBirthday')) $('accBirthday').value = profile.birthday || '';
    if ($('accLocation')) $('accLocation').value = profile.location || '';
    $('accTitle').value = profile.title || 'Master';
    $('accPasswordWrap').hidden = true;
    $('accPassword').required = false;
    if ($('accConfirmPassword')) $('accConfirmPassword').required = false;
    if ($('dictConsentWrap')) $('dictConsentWrap').hidden = true;
    if ($('dictAgreeCheck')) $('dictAgreeCheck').required = false;
    if ($('signupPlanWrap')) $('signupPlanWrap').hidden = true;
    $('accSubmitBtn').textContent = 'Save Profile';
    if ($('logoutBtn')) $('logoutBtn').hidden = false;
  } else {
    $('accountStatusBanner').textContent = 'Guest mode can use AI, Office, Skills & Rules. Create an account below to unlock Connect Apps (MCP).';
    $('accPasswordWrap').hidden = false;
    $('accPassword').required = true;
    if ($('accConfirmPassword')) $('accConfirmPassword').required = true;
    if ($('dictConsentWrap')) $('dictConsentWrap').hidden = false;
    if ($('dictAgreeCheck')) $('dictAgreeCheck').required = true;
    if ($('signupPlanWrap')) $('signupPlanWrap').hidden = false;
    $('accSubmitBtn').textContent = 'Create Account';
    if ($('logoutBtn')) $('logoutBtn').hidden = true;
  }

  // 2. MCP Platforms — locked for Guest accounts until they sign in!
  if (!profile) {
    $('mcpAccountHint').textContent = '';
    $('mcpList').innerHTML = `
      <div class="mcp-guest-lock">
        <h3>Sign In Required for MCP Platforms</h3>
        <p>As a Guest, you can freely use the AI, Office Team, Theme, AI Skills, and Instructions. To connect Gmail, Google Calendar, Facebook, Messenger, TikTok, or Discord MCPs and access your personal platform data, please create an account or sign in first.</p>
        <button type="button" class="speak-btn" data-go-account-tab="1">Go to Account &amp; Sign In</button>
      </div>`;
  } else {
    $('mcpAccountHint').innerHTML = 'Click <strong>Open Platform ↗</strong> to go directly to a connected app, or update any MCP endpoint below.';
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
  }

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

  // Render uploaded PDF / DOC / TXT knowledge files strictly inside their own tab ('skills' vs 'rules')
  const renderDocsFor = (cat) =>
    knowledgeDocs
      .filter((doc) => (doc.category || 'skills') === cat)
      .map(
        (doc) => `
        <div class="skill-item">
          <div class="skill-item-head">
            <div>
              <span class="mcp-item-title">📄 ${esc(doc.filename)}</span>
              <p class="skill-desc">${esc(doc.summary)}</p>
            </div>
            <button type="button" class="text-btn" data-doc-delete="${doc.id}">Remove</button>
          </div>
        </div>`
      )
      .join('');

  document.querySelectorAll('[data-docs-list]').forEach((el) => {
    const cat = el.dataset.docsList === 'rules' ? 'rules' : 'skills';
    el.innerHTML = renderDocsFor(cat);
  });

  // 5. Special Instructions
  $('specialInstructionsInput').value = settings.ai_special_instructions || '';

  // 6. Data Control (Saved Chat & Voice History + Delete Account)
  const mems = appState.memories || [];
  if ($('memoryCountLabel')) {
    $('memoryCountLabel').textContent = `Saved Chat & Voice History (${appState.stats?.savedMemories ?? mems.length})`;
  }
  if ($('memoryList')) {
    $('memoryList').innerHTML = mems.length
      ? mems
          .slice(0, 15)
          .map(
            (m) => `
          <div class="skill-item">
            <div class="skill-item-head">
              <div>
                <span class="mcp-item-title">${m.source === 'voice' ? '🎙 Voice' : '⌨ Text'} · ${esc(String(m.created_at || '').slice(5, 16))}</span>
                <p class="skill-desc"><strong>You:</strong> ${esc(m.user_input)}</p>
              </div>
              <button type="button" class="text-btn" data-mem-delete="${m.id}">Delete</button>
            </div>
          </div>`
          )
          .join('')
      : '<p class="empty-note">No saved history yet. Your text &amp; voice messages will appear here.</p>';
  }
  if ($('dangerZoneBox')) $('dangerZoneBox').hidden = !profile;

  // 7. Upgrade Plans (Free / Pro / Advanced + All Cards & E-Wallets Coming Soon)
  const isOwnerAdvanced = String(profile?.email || '').toLowerCase() === 'richardbelen99@gmail.com';
  const activePlan = isOwnerAdvanced ? 'advanced' : (profile?.plan || 'free');
  if ($('planStatusHint')) {
    $('planStatusHint').textContent = isOwnerAdvanced
      ? `Owner Account (${profile.name}) — Permanently Unlocked on ADVANCED (Unlimited Ultimate) · Prompts today: ${appState.stats?.todayPrompts ?? 0}`
      : profile
        ? `Current Plan: ${activePlan.toUpperCase()} · Prompts used today: ${appState.stats?.todayPrompts ?? 0}`
        : 'Sign in or create an account to choose your plan. Guest mode uses Free tier limits.';
  }
  const PLAN_TIERS = [
    {
      id: 'free',
      name: 'Free',
      price: '₱0',
      perks: [
        '30 AI voice & text prompts / day',
        'Up to 3 MCP platforms',
        '3 custom AI skills & 2 PDF/DOC files',
        'Full Office view & Room Zoom'
      ]
    },
    {
      id: 'pro',
      name: 'Pro',
      price: '₱499',
      perks: [
        '1,000 AI voice & text prompts / day',
        'Up to 6 MCP platforms',
        '25 AI skills & 15 PDF/DOC files',
        'Priority voice + Gmail & Messenger automation'
      ]
    },
    {
      id: 'advanced',
      name: 'Advanced',
      price: '₱1,299',
      perks: [
        'Unlimited AI voice & text prompts',
        'Unlimited MCP platforms & all 10 agents',
        'Unlimited AI skills & PDF/DOC files',
        'Continuous AI learning + 24/7 priority sync'
      ]
    }
  ];
  if ($('plansGrid')) {
    $('plansGrid').innerHTML = PLAN_TIERS.map((p) => {
      const isCurrent = activePlan === p.id;
      const lockedForOwner = isOwnerAdvanced && p.id !== 'advanced';
      const btnLabel = isCurrent
        ? (isOwnerAdvanced ? 'Owner Unlimited' : 'Current Plan')
        : lockedForOwner
          ? 'Included in Advanced'
          : (p.id === 'free' ? 'Switch to Free' : `Upgrade (${p.name})`);
      return `
        <div class="plan-card${isCurrent ? ' active' : ''}">
          <div class="plan-name">${p.name}</div>
          <div class="plan-price">${p.price} <small>/ month</small></div>
          <ul class="plan-perks">${p.perks.map((x) => `<li>${x}</li>`).join('')}</ul>
          <button type="button" class="${isCurrent || lockedForOwner ? 'send-btn' : 'speak-btn'}" data-upgrade-plan="${p.id}" data-plan-price="${p.price}" ${isCurrent || lockedForOwner ? 'disabled' : ''}>
            ${btnLabel}
          </button>
        </div>`;
    }).join('');
  }
}

function updateSettingsTabSlider() {
  const slider = $('sTabSlider');
  const active = document.querySelector('.s-tab.active');
  if (!slider || !active) return;
  slider.style.width = `${active.offsetWidth}px`;
  slider.style.transform = `translateX(${active.offsetLeft}px)`;
}

function openSettingsModal(tab = 'account') {
  const modal = $('settingsModal');
  if (!modal) return;
  renderSettingsModal();
  modal.hidden = false;
  switchSettingsTab(tab);
  requestAnimationFrame(updateSettingsTabSlider);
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
  requestAnimationFrame(updateSettingsTabSlider);
}

function updateAvatarBadge(profile, settings) {
  const el = $('avatarInitials');
  if (!el) return;
  const activeAvatar = profile?.avatar || settings?.user_avatar || 'preset:initials';
  renderAvatarInto(el, activeAvatar, profile?.name);
  if (profile?.name) {
    $('settingsBtn')?.setAttribute('title', `${profile.name} — Open Settings`);
  }
}

function applyState(state) {
  appState = state;
  renderSummaries();

  const hiredAgents = getHiredAgents(state);
  const hiredIds = new Set(hiredAgents.map((a) => a.id));
  if (lastHiredAgentIds !== null) {
    const newlyHired = [...hiredIds].filter((id) => !lastHiredAgentIds.has(id));
    if (newlyHired.length) {
      office.onboardNewAgents(newlyHired, 30000);
      const names = newlyHired.map((id) => getAgent(id)?.short_name || id).join(', ');
      notifyDevice('HR Hired New Agent', `${names} will stay with HR for 30 seconds before heading to work.`);
    }
  }
  lastHiredAgentIds = hiredIds;

  office.render(hiredAgents, runningAgents);
  applyTheme(state.settings?.theme || 'dark');
  updateAvatarBadge(state.profile, state.settings);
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
    const title = appState?.profile?.title || 'Master';
    showPopupCircle('Cancelled', [], `Understood, ${title}. Email draft cancelled.`);
    schedulePopupHide(2800);
    voice.speak(`Understood, ${title}. Email draft cancelled.`);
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
      office.render(getHiredAgents(appState), runningAgents);

      setTimeout(() => {
        res.triggeredAgents.forEach((id) => {
          runningAgents.delete(id);
          const a = getAgent(id);
          office.setAgentBubble(id, a ? a.sample_result.split('.')[0] : 'Done!', 6500);
        });
        office.render(getHiredAgents(appState), runningAgents);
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
  office.render(getHiredAgents(appState), runningAgents);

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
    office.render(getHiredAgents(appState), runningAgents);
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

$('officeResetZoomBtn')?.addEventListener('click', () => office.resetZoom());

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

  if (e.target.closest('[data-go-account-tab]')) {
    switchSettingsTab('account');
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

  const delDoc = e.target.closest('[data-doc-delete]');
  if (delDoc) {
    try {
      const res = await api.deleteKnowledgeDoc(Number(delDoc.dataset.docDelete));
      applyState(res.state);
      showSettingsToast('Document removed from AI knowledge.');
    } catch (err) {
      showSettingsToast(err.message, true);
    }
    return;
  }

  const avatarPick = e.target.closest('[data-avatar-pick]');
  if (avatarPick) {
    const chosen = avatarPick.dataset.avatarPick;
    try {
      const res = await api.updateSettings({ user_avatar: chosen });
      applyState(res.state);
      showSettingsToast('Avatar updated!');
    } catch (err) {
      showSettingsToast(err.message, true);
    }
    return;
  }

  const delMem = e.target.closest('[data-mem-delete]');
  if (delMem) {
    try {
      const res = await api.deleteMemory(Number(delMem.dataset.memDelete));
      applyState(res.state);
      showSettingsToast('Removed entry from AI history.');
    } catch (err) {
      showSettingsToast(err.message, true);
    }
    return;
  }

  const upgradeBtn = e.target.closest('[data-upgrade-plan]');
  if (upgradeBtn && !upgradeBtn.disabled) {
    openPlanCheckoutModal(upgradeBtn.dataset.upgradePlan, upgradeBtn.dataset.planPrice || '₱0');
    return;
  }

  const dropzone = e.target.closest('[data-doc-dropzone]');
  if (dropzone && !e.target.closest('input')) {
    dropzone.querySelector('.doc-file-input')?.click();
  }
});

// Custom Avatar Photo Upload (resized cleanly to 128x128 WebP/JPEG data URL)
$('avatarFileInput')?.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 128, 128);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
      try {
        const res = await api.updateSettings({ user_avatar: dataUrl });
        applyState(res.state);
        showSettingsToast('Custom avatar uploaded!');
      } catch (err) {
        showSettingsToast(err.message, true);
      }
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
  e.target.value = '';
});

// Knowledge Document Upload / Drag-and-Drop (PDF, DOC, DOCX, TXT, MD — scoped to 'skills' or 'rules')
async function handleKnowledgeFile(file, category = 'skills') {
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    showSettingsToast('File must be under 5 MB.', true);
    return;
  }
  const safeCat = category === 'rules' ? 'rules' : 'skills';
  showSettingsToast(`Analyzing "${file.name}" for ${safeCat === 'rules' ? 'AI Rules' : 'AI Skills'}...`);
  const isText = /\.(txt|md|csv|json)$/i.test(file.name) || (file.type || '').startsWith('text/');
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const payload = isText
        ? { category: safeCat, filename: file.name, mimeType: file.type || 'text/plain', plainText: String(reader.result || '') }
        : {
            category: safeCat,
            filename: file.name,
            mimeType: file.type || 'application/pdf',
            base64Data: String(reader.result || '').split(',')[1] || ''
          };
      const res = await api.uploadKnowledgeDoc(payload);
      applyState(res.state);
      showSettingsToast(`Added "${file.name}" to ${safeCat === 'rules' ? 'AI Rules' : 'AI Skills'}!`);
    } catch (err) {
      showSettingsToast(err.message || 'Could not analyze file.', true);
    }
  };
  if (isText) reader.readAsText(file);
  else reader.readAsDataURL(file);
}

document.querySelectorAll('[data-doc-dropzone]').forEach((zone) => {
  const cat = zone.dataset.docDropzone === 'rules' ? 'rules' : 'skills';
  const input = zone.querySelector('.doc-file-input');
  input?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) handleKnowledgeFile(file, cat);
    e.target.value = '';
  });
  zone.addEventListener('dragover', (e) => {
    e.preventDefault();
    zone.classList.add('dragover');
  });
  zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.classList.remove('dragover');
    const file = e.dataTransfer?.files?.[0];
    if (file) handleKnowledgeFile(file, cat);
  });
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

// Detailed Scroll-to-Agree Terms & Privacy Policy Modal
function openTermsModal() {
  const modal = $('termsModal');
  const body = $('termsScrollBody');
  const agreeBtn = $('termsAgreeBtn');
  const hint = $('termsScrollHint');
  if (!modal || !body) return;
  modal.hidden = false;
  body.scrollTop = 0;
  const checkScroll = () => {
    const atBottom = body.scrollTop + body.clientHeight >= body.scrollHeight - 24;
    if (agreeBtn) agreeBtn.disabled = !atBottom;
    if (hint) hint.textContent = atBottom ? 'Ready — click to confirm your agreement' : 'Scroll to the bottom to enable agreement';
  };
  requestAnimationFrame(checkScroll);
}

function closeTermsModal() {
  if ($('termsModal')) $('termsModal').hidden = true;
}

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-open-terms]')) {
    e.preventDefault();
    openTermsModal();
  }
});

$('termsCloseBtn')?.addEventListener('click', () => closeTermsModal());
$('termsModal')?.addEventListener('click', (e) => {
  if (e.target === $('termsModal')) closeTermsModal();
});
$('termsScrollBody')?.addEventListener('scroll', () => {
  const body = $('termsScrollBody');
  const agreeBtn = $('termsAgreeBtn');
  const hint = $('termsScrollHint');
  if (!body) return;
  const atBottom = body.scrollTop + body.clientHeight >= body.scrollHeight - 24;
  if (agreeBtn) agreeBtn.disabled = !atBottom;
  if (hint) hint.textContent = atBottom ? 'Ready — click to confirm your agreement' : 'Scroll to the bottom to enable agreement';
});
$('termsAgreeBtn')?.addEventListener('click', () => {
  if ($('dictAgreeCheck')) $('dictAgreeCheck').checked = true;
  closeTermsModal();
  showSettingsToast('Terms & Conditions and Privacy Policy accepted.');
});

$('clearHistoryBtn')?.addEventListener('click', async () => {
  try {
    const res = await api.clearAllMemories();
    applyState(res.state);
    showSettingsToast('Cleared all saved chat & voice history.');
  } catch (err) {
    showSettingsToast(err.message, true);
  }
});

let pendingCheckoutPlan = null;

function openPlanCheckoutModal(planId, price) {
  const modal = $('planCheckoutModal');
  if (!modal) return;
  pendingCheckoutPlan = planId;
  const isPaid = planId !== 'free';
  if ($('planModalTitle')) $('planModalTitle').textContent = isPaid ? `Upgrade to ${planId.toUpperCase()} Plan` : 'Switch to FREE Plan';
  if ($('planCheckoutSummary')) {
    $('planCheckoutSummary').innerHTML = `
      <strong>Selected Plan: ${esc(planId.toUpperCase())} (${esc(price)} / month)</strong>
      <small>${isPaid ? 'Confirm your upgrade and select your preferred card or e-wallet below.' : 'Confirm switching your account to the Free tier.'}</small>`;
  }
  if ($('planPaymentMethods')) $('planPaymentMethods').hidden = !isPaid;
  if ($('planModalConfirmBtn')) $('planModalConfirmBtn').textContent = isPaid ? 'Confirm & Proceed' : 'Confirm Switch';
  modal.hidden = false;
}

function closePlanCheckoutModal() {
  pendingCheckoutPlan = null;
  if ($('planCheckoutModal')) $('planCheckoutModal').hidden = true;
}

$('planModalCloseBtn')?.addEventListener('click', () => closePlanCheckoutModal());
$('planModalCancelBtn')?.addEventListener('click', () => closePlanCheckoutModal());
$('planCheckoutModal')?.addEventListener('click', (e) => {
  if (e.target === $('planCheckoutModal')) closePlanCheckoutModal();
});
$('planModalConfirmBtn')?.addEventListener('click', async () => {
  if (!pendingCheckoutPlan) return;
  const plan = pendingCheckoutPlan;
  const method = document.querySelector('input[name="payMethod"]:checked')?.value || 'GCash';
  try {
    const res = await api.updatePlan(plan);
    closePlanCheckoutModal();
    applyState(res.state);
    showSettingsToast(
      plan === 'free'
        ? 'Switched to FREE plan.'
        : `Activated ${plan.toUpperCase()} preview (${method} checkout coming soon)!`
    );
  } catch (err) {
    closePlanCheckoutModal();
    showSettingsToast(err.message, true);
  }
});

function openDeleteAccountModal() {
  const modal = $('deleteAccountModal');
  if (!modal) return;
  if ($('deleteConfirmInput')) $('deleteConfirmInput').value = '';
  if ($('deleteAccountConfirmBtn')) $('deleteAccountConfirmBtn').disabled = true;
  modal.hidden = false;
  requestAnimationFrame(() => $('deleteConfirmInput')?.focus());
}

function closeDeleteAccountModal() {
  if ($('deleteAccountModal')) $('deleteAccountModal').hidden = true;
}

$('openDeleteAccountModalBtn')?.addEventListener('click', () => openDeleteAccountModal());
$('deleteModalCloseBtn')?.addEventListener('click', () => closeDeleteAccountModal());
$('deleteModalCancelBtn')?.addEventListener('click', () => closeDeleteAccountModal());
$('deleteAccountModal')?.addEventListener('click', (e) => {
  if (e.target === $('deleteAccountModal')) closeDeleteAccountModal();
});

$('deleteConfirmInput')?.addEventListener('input', (e) => {
  const ok = e.target.value.trim().toLowerCase() === 'delete account';
  if ($('deleteAccountConfirmBtn')) $('deleteAccountConfirmBtn').disabled = !ok;
});

$('deleteAccountForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const phrase = $('deleteConfirmInput')?.value.trim() || '';
  if (phrase.toLowerCase() !== 'delete account') {
    showSettingsToast('Please type "delete account" exactly to confirm.', true);
    return;
  }
  try {
    const res = await api.deleteAccount(phrase);
    if ($('deleteConfirmInput')) $('deleteConfirmInput').value = '';
    closeDeleteAccountModal();
    applyState(res.state);
    showSettingsToast('Account permanently deleted. Switched to Guest Mode.');
  } catch (err) {
    showSettingsToast(err.message, true);
  }
});

$('logoutBtn')?.addEventListener('click', async () => {
  try {
    const res = await api.logoutAccount();
    applyState(res.state);
    showSettingsToast('Logged out — switched to Guest Mode.');
  } catch (err) {
    showSettingsToast(err.message || 'Could not log out.', true);
  }
});

$('accountForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const password = $('accPassword').value;
  const confirmPassword = $('accConfirmPassword')?.value || '';
  if (!appState?.profile) {
    if (password !== confirmPassword) {
      showSettingsToast('Passwords do not match. Please re-enter.', true);
      return;
    }
    if (!$('dictAgreeCheck')?.checked) {
      showSettingsToast('Please read and agree to the Terms & Conditions and Privacy Policy.', true);
      return;
    }
  }
  const chosenPlan = document.querySelector('input[name="signupPlan"]:checked')?.value || 'free';
  const payload = {
    name: $('accName').value.trim(),
    username: $('accUsername')?.value.trim() || '',
    email: $('accEmail').value.trim(),
    phone: $('accPhone')?.value.trim() || '',
    birthday: $('accBirthday')?.value.trim() || '',
    location: $('accLocation')?.value.trim() || '',
    title: $('accTitle').value.trim() || 'Master',
    plan: chosenPlan,
    password,
    dict_accepted: Boolean($('dictAgreeCheck')?.checked)
  };
  try {
    const res = appState?.profile
      ? await api.updateProfile(payload)
      : await api.createAccount(payload);
    $('accPassword').value = '';
    if ($('accConfirmPassword')) $('accConfirmPassword').value = '';
    applyState(res.state);
    showSettingsToast(appState?.profile ? 'Profile saved!' : 'Account created! Connect Apps (MCP) is now unlocked.');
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
    if ($('planCheckoutModal') && !$('planCheckoutModal').hidden) { closePlanCheckoutModal(); return; }
    if ($('deleteAccountModal') && !$('deleteAccountModal').hidden) { closeDeleteAccountModal(); return; }
    if ($('termsModal') && !$('termsModal').hidden) { closeTermsModal(); return; }
    if ($('settingsModal') && !$('settingsModal').hidden) { closeSettingsModal(); return; }
    if ($('officeInspector') && !$('officeInspector').hidden) { $('officeInspector').hidden = true; return; }
    if (office.focusedRoomId) office.resetZoom();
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
  if (e.target.closest('[data-open-mcp-hire]')) {
    if ($('officeInspector')) $('officeInspector').hidden = true;
    openSettingsModal(appState?.profile ? 'mcp' : 'account');
    return;
  }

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
  if ($('settingsBtn')) $('settingsBtn').hidden = target !== 'home';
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
