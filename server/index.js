import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);

// Load .env into process.env before importing modules that read ELEVENLABS_API_KEY
if (!process.env.ELEVENLABS_API_KEY && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile('.env');
  } catch {
    // Ignore if .env is absent
  }
}

import {
  getFullState,
  getAgent,
  checkAgentDependencies,
  toggleAgent,
  recordAgentRun,
  createQueueItem,
  updateQueueItem,
  deleteQueueItem,
  getQueueItem,
  incrementTotalRuns,
  getSetting,
  setSetting,
  addLog,
  createProject,
  updateProject,
  deleteProject,
  getProject,
  upsertSummary,
  getActiveUser,
  createUserAccount,
  updateActiveUser,
  loginUserAccount,
  logoutActiveUser,
  deleteActiveUserAccount,
  updateActiveUserPlan,
  upsertMessengerContact,
  getMcpConnections,
  updateMcpConnection,
  getAiSkills,
  addAiSkill,
  toggleAiSkill,
  deleteAiSkill,
  getKnowledgeDocs,
  addKnowledgeDoc,
  deleteKnowledgeDoc,
  addUserMemory,
  deleteUserMemory,
  clearAllUserMemories,
  getTodayMemoryCount
} from './db.js';

const PLAN_LIMITS = {
  free: { dailyPrompts: 30, maxMcps: 3, maxSkills: 3, maxDocs: 2 },
  pro: { dailyPrompts: 1000, maxMcps: 6, maxSkills: 25, maxDocs: 15 },
  advanced: { dailyPrompts: Infinity, maxMcps: Infinity, maxSkills: Infinity, maxDocs: Infinity }
};

function getCurrentPlanLimits() {
  const user = getActiveUser();
  const plan = user?.plan || 'free';
  return { plan, limits: PLAN_LIMITS[plan] || PLAN_LIMITS.free };
}
import { processCommand, pickAgentsForRequest, transcribeAndReplyWithGemini, executeAgentTask, analyzeUploadedDocument } from './brain.js';
import { synthesizeSpeechStream } from './elevenlabs.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../public');
const THREE_BUILD_DIR = path.resolve(__dirname, '../node_modules/three/build');
const PORT = Number(process.env.PORT) || 3000;
// Bind to loopback (127.0.0.1) by default so nobody else on your network can access your local API or keys
const HOST = process.env.HOST || '127.0.0.1';

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob: data:; connect-src 'self'"
};

// Simple in-memory rate limiter for paid AI/TTS endpoints (max 40 req / min)
const rateBuckets = new Map();
function isRateLimited(ip, bucketKey, maxPerMin = 40) {
  const now = Date.now();
  const key = `${ip}:${bucketKey}`;
  const list = (rateBuckets.get(key) || []).filter((ts) => now - ts < 60_000);
  if (list.length >= maxPerMin) return true;
  list.push(now);
  rateBuckets.set(key, list);
  return false;
}

function isAllowedOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // Same-origin non-CORS or direct local request
  try {
    const parsed = new URL(origin);
    const isLocalHost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    const matchesPort = !parsed.port || Number(parsed.port) === PORT;
    return isLocalHost && matchesPort;
  } catch {
    return false;
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 8_000_000) throw new Error('Payload too large');
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function serveStatic(req, res, pathname) {
  // Block any hidden dotfiles (.env, .git, etc.)
  if (pathname.split('/').some((seg) => seg.startsWith('.'))) {
    res.writeHead(403, SECURITY_HEADERS);
    res.end('Forbidden');
    return;
  }

  let fullPath;
  if (pathname.startsWith('/vendor/')) {
    const file = pathname.slice('/vendor/'.length);
    fullPath = path.resolve(THREE_BUILD_DIR, file);
    if (!fullPath.startsWith(THREE_BUILD_DIR + path.sep)) {
      res.writeHead(403, SECURITY_HEADERS);
      res.end('Forbidden');
      return;
    }
  } else {
    const safePath = pathname === '/' ? '/index.html' : pathname;
    fullPath = path.resolve(PUBLIC_DIR, '.' + safePath);
    if (!fullPath.startsWith(PUBLIC_DIR + path.sep)) {
      res.writeHead(403, SECURITY_HEADERS);
      res.end('Forbidden');
      return;
    }
  }

  fs.stat(fullPath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(fullPath).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;
  const method = req.method;

  try {
    // Block cross-origin CSRF attempts on all API routes
    if (pathname.startsWith('/api/') && !isAllowedOrigin(req)) {
      return sendJson(res, 403, { error: 'Cross-origin request blocked' });
    }

    // Rate-limit paid AI & TTS endpoints
    if (
      method === 'POST' &&
      (pathname === '/api/tts' || pathname === '/api/voice' || pathname === '/api/command') &&
      isRateLimited(req.socket.remoteAddress || 'local', pathname, 120)
    ) {
      return sendJson(res, 429, { error: 'Too many requests. Please wait a moment.' });
    }

    // --- REST API ---
    if (pathname === '/api/state' && method === 'GET') {
      return sendJson(res, 200, getFullState());
    }

    if (pathname === '/api/command' && method === 'POST') {
      const { plan, limits } = getCurrentPlanLimits();
      if (getTodayMemoryCount() >= limits.dailyPrompts) {
        return sendJson(res, 429, { error: `Daily prompt limit (${limits.dailyPrompts}) reached on ${plan.toUpperCase()} plan. Upgrade your plan in Settings for more.` });
      }
      const body = await readJsonBody(req);
      const result = await processCommand(body.text);
      addUserMemory({ source: 'text', user_input: body.text, ai_reply: result.reply });
      return sendJson(res, 200, { ...result, state: getFullState() });
    }

    // --- Fast Single-Call Voice Endpoint (MediaRecorder -> Gemini Transcribe+Reply -> Wake/Command) ---
    if (pathname === '/api/voice' && method === 'POST') {
      const body = await readJsonBody(req);
      const audioBase64 = String(body.audioBase64 || '').trim();
      const mimeType = String(body.mimeType || 'audio/webm').split(';')[0];
      const mode = body.mode === 'standby' ? 'standby' : 'awake';
      if (!audioBase64) return sendJson(res, 400, { error: 'No audio captured' });

      const heard = await transcribeAndReplyWithGemini(audioBase64, mimeType);
      const transcript = heard?.transcript || '';
      if (!transcript) {
        return sendJson(res, 200, {
          woke: false,
          transcript: '',
          reply: mode === 'standby' ? '' : 'I did not catch that clearly. Please try again.',
          triggeredAgents: [],
          action: 'empty',
          state: getFullState()
        });
      }

      // Require an intentional wake phrase ("Hey Brain", "Hi AI", "Main Brain")
      // so casual "hi" / "hey" in background conversation never triggers false wake-ups
      const WAKE_RE = /\b(main\s*brain|(?:hey|hi|hello|ok|okay|yo)\s+(?:main\s*)?(?:brain|ai))\b/i;
      if (mode === 'standby' && !WAKE_RE.test(transcript)) {
        return sendJson(res, 200, {
          woke: false,
          transcript,
          reply: '',
          triggeredAgents: [],
          action: 'ignored_standby',
          state: getFullState()
        });
      }

      const result = await processCommand(transcript, heard?.aiReply || null);
      addUserMemory({ source: 'voice', user_input: transcript, ai_reply: result.reply });
      return sendJson(res, 200, { woke: true, transcript, ...result, state: getFullState() });
    }

    const agentToggleMatch = pathname.match(/^\/api\/agents\/([a-z0-9_-]+)\/toggle$/i);
    if (agentToggleMatch && method === 'POST') {
      const id = agentToggleMatch[1];
      const body = await readJsonBody(req);
      const force = typeof body.is_enabled === 'boolean' ? body.is_enabled : null;
      const updated = toggleAgent(id, force);
      if (!updated) return sendJson(res, 404, { error: 'Agent not found' });
      addLog('Main Brain', `${updated.name} ${updated.is_enabled ? 'brought online' : 'switched to standby'}.`, 'brain');
      return sendJson(res, 200, { agent: updated, state: getFullState() });
    }

    const agentRunMatch = pathname.match(/^\/api\/agents\/([a-z0-9_-]+)\/run$/i);
    if (agentRunMatch && method === 'POST') {
      const id = agentRunMatch[1];
      const existing = getAgent(id);
      if (!existing) return sendJson(res, 404, { error: 'Agent not found' });
      if (!existing.is_enabled) {
        addLog('Main Brain', `${existing.name} is offline. Bring it online first.`, 'warn');
        return sendJson(res, 409, { error: `${existing.name} is offline`, state: getFullState() });
      }
      const depCheck = checkAgentDependencies(id);
      if (!depCheck.ok) {
        addLog('Main Brain', depCheck.error, 'warn');
        return sendJson(res, 409, {
          error: depCheck.error,
          blocked: true,
          requiredIds: depCheck.requiredIds,
          state: getFullState()
        });
      }
      const body = await readJsonBody(req).catch(() => ({}));
      const customTask = String(body.task || '').trim();
      if (customTask) {
        addLog('You', `Assigned ${existing.short_name}: "${customTask}"`, 'user');
      }
      const { agent, createdDraft } = recordAgentRun(id);
      const execResult = customTask
        ? await executeAgentTask(agent, customTask)
        : { reply: agent.sample_result, pendingAction: null };
      addLog(agent.name, execResult.reply, 'agent');
      return sendJson(res, 200, {
        agent,
        createdDraft,
        task: customTask || null,
        pendingAction: execResult.pendingAction || null,
        reply: customTask ? execResult.reply : `${agent.name} completed its task. ${execResult.reply}`,
        state: getFullState()
      });
    }

    // --- Real Gmail Send Action (requires explicit user confirmation click in UI) ---
    if (pathname === '/api/actions/send-email' && method === 'POST') {
      const body = await readJsonBody(req);
      const to = String(body.to || '').trim();
      const subject = String(body.subject || '').trim();
      const rawMessage = String(body.body || '').trim();
      const fullName = getActiveUser()?.name?.trim() || 'Main Brain User';
      const hasSig = rawMessage.toLowerCase().includes(fullName.toLowerCase()) && /best regards/i.test(rawMessage);
      const message = hasSig
        ? rawMessage
        : `${rawMessage.replace(/\n*\s*(?:best regards|kind regards|regards|sincerely|cheers),?\s*(?:\n.*)?$/i, '').trim()}\n\nBest regards,\n${fullName}`;

      if (!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(to)) {
        return sendJson(res, 400, { error: 'Please enter a valid recipient email address.' });
      }
      if (!subject || !message) {
        return sendJson(res, 400, { error: 'Subject and message body are required.' });
      }

      try {
        await execFileAsync('gmail', ['mutate', 'send', '--to', to, '--subject', subject, '--body', message], {
          timeout: 20000
        });
        const confirmMsg = `Sent real Gmail to ${to} ("${subject}").`;
        addLog('Priority Email Manager', confirmMsg, 'agent');
        incrementTotalRuns(1);
        const title = getActiveUser()?.title?.trim() || 'Master';
        return sendJson(res, 200, {
          sent: true,
          reply: `Done, ${title}. Your email to ${to} has been sent via Gmail.`,
          state: getFullState()
        });
      } catch (err) {
        return sendJson(res, 502, {
          error: 'Could not send via Gmail CLI right now. Please check Gmail login status.'
        });
      }
    }

    // --- Real Facebook Page Messenger Send Action via Zapier Workflow Trigger URL ---
    if (pathname === '/api/actions/send-messenger' && method === 'POST') {
      const body = await readJsonBody(req);
      const recipientId = String(body.recipient_id || '').trim();
      const recipientName = String(body.recipient_name || 'Facebook Follower').trim();
      const text = String(body.text || '').trim();
      const triggerUrl = String(process.env.ZAPIER_MESSENGER_TRIGGER_URL || '').trim();

      if (!recipientId || !text) {
        return sendJson(res, 400, { error: 'Recipient and message text are required.' });
      }
      if (!triggerUrl) {
        return sendJson(res, 503, { error: 'Zapier Messenger sender trigger URL is not configured in .env.' });
      }

      try {
        const zRes = await fetch(triggerUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(15000),
          body: JSON.stringify({
            recipient_id: recipientId,
            text,
            page: String(process.env.FACEBOOK_PAGE_ID || '').trim()
          })
        });
        if (!zRes.ok) {
          throw new Error(`Zapier returned HTTP ${zRes.status}`);
        }
        const confirmMsg = `Sent Facebook Page Messenger reply to ${recipientName} ("${text.slice(0, 70)}").`;
        addLog('Facebook Messenger', confirmMsg, 'agent');
        incrementTotalRuns(1);
        const title = getActiveUser()?.title?.trim() || 'Master';
        return sendJson(res, 200, {
          sent: true,
          reply: `Done, ${title}. Your Facebook Page Messenger reply to ${recipientName} has been sent.`,
          state: getFullState()
        });
      } catch (err) {
        const errMsg = err?.message || 'Could not trigger Zapier Messenger sender.';
        addLog('Facebook Messenger', `Send failed: ${errMsg}`, 'warn');
        return sendJson(res, 502, { error: `Messenger send failed: ${errMsg}` });
      }
    }

    if (pathname === '/api/queue' && method === 'POST') {
      const body = await readJsonBody(req);
      const title = String(body.title || '').trim();
      if (!title) return sendJson(res, 400, { error: 'Title is required' });
      const platforms = Array.isArray(body.platforms) && body.platforms.length ? body.platforms : ['Facebook Reels'];
      const item = createQueueItem({ title, created_by: body.created_by || 'create', platforms });
      addLog('You', `Added draft to queue: "${title}"`, 'user');
      return sendJson(res, 201, { item, state: getFullState() });
    }

    const queueItemMatch = pathname.match(/^\/api\/queue\/(\d+)$/);
    if (queueItemMatch && method === 'PATCH') {
      const id = Number(queueItemMatch[1]);
      const existing = getQueueItem(id);
      if (!existing) return sendJson(res, 404, { error: 'Queue item not found' });
      const body = await readJsonBody(req);

      if (body.status === 'posted') {
        const platforms = body.platforms ?? existing.platforms;
        if (!platforms.length) {
          return sendJson(res, 400, { error: 'Select at least one platform before posting.' });
        }
        const updated = updateQueueItem(id, { status: 'posted', platforms });
        incrementTotalRuns(1);
        addLog('Reels Poster', `Simulated post to ${platforms.join(', ')}: "${updated.title}"`, 'agent');
        return sendJson(res, 200, { item: updated, state: getFullState() });
      }

      if (body.status === 'ready') {
        const updated = updateQueueItem(id, { status: 'ready', platforms: body.platforms });
        addLog('You', `Approved content: "${updated.title}"`, 'user');
        return sendJson(res, 200, { item: updated, state: getFullState() });
      }

      const updated = updateQueueItem(id, {
        status: body.status,
        platforms: body.platforms,
        title: body.title
      });
      return sendJson(res, 200, { item: updated, state: getFullState() });
    }

    if (queueItemMatch && method === 'DELETE') {
      const id = Number(queueItemMatch[1]);
      const existing = getQueueItem(id);
      if (!existing) return sendJson(res, 404, { error: 'Queue item not found' });
      deleteQueueItem(id);
      addLog('You', `Removed queue item: "${existing.title}"`, 'user');
      return sendJson(res, 200, { deleted: true, state: getFullState() });
    }

    if (pathname === '/api/settings' && method === 'PATCH') {
      const body = await readJsonBody(req);
      // Only allow non-sensitive UI/AI preferences via HTTP; API keys are configured strictly server-side in .env
      if (typeof body.voice_enabled === 'boolean') setSetting('voice_enabled', String(body.voice_enabled));
      if (typeof body.continuous_mode === 'boolean') setSetting('continuous_mode', String(body.continuous_mode));
      if (body.theme === 'dark' || body.theme === 'light') setSetting('theme', body.theme);
      if (typeof body.always_english === 'boolean') setSetting('always_english', String(body.always_english));
      if (typeof body.improve_ai_data === 'boolean') setSetting('improve_ai_data', String(body.improve_ai_data));
      if (typeof body.ai_special_instructions === 'string') {
        setSetting('ai_special_instructions', body.ai_special_instructions.trim().slice(0, 1000));
      }
      if (typeof body.user_avatar === 'string' && /^(preset:[a-z0-9_-]+|data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+)$/.test(body.user_avatar) && body.user_avatar.length < 180_000) {
        updateActiveUser({ avatar: body.user_avatar });
      }
      return sendJson(res, 200, { state: getFullState() });
    }

    // --- Account & User Profile ---
    if (pathname === '/api/account/create' && method === 'POST') {
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim();
      const username = String(body.username || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const phone = String(body.phone || '').trim();
      const birthday = String(body.birthday || '').trim();
      const location = String(body.location || '').trim();
      const title = String(body.title || 'Master').trim() || 'Master';
      const plan = ['free', 'pro', 'advanced'].includes(String(body.plan || '').toLowerCase())
        ? String(body.plan).toLowerCase()
        : 'free';
      const password = String(body.password || '');
      const dictAccepted = Boolean(body.dict_accepted);
      if (!name || !username || !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email)) {
        return sendJson(res, 400, { error: 'Please enter a valid full name, username, and email address.' });
      }
      if (password.length < 6) {
        return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
      }
      if (!dictAccepted) {
        return sendJson(res, 400, { error: 'Please read and agree to the Terms & Conditions and Privacy Policy.' });
      }
      try {
        const profile = createUserAccount({ name, username, email, phone, birthday, location, title, plan, password, dict_accepted: true });
        addLog('Main Brain', `Created account for ${profile.name} (${profile.email}).`, 'system');
        return sendJson(res, 201, { profile, state: getFullState() });
      } catch (err) {
        if (String(err?.message || '').includes('UNIQUE')) {
          return sendJson(res, 409, { error: 'An account with this email already exists.' });
        }
        return sendJson(res, 500, { error: 'Could not create account.' });
      }
    }

    if (pathname === '/api/account/profile' && method === 'PATCH') {
      const body = await readJsonBody(req);
      const updated = updateActiveUser({
        name: body.name,
        username: body.username,
        email: body.email,
        phone: body.phone,
        birthday: body.birthday,
        location: body.location,
        title: body.title,
        avatar: body.avatar
      });
      if (!updated && body.avatar === undefined) return sendJson(res, 404, { error: 'Create an account first.' });
      return sendJson(res, 200, { profile: updated, state: getFullState() });
    }

    if (pathname === '/api/account/login' && method === 'POST') {
      const body = await readJsonBody(req);
      const profile = loginUserAccount({ email: body.email, password: body.password });
      if (!profile) return sendJson(res, 401, { error: 'Invalid email or password.' });
      addLog('Main Brain', `Signed in as ${profile.name}.`, 'system');
      return sendJson(res, 200, { profile, state: getFullState() });
    }

    if (pathname === '/api/account/logout' && method === 'POST') {
      logoutActiveUser();
      addLog('Main Brain', 'Signed out to Guest Mode.', 'system');
      return sendJson(res, 200, { loggedOut: true, state: getFullState() });
    }

    if (pathname === '/api/account' && method === 'DELETE') {
      const body = await readJsonBody(req).catch(() => ({}));
      const confirmPhrase = String(body.confirm || '').trim().toLowerCase();
      if (confirmPhrase !== 'delete account') {
        return sendJson(res, 400, { error: 'Please type "delete account" exactly to confirm deletion.' });
      }
      const deleted = deleteActiveUserAccount();
      if (!deleted) return sendJson(res, 404, { error: 'No active account to delete.' });
      addLog('Main Brain', 'User account permanently deleted.', 'system');
      return sendJson(res, 200, { deleted: true, state: getFullState() });
    }

    if (pathname === '/api/account/plan' && method === 'PATCH') {
      const body = await readJsonBody(req);
      const plan = String(body.plan || '').trim().toLowerCase();
      if (!['free', 'pro', 'advanced'].includes(plan)) {
        return sendJson(res, 400, { error: 'Invalid plan tier.' });
      }
      const updated = updateActiveUserPlan(plan);
      if (!updated) return sendJson(res, 401, { error: 'Please create an account first before upgrading your plan.' });
      addLog('Main Brain', `Updated plan to ${plan.toUpperCase()} tier.`, 'system');
      return sendJson(res, 200, { profile: updated, state: getFullState() });
    }

    // --- Data Control: Saved Text & Voice History ---
    if (pathname === '/api/data/history' && method === 'DELETE') {
      clearAllUserMemories();
      addLog('Main Brain', 'Cleared all saved chat & voice training history.', 'system');
      return sendJson(res, 200, { cleared: true, state: getFullState() });
    }

    const memoryMatch = pathname.match(/^\/api\/data\/history\/(\d+)$/);
    if (memoryMatch && method === 'DELETE') {
      const ok = deleteUserMemory(Number(memoryMatch[1]));
      if (!ok) return sendJson(res, 404, { error: 'Entry not found.' });
      return sendJson(res, 200, { deleted: true, state: getFullState() });
    }

    // --- AI Knowledge Document Upload (PDF / DOC / DOCX / TXT / MD — scoped by category & plan limits) ---
    if (pathname === '/api/knowledge/upload' && method === 'POST') {
      const { plan, limits } = getCurrentPlanLimits();
      if (getKnowledgeDocs().length >= limits.maxDocs) {
        return sendJson(res, 403, { error: `Your ${plan.toUpperCase()} plan allows up to ${limits.maxDocs} uploaded file(s). Upgrade your plan in Settings for more.` });
      }
      const body = await readJsonBody(req);
      const category = body.category === 'rules' ? 'rules' : 'skills';
      const filename = String(body.filename || '').trim().slice(0, 140);
      const mimeType = String(body.mimeType || 'application/octet-stream').trim();
      const base64Data = String(body.base64Data || '').trim();
      const plainText = String(body.plainText || '').trim();
      if (!filename || (!base64Data && !plainText)) {
        return sendJson(res, 400, { error: 'Please select a valid PDF, DOC, DOCX, TXT, or MD file.' });
      }
      const summary = await analyzeUploadedDocument({ filename, mimeType, base64Data, plainText });
      const doc = addKnowledgeDoc({ category, filename, mime_type: mimeType, summary });
      addLog('Main Brain', `Analyzed & learned ${category} document "${doc.filename}".`, 'brain');
      return sendJson(res, 201, { doc, state: getFullState() });
    }

    const knowledgeMatch = pathname.match(/^\/api\/knowledge\/(\d+)$/);
    if (knowledgeMatch && method === 'DELETE') {
      const id = Number(knowledgeMatch[1]);
      const ok = deleteKnowledgeDoc(id);
      if (!ok) return sendJson(res, 404, { error: 'Document not found.' });
      return sendJson(res, 200, { deleted: true, state: getFullState() });
    }

    // --- Platform MCP Connections (Requires signed-in account + respects Plan limits) ---
    const mcpMatch = pathname.match(/^\/api\/mcp\/([a-z0-9_-]+)$/i);
    if (mcpMatch && method === 'PATCH') {
      if (!getActiveUser()) {
        return sendJson(res, 401, { error: 'Please sign in or create an account before configuring MCP platforms.' });
      }
      const id = mcpMatch[1];
      const body = await readJsonBody(req);
      const mcpUrl = body.mcp_url !== undefined ? String(body.mcp_url).trim() : undefined;
      if (mcpUrl && !/^(https?:\/\/|mcp:\/\/)/i.test(mcpUrl)) {
        return sendJson(res, 400, { error: 'MCP endpoint must start with https://, http://, or mcp://' });
      }
      if (mcpUrl) {
        const { plan, limits } = getCurrentPlanLimits();
        const connectedOthers = getMcpConnections().filter((m) => m.status === 'connected' && m.id !== id).length;
        if (connectedOthers >= limits.maxMcps) {
          return sendJson(res, 403, { error: `Your ${plan.toUpperCase()} plan allows up to ${limits.maxMcps} connected MCP platforms. Upgrade your plan in Settings to connect more.` });
        }
      }
      const updated = updateMcpConnection(id, { mcp_url: mcpUrl, status: body.status });
      if (!updated) return sendJson(res, 404, { error: 'Platform MCP entry not found.' });
      addLog('Main Brain', `Updated ${updated.platform} MCP configuration (${updated.status}).`, 'system');
      return sendJson(res, 200, { mcp: updated, state: getFullState() });
    }

    // --- AI Skills (respects Plan limits) ---
    if (pathname === '/api/skills' && method === 'POST') {
      const { plan, limits } = getCurrentPlanLimits();
      if (getAiSkills().length >= limits.maxSkills) {
        return sendJson(res, 403, { error: `Your ${plan.toUpperCase()} plan allows up to ${limits.maxSkills} AI skills. Upgrade your plan in Settings for more.` });
      }
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim().slice(0, 80);
      const description = String(body.description || '').trim().slice(0, 300);
      if (!name || !description) {
        return sendJson(res, 400, { error: 'Skill name and description are required.' });
      }
      const skill = addAiSkill({ name, description });
      addLog('Main Brain', `Learned new AI skill: "${skill.name}".`, 'brain');
      return sendJson(res, 201, { skill, state: getFullState() });
    }

    const skillMatch = pathname.match(/^\/api\/skills\/(\d+)$/);
    if (skillMatch && method === 'PATCH') {
      const id = Number(skillMatch[1]);
      const body = await readJsonBody(req);
      const updated = toggleAiSkill(id, typeof body.is_enabled === 'boolean' ? body.is_enabled : null);
      if (!updated) return sendJson(res, 404, { error: 'Skill not found.' });
      return sendJson(res, 200, { skill: updated, state: getFullState() });
    }

    if (skillMatch && method === 'DELETE') {
      const id = Number(skillMatch[1]);
      const ok = deleteAiSkill(id);
      if (!ok) return sendJson(res, 404, { error: 'Skill not found.' });
      return sendJson(res, 200, { deleted: true, state: getFullState() });
    }

    // --- ElevenLabs Text-to-Speech via Official @elevenlabs/elevenlabs-js SDK ---
    if (pathname === '/api/tts' && method === 'POST') {
      const body = await readJsonBody(req);
      const text = String(body.text || '').trim();
      if (!text) return sendJson(res, 400, { error: 'Text is required' });

      const envKey = process.env.ELEVENLABS_API_KEY || '';
      const storedKey = getSetting('elevenlabs_api_key', '');
      if (!envKey && !storedKey) {
        return sendJson(res, 400, { error: 'ElevenLabs API key not configured', fallback: true });
      }

      const voiceId = getSetting('elevenlabs_voice_id', 'NoLUBf40dkvyOmP4uxfh');
      try {
        const { stream } = await synthesizeSpeechStream({
          text,
          voiceId,
          overrideApiKey: envKey ? '' : storedKey
        });
        res.writeHead(200, {
          ...SECURITY_HEADERS,
          'Content-Type': 'audio/mpeg',
          'Cache-Control': 'no-store'
        });
        return stream.pipe(res);
      } catch (err) {
        const status = err?.statusCode || err?.status || 500;
        const code = err?.body?.detail?.code || err?.body?.detail?.status || '';
        let message = 'ElevenLabs text-to-speech failed.';
        if (code === 'quota_exceeded') {
          message = 'ElevenLabs credits exhausted (quota_exceeded). Top up credits or switch to another ElevenLabs API key in .env.';
        } else if (status === 401) {
          message = 'ElevenLabs API key unauthorized. Check ELEVENLABS_API_KEY in .env.';
        } else if (status === 402) {
          message = 'This ElevenLabs voice requires a paid plan (Starter or higher).';
        }
        return sendJson(res, status >= 400 && status < 600 ? status : 500, {
          error: message,
          code
        });
      }
    }

    // --- Projects API ---
    if (pathname === '/api/projects' && method === 'POST') {
      const body = await readJsonBody(req);
      const title = String(body.title || '').trim();
      if (!title) return sendJson(res, 400, { error: 'Project title is required' });
      const assigned = Array.isArray(body.assigned_agents) && body.assigned_agents.length
        ? body.assigned_agents
        : pickAgentsForRequest(title);
      const project = createProject({
        title,
        assigned_agents: assigned,
        stage: 'in_progress',
        progress: 20,
        current_update: `Assigned to ${assigned.length} AI employee${assigned.length === 1 ? '' : 's'}. Working at office stations now.`
      });
      addLog('Main Brain', `Created project "${title}" and dispatched ${assigned.join(', ')}.`, 'brain');
      return sendJson(res, 201, { project, triggeredAgents: assigned, state: getFullState() });
    }

    const projectMatch = pathname.match(/^\/api\/projects\/(\d+)$/);
    if (projectMatch && method === 'PATCH') {
      const id = Number(projectMatch[1]);
      const existing = getProject(id);
      if (!existing) return sendJson(res, 404, { error: 'Project not found' });
      const body = await readJsonBody(req);
      const updated = updateProject(id, {
        title: body.title,
        assigned_agents: body.assigned_agents,
        stage: body.stage,
        progress: body.progress,
        current_update: body.current_update
      });
      if (body.stage === 'completed') {
        incrementTotalRuns(1);
        addLog('Main Brain', `Project completed (100%): "${updated.title}"`, 'agent');
      }
      return sendJson(res, 200, { project: updated, state: getFullState() });
    }

    if (projectMatch && method === 'DELETE') {
      const id = Number(projectMatch[1]);
      const existing = getProject(id);
      if (!existing) return sendJson(res, 404, { error: 'Project not found' });
      deleteProject(id);
      addLog('You', `Archived project: "${existing.title}"`, 'user');
      return sendJson(res, 200, { deleted: true, state: getFullState() });
    }

    // --- Static Files ---
    if (method === 'GET' || method === 'HEAD') {
      return serveStatic(req, res, pathname);
    }

    sendJson(res, 404, { error: 'Not Found' });
  } catch (err) {
    console.error('[MainBrain Server Error]', err.message);
    sendJson(res, 500, { error: 'Internal Server Error' });
  }
});

function cleanEmailText(str) {
  return String(str || '')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/[\u034f\u200b-\u200f\u2028\u2029\ufeff]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// --- Live Auto-Sync: Pulls latest Gmail inbox emails every 20 seconds ---
async function syncGmailInbox() {
  if (!getActiveUser()) return;
  try {
    const { stdout } = await execFileAsync(
      'gmail',
      ['readonly', 'read', 'in:inbox -subject:"New Facebook Page Messenger message"', '--json'],
      { timeout: 15000, maxBuffer: 2 * 1024 * 1024 }
    );
    const parsed = JSON.parse(stdout || '[]');
    const list = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
    if (!list.length) return;

    const details = [];
    let unreadCount = 0;

    for (const msg of list.slice(0, 6)) {
      const headers = msg.payload?.headers || [];
      const getH = (name) => headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value || '';

      const rawFrom = getH('From') || 'Unknown Sender';
      const who = rawFrom
        .replace(/<[^>]+>/g, '')
        .trim()
        .replace(/^"|"$/g, '')
        .trim() || rawFrom;
      const subject = cleanEmailText(getH('Subject') || '(No subject)');
      const snippet = cleanEmailText(msg.snippet || '');

      const isUnread = Array.isArray(msg.labelIds) && msg.labelIds.includes('UNREAD');
      if (isUnread) unreadCount++;

      const d = msg.internalDate ? new Date(Number(msg.internalDate)) : null;
      const timeLabel =
        d && !Number.isNaN(d.getTime())
          ? d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
          : 'Recent';

      const text = snippet && !snippet.toLowerCase().startsWith(subject.toLowerCase())
        ? `${subject} — ${snippet}`.slice(0, 160)
        : subject;
      details.push({ who: isUnread ? `${who} (Unread)` : who, time: timeLabel, text });
    }

    if (details.length) {
      upsertSummary('gmail', {
        status: 'connected',
        headline: unreadCount
          ? `${unreadCount} unread email${unreadCount === 1 ? '' : 's'} in your inbox (${details.length} latest synced).`
          : `${details.length} recent inbox email${details.length === 1 ? '' : 's'} synced live from Gmail.`,
        details
      });
    }
  } catch {
    // Non-fatal if Gmail CLI is temporarily unavailable
  }
}

// --- Live Auto-Sync: Pulls real Page Messenger alerts delivered by Zapier into Gmail ---
async function syncMessengerFromGmail() {
  if (!getActiveUser()) return;
  try {
    const { stdout } = await execFileAsync(
      'gmail',
      ['readonly', 'read', 'subject:"New Facebook Page Messenger message"', '--json'],
      { timeout: 15000, maxBuffer: 2 * 1024 * 1024 }
    );
    const parsed = JSON.parse(stdout || '[]');
    const list = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
    if (!list.length) return;

    const details = [];
    for (const msg of list.slice(0, 10)) {
      const text = String(msg.body || msg.snippet || '');
      const fromMatch = text.match(/From:\s*(.+?)(?:\r?\n|\s+PSID:|\s+Time:)/i);
      const psidMatch = text.match(/PSID:\s*([0-9]+)/i);
      const timeMatch = text.match(/Time:\s*([0-9T:.\-Z]+)/i);
      const bodyMatch = text.match(/Message:\s*(.+?)(?:\r?\n|Auto-reply sent:|$)/i);

      const who = (fromMatch?.[1] || 'Page Follower').trim();
      const psid = (psidMatch?.[1] || '').trim();
      const rawTime = timeMatch?.[1] || (msg.internalDate ? new Date(Number(msg.internalDate)).toISOString() : '');
      const d = rawTime ? new Date(rawTime) : null;
      const timeLabel =
        d && !Number.isNaN(d.getTime())
          ? d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
          : 'Recent';
      const content = (bodyMatch?.[1] || msg.snippet || '').trim();
      if (psid && who) {
        upsertMessengerContact(psid, who, content);
      }
      if (content) {
        details.push({ who, time: timeLabel, text: content });
      }
    }

    if (details.length) {
      upsertSummary('messenger', {
        status: 'connected',
        headline: `${details.length} live message${details.length === 1 ? '' : 's'} on Facebook Page Messenger.`,
        details
      });
    }
  } catch {
    // Non-fatal if Gmail CLI is temporarily unavailable
  }
}

// --- Live Auto-Sync: Pulls upcoming Google Calendar events (current year + next year ONLY) ---
async function syncGoogleCalendar() {
  if (!getActiveUser()) return;
  try {
    const nowDate = new Date();
    const startIso = nowDate.toISOString();
    const endIso = `${nowDate.getFullYear() + 1}-12-31T23:59:59Z`;

    const fetchCal = async (calId) => {
      try {
        const { stdout } = await execFileAsync(
          'gcalendar',
          ['readonly', 'events', '--cal', calId, '--start', startIso, '--end', endIso, '--max', '25', '--json'],
          { timeout: 15000, maxBuffer: 2 * 1024 * 1024 }
        );
        const parsed = JSON.parse(stdout || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    };

    const primaryList = await fetchCal('primary');
    const allEvents = [...primaryList].sort((a, b) => {
      const ta = new Date(a.start?.dateTime || a.start?.date || 0).getTime();
      const tb = new Date(b.start?.dateTime || b.start?.date || 0).getTime();
      return ta - tb;
    });

    const todayStr = nowDate.toISOString().slice(0, 10);
    const maxYear = nowDate.getFullYear() + 1;
    const seen = new Set();
    const details = [];
    let todayCount = 0;

    for (const ev of allEvents) {
      const title = String(ev.summary || '').trim();
      if (!title || title === 'Happy birthday!') continue;
      const rawStart = ev.start?.dateTime || ev.start?.date || '';
      if (!rawStart) continue;

      const d = new Date(rawStart);
      if (Number.isNaN(d.getTime()) || d.getFullYear() > maxYear) continue;

      const dedupeKey = `${title}|${rawStart}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      if (rawStart.slice(0, 10) === todayStr) todayCount++;

      const isDateOnly = !ev.start?.dateTime;
      const timeLabel = isDateOnly
        ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        : d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

      const note = String(ev.description || ev.location || 'Scheduled on Google Calendar').trim();
      details.push({ who: title, time: timeLabel, text: note });
      if (details.length >= 10) break;
    }

    upsertSummary('gcalendar', {
      status: 'connected',
      headline: todayCount
        ? `${todayCount} event${todayCount === 1 ? '' : 's'} scheduled today (${details.length} upcoming in ${nowDate.getFullYear()}–${maxYear}).`
        : details.length
          ? `Today is clear — ${details.length} upcoming event${details.length === 1 ? '' : 's'} in ${nowDate.getFullYear()}–${maxYear}.`
          : `Today is clear — 0 upcoming events in ${nowDate.getFullYear()}–${maxYear}.`,
      details
    });
  } catch {
    // Non-fatal if gcalendar CLI is temporarily unavailable
  }
}

server.listen(PORT, HOST, () => {
  console.log(`\n  ✦ MAIN BRAIN CORE ONLINE`);
  console.log(`  ✦ Local URL: http://localhost:${PORT}`);
  console.log(`  ✦ Database:  data/mainbrain.db (SQLite)\n`);
  syncGmailInbox();
  syncMessengerFromGmail();
  syncGoogleCalendar();
  setInterval(syncGmailInbox, 20_000);
  setInterval(syncMessengerFromGmail, 25_000);
  setInterval(syncGoogleCalendar, 15_000);
});
