import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');
const DB_PATH = path.join(DATA_DIR, 'mainbrain.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS agents (
    id TEXT PRIMARY KEY,
    group_name TEXT NOT NULL,
    name TEXT NOT NULL,
    short_name TEXT NOT NULL,
    job TEXT NOT NULL,
    need TEXT NOT NULL,
    sample_result TEXT NOT NULL,
    shell INTEGER NOT NULL DEFAULT 1,
    color TEXT NOT NULL DEFAULT '#38e8ff',
    depends_on TEXT NOT NULL DEFAULT '[]',
    is_enabled INTEGER NOT NULL DEFAULT 1,
    run_count INTEGER NOT NULL DEFAULT 0,
    last_run_at TEXT
  );

  CREATE TABLE IF NOT EXISTS queue_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    created_by TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft',
    platforms TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor TEXT NOT NULL,
    message TEXT NOT NULL,
    level TEXT NOT NULL DEFAULT 'info',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    assigned_agents TEXT NOT NULL DEFAULT '[]',
    stage TEXT NOT NULL DEFAULT 'queued',
    progress INTEGER NOT NULL DEFAULT 0,
    current_update TEXT NOT NULL DEFAULT 'Waiting for AI dispatch...',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS summaries (
    id TEXT PRIMARY KEY,
    platform TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'disconnected',
    headline TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS user_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL DEFAULT 'Master',
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS mcp_connections (
    id TEXT PRIMARY KEY,
    platform TEXT NOT NULL,
    mcp_url TEXT NOT NULL DEFAULT '',
    launch_url TEXT NOT NULL DEFAULT '',
    guide TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'disconnected',
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS ai_skills (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    is_enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS ai_knowledge_docs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL DEFAULT 'skills',
    filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    summary TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS user_memories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT NOT NULL DEFAULT 'text',
    user_input TEXT NOT NULL,
    ai_reply TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
`);

try {
  db.exec(`ALTER TABLE user_accounts ADD COLUMN plan TEXT NOT NULL DEFAULT 'free'`);
} catch {
  // Column already exists
}

try {
  db.exec(`ALTER TABLE ai_knowledge_docs ADD COLUMN category TEXT NOT NULL DEFAULT 'skills'`);
} catch {
  // Column already exists
}

try {
  db.exec(`ALTER TABLE user_accounts ADD COLUMN avatar TEXT NOT NULL DEFAULT 'preset:alex'`);
} catch {
  // Column already exists
}

try {
  db.exec(`ALTER TABLE user_accounts ADD COLUMN username TEXT NOT NULL DEFAULT ''`);
} catch {
  // Column already exists
}

try {
  db.exec(`ALTER TABLE user_accounts ADD COLUMN phone TEXT NOT NULL DEFAULT ''`);
} catch {
  // Column already exists
}

try {
  db.exec(`ALTER TABLE user_accounts ADD COLUMN birthday TEXT NOT NULL DEFAULT ''`);
} catch {
  // Column already exists
}

try {
  db.exec(`ALTER TABLE user_accounts ADD COLUMN location TEXT NOT NULL DEFAULT ''`);
} catch {
  // Column already exists
}

try {
  db.exec(`ALTER TABLE user_accounts ADD COLUMN dict_accepted INTEGER NOT NULL DEFAULT 1`);
} catch {
  // Column already exists
}

// Safe migration: ensure depends_on column exists on older DB files
try {
  db.exec(`ALTER TABLE agents ADD COLUMN depends_on TEXT NOT NULL DEFAULT '[]'`);
} catch {
  // Column already exists
}

const SEED_AGENTS = [
  // Shell 1: Video & Content Creation Studio
  {
    id: 'anim2d',
    group_name: 'Video & Content Studio',
    name: '2D Animation Story Creator',
    short_name: '2D Animation',
    job: 'Creates 2D animated story videos with scenes, voiceover timing, and captions.',
    need: 'Video tool',
    sample_result: 'Rendered 2D animated story video (6 scenes, 45s) ready for Facebook Reels & Discord.',
    shell: 1,
    color: '#a78bfa',
    depends_on: []
  },
  {
    id: 'affil',
    group_name: 'Video & Content Studio',
    name: 'Affiliate Promo Creator',
    short_name: 'Affiliate Promo',
    job: 'Creates product affiliate promotion videos with hooks and tracking links.',
    need: 'None',
    sample_result: 'Produced high-converting affiliate promo video with product link ready for TikTok, Reels & Discord.',
    shell: 1,
    color: '#f472b6',
    depends_on: []
  },
  {
    id: 'gta6',
    group_name: 'Video & Content Studio',
    name: 'GTA 6 Video Clipper',
    short_name: 'GTA 6 Clipper',
    job: 'Cuts viral GTA 6 highlight clips with dynamic captions and hype pacing.',
    need: 'Video tool',
    sample_result: 'Cut 3 viral GTA 6 highlight clips (9:16 vertical) ready for Facebook Reels & Discord.',
    shell: 1,
    color: '#fb923c',
    depends_on: []
  },

  // Shell 2: Posting & Client Acquisition (Publishers wait for Creators!)
  {
    id: 'tiktok',
    group_name: 'Posting & Growth Desk',
    name: 'TikTok Affiliate Poster',
    short_name: 'TikTok Poster',
    job: 'Posts finished affiliate promo videos to TikTok after Affiliate Promo Creator finishes.',
    need: 'TikTok',
    sample_result: 'Published finished affiliate promo video to TikTok with product basket tag.',
    shell: 2,
    color: '#34d399',
    depends_on: ['affil']
  },
  {
    id: 'fbreels',
    group_name: 'Posting & Growth Desk',
    name: 'Facebook Reels Poster',
    short_name: 'FB Reels',
    job: 'Posts completed 2D stories, affiliate videos, and GTA 6 clips to Facebook Reels.',
    need: 'Facebook',
    sample_result: 'Published completed video to Facebook Reels with optimized reach hashtags.',
    shell: 2,
    color: '#2dd4bf',
    depends_on: ['anim2d', 'affil', 'gta6']
  },
  {
    id: 'discord',
    group_name: 'Posting & Growth Desk',
    name: 'Discord Poster',
    short_name: 'Discord Poster',
    job: 'Posts finished videos & affiliate drops to Discord only after creators finish their tasks.',
    need: 'Discord',
    sample_result: 'Posted newly completed video & affiliate drop to your Discord announcement channel.',
    shell: 2,
    color: '#818cf8',
    depends_on: ['anim2d', 'affil', 'gta6']
  },
  {
    id: 'fbpage',
    group_name: 'Posting & Growth Desk',
    name: 'IT Portfolio & FB Page Promoter',
    short_name: 'IT FB Promoter',
    job: 'Posts your IT skills & portfolio on your Facebook Page and business/IT pages so clients email you.',
    need: 'Facebook',
    sample_result: 'Posted portfolio showcase across your FB Page & 12 IT/business pages with your contact email.',
    shell: 2,
    color: '#fbbf24',
    depends_on: []
  },

  // Shell 3: Inbox, Calendar & Messenger Automation
  {
    id: 'email',
    group_name: 'Inbox, Schedule & Comms',
    name: 'Priority Email Manager',
    short_name: 'Email Manager',
    job: 'Summarizes everything you need from your email and prioritizes messages needing a reply.',
    need: 'Gmail',
    sample_result: '14 emails scanned: 3 URGENT client inquiries prioritized for reply, 1 invoice, 10 low priority.',
    shell: 3,
    color: '#38e8ff',
    depends_on: []
  },
  {
    id: 'gcal',
    group_name: 'Inbox, Schedule & Comms',
    name: 'Google Calendar Summarizer',
    short_name: 'Google Calendar',
    job: 'Summarizes your daily and weekly schedule from Google Calendar and spots time clashes.',
    need: 'Google Calendar',
    sample_result: 'Today: 3 meetings & 1 client call at 3:00 PM. Tomorrow 10:00 AM and 10:30 AM overlap.',
    shell: 3,
    color: '#60a5fa',
    depends_on: []
  },
  {
    id: 'messenger',
    group_name: 'Inbox, Schedule & Comms',
    name: 'Messenger Auto-Responder',
    short_name: 'Messenger AI',
    job: 'Summarizes all Messenger chats and automatically sends replies to incoming messages every time.',
    need: 'Messenger',
    sample_result: 'Summarized 9 Messenger threads and auto-replied to 4 new client/follower messages.',
    shell: 3,
    color: '#c084fc',
    depends_on: []
  }
];

const SEED_QUEUE = [
  {
    title: 'IT Portfolio Showcase: "Need a Website or IT System? View my portfolio & email me!"',
    created_by: 'fbpage',
    status: 'draft',
    platforms: ['Facebook Page', 'IT & Business Pages']
  }
];

const SEED_PROJECTS = [
  {
    title: 'Affiliate Video → TikTok, Reels & Discord Pipeline',
    assigned_agents: ['affil', 'tiktok', 'fbreels', 'discord'],
    stage: 'queued',
    progress: 15,
    current_update: 'Step 1: Affiliate Promo Creator must finish the video before TikTok, Reels & Discord can post.'
  },
  {
    title: 'GTA 6 Viral Clips & 2D Animation Story Drop',
    assigned_agents: ['anim2d', 'gta6', 'fbreels', 'discord'],
    stage: 'in_progress',
    progress: 35,
    current_update: '2D Animation Story Creator & GTA 6 Clipper are preparing videos for Reels & Discord.'
  },
  {
    title: 'IT Portfolio Outreach & Client Inbox Triage',
    assigned_agents: ['fbpage', 'email', 'gcal', 'messenger'],
    stage: 'in_progress',
    progress: 50,
    current_update: 'Promoting portfolio on IT/business FB pages while prioritizing client emails & Messenger auto-replies.'
  }
];

function seedOrUpgradeRoster() {
  const hasNewRoster = db.prepare("SELECT COUNT(*) AS c FROM agents WHERE id = 'gta6'").get().c > 0;
  if (!hasNewRoster) {
    // Upgrade cleanly from older sample roster to the user's exact 10-agent roster
    db.exec('DELETE FROM agents; DELETE FROM queue_items; DELETE FROM projects; DELETE FROM activity_logs;');
    setSetting('total_runs', '0');

    const insertAgent = db.prepare(`
      INSERT INTO agents (id, group_name, name, short_name, job, need, sample_result, shell, color, depends_on)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const a of SEED_AGENTS) {
      insertAgent.run(
        a.id,
        a.group_name,
        a.name,
        a.short_name,
        a.job,
        a.need,
        a.sample_result,
        a.shell,
        a.color,
        JSON.stringify(a.depends_on)
      );
    }

    const insertQueue = db.prepare(`
      INSERT INTO queue_items (title, created_by, status, platforms)
      VALUES (?, ?, ?, ?)
    `);
    for (const q of SEED_QUEUE) {
      insertQueue.run(q.title, q.created_by, q.status, JSON.stringify(q.platforms));
    }

    const insertProj = db.prepare(`
      INSERT INTO projects (title, assigned_agents, stage, progress, current_update)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const p of SEED_PROJECTS) {
      insertProj.run(p.title, JSON.stringify(p.assigned_agents), p.stage, p.progress, p.current_update);
    }

    addLog(
      'Main Brain',
      '10 custom AI robots synchronized. Posting agents (TikTok, FB Reels, Discord) will wait until creators finish their videos.',
      'system'
    );
  }

  const settingCount = db.prepare('SELECT COUNT(*) AS c FROM settings').get().c;
  if (settingCount === 0) {
    setSetting('voice_enabled', 'true');
    setSetting('continuous_mode', 'false');
    setSetting('total_runs', '0');
  }
  if (!getSetting('elevenlabs_voice_id')) {
    setSetting('elevenlabs_voice_id', 'NoLUBf40dkvyOmP4uxfh');
  }

  // Keep clear, plain-English agent names synchronized on existing DBs
  const specificShortNames = {
    anim2d: '2D Animator',
    affil: 'Affiliate Video',
    gta6: 'GTA 6 Clipper',
    tiktok: 'TikTok Poster',
    fbreels: 'Facebook Reels',
    discord: 'Discord Poster',
    fbpage: 'Facebook Page',
    email: 'Gmail Manager',
    gcal: 'Google Calendar',
    messenger: 'Messenger'
  };
  const updName = db.prepare('UPDATE agents SET short_name = ? WHERE id = ?');
  for (const [id, sn] of Object.entries(specificShortNames)) {
    updName.run(sn, id);
  }

  // Seed default platform summaries if empty (generic placeholders safe for GitHub)
  const sumCount = db.prepare('SELECT COUNT(*) AS c FROM summaries').get().c;
  if (sumCount === 0) {
    const insSum = db.prepare(`
      INSERT INTO summaries (id, platform, status, headline, details)
      VALUES (?, ?, ?, ?, ?)
    `);
    const defaults = [
      ['gmail', 'Gmail', 'disconnected', 'Connect Gmail to summarize priority emails.', []],
      ['gcalendar', 'Google Calendar', 'disconnected', 'Connect Google Calendar to view today and upcoming events.', []],
      ['messenger', 'Facebook Messenger', 'disconnected', 'Authorize Facebook to summarize Messenger chats and auto-replies.', []],
      ['fb_notifications', 'Facebook Notifications', 'disconnected', 'Authorize Facebook to summarize your account notifications.', []],
      ['fb_page', 'Facebook Page Notifications', 'disconnected', 'Authorize your Facebook Page to track client messages, comments, and leads.', []]
    ];
    for (const [id, platform, status, headline, details] of defaults) {
      insSum.run(id, platform, status, headline, JSON.stringify(details));
    }
  }

  // Seed default MCP platform connections if empty
  const mcpCount = db.prepare('SELECT COUNT(*) AS c FROM mcp_connections').get().c;
  if (mcpCount === 0) {
    const insMcp = db.prepare(`
      INSERT INTO mcp_connections (id, platform, mcp_url, launch_url, guide, status)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const defaultMcps = [
      ['gmail', 'Gmail', 'mcp://gmail-plugin', 'https://mail.google.com', 'Connect Gmail OAuth or Zapier MCP to sync inbox and send emails.', 'connected'],
      ['gcalendar', 'Google Calendar', 'mcp://gcalendar-plugin', 'https://calendar.google.com', 'Connect Google Calendar OAuth to auto-sync your upcoming events.', 'connected'],
      ['fb_page', 'Facebook Pages', 'https://mcp.zapier.com/api/mcp/s/facebook-pages', 'https://business.facebook.com', 'Authorize your Facebook Page in Zapier MCP to read posts & comments.', 'connected'],
      ['messenger', 'Facebook Messenger', 'https://mcp.zapier.com/api/mcp/s/facebook-messenger', 'https://www.messenger.com', 'Connect Facebook Messenger in Zapier MCP for Page Inbox auto-replies.', 'connected'],
      ['zapier', 'Zapier MCP Hub', 'https://mcp.zapier.com', 'https://mcp.zapier.com', 'Central hub to add or reconnect 10,000+ app actions & automated Zaps.', 'connected'],
      ['tiktok', 'TikTok', '', 'https://www.tiktok.com/creator-center', 'Paste your TikTok MCP endpoint or connect via Zapier when ready.', 'disconnected'],
      ['discord', 'Discord', '', 'https://discord.com/developers/applications', 'Paste your Discord MCP/webhook endpoint to auto-post finished videos.', 'disconnected']
    ];
    for (const row of defaultMcps) insMcp.run(...row);
  }

  // Seed starter AI skills if empty
  const skillCount = db.prepare('SELECT COUNT(*) AS c FROM ai_skills').get().c;
  if (skillCount === 0) {
    const insSkill = db.prepare('INSERT INTO ai_skills (name, description, is_enabled) VALUES (?, ?, 1)');
    insSkill.run('Clean Code Specialist', 'Write simple, modular, secure code with clear comments for developers.');
    insSkill.run('Social & Growth Strategist', 'Craft high-retention hooks for Reels, TikTok, and IT portfolio posts.');
  }

  // Default appearance & AI instructions
  if (!getSetting('theme')) setSetting('theme', 'dark');
  if (!getSetting('always_english')) setSetting('always_english', 'true');
  if (!getSetting('improve_ai_data')) setSetting('improve_ai_data', 'true');
  if (getSetting('ai_special_instructions', null) === null) {
    setSetting('ai_special_instructions', 'Always respond in clear English and automatically translate any non-English user prompt into English.');
  }
  // Ensure owner Richard Belen always holds the Unlimited Advanced tier
  db.prepare("UPDATE user_accounts SET plan = 'advanced' WHERE lower(email) = 'richardbelen99@gmail.com'").run();
}

export function getSetting(key, fallback = null) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

export function setSetting(key, value) {
  db.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, String(value));
}

export function incrementTotalRuns(delta = 1) {
  const current = parseInt(getSetting('total_runs', '0'), 10) || 0;
  setSetting('total_runs', String(current + delta));
  return current + delta;
}

export function addLog(actor, message, level = 'info') {
  const stmt = db.prepare(`
    INSERT INTO activity_logs (actor, message, level)
    VALUES (?, ?, ?)
  `);
  const res = stmt.run(actor, message, level);
  return db.prepare('SELECT * FROM activity_logs WHERE id = ?').get(res.lastInsertRowid);
}

function hydrateAgent(row) {
  if (!row) return null;
  const depends_on = safeJsonParse(row.depends_on, []);
  return {
    ...row,
    is_enabled: Boolean(row.is_enabled),
    depends_on
  };
}

export function getAgents() {
  const agents = db.prepare('SELECT * FROM agents ORDER BY shell ASC, rowid ASC').all().map(hydrateAgent);
  const byId = new Map(agents.map(a => [a.id, a]));
  return agents.map(a => {
    const waitingFor = a.depends_on.length
      ? !a.depends_on.some(depId => (byId.get(depId)?.run_count || 0) > 0)
      : false;
    return { ...a, waiting_for_creators: waitingFor };
  });
}

export function getAgent(id) {
  const all = getAgents();
  return all.find(a => a.id === id) || null;
}

export function checkAgentDependencies(id) {
  const agent = getAgent(id);
  if (!agent) return { ok: false, error: 'Agent not found' };
  if (!agent.depends_on.length) return { ok: true, agent };

  const creators = agent.depends_on.map(depId => getAgent(depId)).filter(Boolean);
  const completedCreators = creators.filter(c => c.run_count > 0);
  if (completedCreators.length === 0) {
    const names = creators.map(c => c.name).join(' or ');
    return {
      ok: false,
      blocked: true,
      requiredIds: agent.depends_on,
      error: `${agent.name} cannot post yet. Waiting for ${names} to finish creating a video first.`
    };
  }
  return { ok: true, agent, readyFrom: completedCreators.map(c => c.name) };
}

export function toggleAgent(id, forceState = null) {
  const agent = getAgent(id);
  if (!agent) return null;
  const nextState = forceState === null ? !agent.is_enabled : Boolean(forceState);
  db.prepare('UPDATE agents SET is_enabled = ? WHERE id = ?').run(nextState ? 1 : 0, id);
  return getAgent(id);
}

export function recordAgentRun(id) {
  const agent = getAgent(id);
  if (!agent) return null;
  const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  db.prepare('UPDATE agents SET run_count = run_count + 1, last_run_at = ? WHERE id = ?').run(nowStr, id);
  incrementTotalRuns(1);

  let createdDraft = null;
  if (id === 'anim2d') {
    createdDraft = createQueueItem({
      title: '2D Animation Story Video: "The Midnight Legend" (6 scenes, ready to post)',
      created_by: 'anim2d',
      platforms: ['Facebook Reels', 'Discord']
    });
  } else if (id === 'affil') {
    createdDraft = createQueueItem({
      title: 'Affiliate Promo Video: Top Gadget Deal + Affiliate Link (ready for TikTok/Reels/Discord)',
      created_by: 'affil',
      platforms: ['TikTok', 'Facebook Reels', 'Discord']
    });
  } else if (id === 'gta6') {
    createdDraft = createQueueItem({
      title: 'GTA 6 Viral Highlight Clip: Vice City Stunt Edit (9:16 vertical, ready to post)',
      created_by: 'gta6',
      platforms: ['Facebook Reels', 'Discord']
    });
  } else if (id === 'fbpage') {
    createdDraft = createQueueItem({
      title: 'IT Portfolio Post: "Web & Software Dev available — view portfolio & email me for a quote"',
      created_by: 'fbpage',
      platforms: ['Facebook Page', 'IT & Business Pages']
    });
  }

  // Also record a structured Name + Time + Message entry for this agent so clicking it shows one clean feed
  addLog(agent.short_name, `[${nowStr}] ${agent.sample_result}`, 'agent');

  return { agent: getAgent(id), createdDraft };
}

export function getQueue() {
  return db.prepare('SELECT * FROM queue_items ORDER BY id DESC').all().map(row => ({
    ...row,
    platforms: safeJsonParse(row.platforms, [])
  }));
}

export function getQueueItem(id) {
  const row = db.prepare('SELECT * FROM queue_items WHERE id = ?').get(id);
  if (!row) return null;
  return { ...row, platforms: safeJsonParse(row.platforms, []) };
}

export function createQueueItem({ title, created_by = 'affil', platforms = ['TikTok'] }) {
  const stmt = db.prepare(`
    INSERT INTO queue_items (title, created_by, status, platforms)
    VALUES (?, ?, 'draft', ?)
  `);
  const res = stmt.run(title, created_by, JSON.stringify(platforms));
  return getQueueItem(res.lastInsertRowid);
}

export function updateQueueItem(id, { status, platforms, title }) {
  const existing = getQueueItem(id);
  if (!existing) return null;
  const nextStatus = status ?? existing.status;
  const nextPlatforms = platforms ?? existing.platforms;
  const nextTitle = title ?? existing.title;
  db.prepare(`
    UPDATE queue_items
    SET title = ?, status = ?, platforms = ?, updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `).run(nextTitle, nextStatus, JSON.stringify(nextPlatforms), id);
  return getQueueItem(id);
}

export function deleteQueueItem(id) {
  const res = db.prepare('DELETE FROM queue_items WHERE id = ?').run(id);
  return res.changes > 0;
}

export function getLogs(limit = 50) {
  return db.prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT ?').all(limit);
}

export function getProjects() {
  return db.prepare('SELECT * FROM projects ORDER BY id DESC').all().map(row => ({
    ...row,
    assigned_agents: safeJsonParse(row.assigned_agents, [])
  }));
}

export function getProject(id) {
  const row = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  if (!row) return null;
  return { ...row, assigned_agents: safeJsonParse(row.assigned_agents, []) };
}

export function createProject({
  title,
  assigned_agents = ['affil', 'tiktok'],
  stage = 'in_progress',
  progress = 15,
  current_update = 'Main Brain assigned your request to the 3D AI team.'
}) {
  const stmt = db.prepare(`
    INSERT INTO projects (title, assigned_agents, stage, progress, current_update)
    VALUES (?, ?, ?, ?, ?)
  `);
  const res = stmt.run(title, JSON.stringify(assigned_agents), stage, progress, current_update);
  return getProject(res.lastInsertRowid);
}

export function updateProject(id, { title, assigned_agents, stage, progress, current_update }) {
  const existing = getProject(id);
  if (!existing) return null;
  const nextTitle = title ?? existing.title;
  const nextAgents = assigned_agents ?? existing.assigned_agents;
  const nextStage = stage ?? existing.stage;
  const nextProgress = typeof progress === 'number' ? Math.max(0, Math.min(100, Math.round(progress))) : existing.progress;
  const nextUpdate = current_update ?? existing.current_update;

  db.prepare(`
    UPDATE projects
    SET title = ?, assigned_agents = ?, stage = ?, progress = ?, current_update = ?, updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `).run(nextTitle, JSON.stringify(nextAgents), nextStage, nextProgress, nextUpdate, id);
  return getProject(id);
}

export function deleteProject(id) {
  const res = db.prepare('DELETE FROM projects WHERE id = ?').run(id);
  return res.changes > 0;
}

export function getSummaries() {
  return db.prepare("SELECT * FROM summaries WHERE id != 'fb_notifications' ORDER BY rowid ASC").all().map(row => ({
    ...row,
    details: safeJsonParse(row.details, [])
  }));
}

export function upsertSummary(id, { status, headline, details }) {
  const existing = db.prepare('SELECT * FROM summaries WHERE id = ?').get(id);
  if (!existing) return null;
  const nextStatus = status ?? existing.status;
  const nextHeadline = headline ?? existing.headline;
  const nextDetails = Array.isArray(details) ? JSON.stringify(details) : existing.details;
  db.prepare(`
    UPDATE summaries
    SET status = ?, headline = ?, details = ?, updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `).run(nextStatus, nextHeadline, nextDetails, id);
  const updated = db.prepare('SELECT * FROM summaries WHERE id = ?').get(id);
  return { ...updated, details: safeJsonParse(updated.details, []) };
}

// --- User Account & Profile (scrypt salted password hashing) ---
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function getActiveUser() {
  const activeId = parseInt(getSetting('active_user_id', '0'), 10);
  if (!activeId) return null;
  return db
    .prepare('SELECT id, name, username, email, phone, birthday, location, title, avatar, plan, dict_accepted, created_at FROM user_accounts WHERE id = ?')
    .get(activeId) || null;
}

export function deleteActiveUserAccount() {
  const current = getActiveUser();
  if (!current) return false;
  db.prepare('DELETE FROM user_accounts WHERE id = ?').run(current.id);
  setSetting('active_user_id', '0');
  return true;
}

export function updateActiveUserPlan(plan) {
  const current = getActiveUser();
  if (!current) return null;
  // Owner account Richard Belen is permanently locked to Unlimited Advanced tier
  if (String(current.email || '').toLowerCase() === 'richardbelen99@gmail.com') {
    db.prepare("UPDATE user_accounts SET plan = 'advanced' WHERE id = ?").run(current.id);
    return getActiveUser();
  }
  const safePlan = ['free', 'pro', 'advanced'].includes(plan) ? plan : 'free';
  db.prepare('UPDATE user_accounts SET plan = ? WHERE id = ?').run(safePlan, current.id);
  return getActiveUser();
}

// --- Saved User Inputs & Voice History (for AI Continuous Improvement & Data Control) ---
export function getUserMemories(limit = 40) {
  return db.prepare('SELECT * FROM user_memories ORDER BY id DESC LIMIT ?').all(limit);
}

export function addUserMemory({ source = 'text', user_input, ai_reply }) {
  if (getSetting('improve_ai_data', 'true') !== 'true') return null;
  const cleanIn = String(user_input || '').trim();
  const cleanOut = String(ai_reply || '').trim();
  if (!cleanIn) return null;
  const info = db
    .prepare('INSERT INTO user_memories (source, user_input, ai_reply) VALUES (?, ?, ?)')
    .run(source === 'voice' ? 'voice' : 'text', cleanIn.slice(0, 1000), cleanOut.slice(0, 1000));
  return db.prepare('SELECT * FROM user_memories WHERE id = ?').get(Number(info.lastInsertRowid));
}

export function deleteUserMemory(id) {
  const res = db.prepare('DELETE FROM user_memories WHERE id = ?').run(id);
  return res.changes > 0;
}

export function clearAllUserMemories() {
  db.prepare('DELETE FROM user_memories').run();
  return true;
}

export function getTodayMemoryCount() {
  const row = db
    .prepare("SELECT COUNT(*) AS c FROM user_memories WHERE date(created_at) = date('now', 'localtime')")
    .get();
  return row?.c || 0;
}

export function logoutActiveUser() {
  setSetting('active_user_id', '0');
  return true;
}

export function loginUserAccount({ email, password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const row = db.prepare('SELECT * FROM user_accounts WHERE email = ?').get(cleanEmail);
  if (!row) return null;
  const [salt, storedHash] = String(row.password_hash || '').split(':');
  if (!salt || !storedHash) return null;
  const derived = crypto.scryptSync(String(password || ''), salt, 64);
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (derived.length !== storedBuf.length || !crypto.timingSafeEqual(derived, storedBuf)) {
    return null;
  }
  setSetting('active_user_id', String(row.id));
  return getActiveUser();
}

export function createUserAccount({
  name,
  username = '',
  email,
  phone = '',
  birthday = '',
  location = '',
  title = 'Master',
  password,
  avatar = 'preset:alex',
  plan = 'free',
  dict_accepted = true
}) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(name || '').trim();
  const cleanUser = String(username || '').trim().slice(0, 40);
  const cleanPhone = String(phone || '').trim().slice(0, 32);
  const cleanBday = String(birthday || '').trim().slice(0, 20);
  const cleanLoc = String(location || '').trim().slice(0, 80);
  const cleanTitle = String(title || 'Master').trim() || 'Master';
  const cleanAvatar = String(avatar || getSetting('user_avatar', 'preset:alex'));
  const cleanPlan = cleanEmail === 'richardbelen99@gmail.com'
    ? 'advanced'
    : (['free', 'pro', 'advanced'].includes(plan) ? plan : 'free');
  const passwordHash = hashPassword(password);
  const info = db
    .prepare(
      'INSERT INTO user_accounts (name, username, email, phone, birthday, location, title, password_hash, avatar, plan, dict_accepted) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(cleanName, cleanUser, cleanEmail, cleanPhone, cleanBday, cleanLoc, cleanTitle, passwordHash, cleanAvatar, cleanPlan, dict_accepted ? 1 : 0);
  const id = Number(info.lastInsertRowid);
  setSetting('active_user_id', String(id));
  setSetting('user_avatar', cleanAvatar);
  return db
    .prepare('SELECT id, name, username, email, phone, birthday, location, title, avatar, plan, dict_accepted, created_at FROM user_accounts WHERE id = ?')
    .get(id);
}

export function updateActiveUser({ name, username, email, phone, birthday, location, title, avatar }) {
  if (avatar !== undefined) {
    setSetting('user_avatar', String(avatar));
  }
  const current = getActiveUser();
  if (!current) return null;
  const nextName = String(name ?? current.name).trim() || current.name;
  const nextUser = username !== undefined ? String(username).trim().slice(0, 40) : (current.username || '');
  const nextEmail = String(email ?? current.email).trim().toLowerCase() || current.email;
  const nextPhone = phone !== undefined ? String(phone).trim().slice(0, 32) : (current.phone || '');
  const nextBday = birthday !== undefined ? String(birthday).trim().slice(0, 20) : (current.birthday || '');
  const nextLoc = location !== undefined ? String(location).trim().slice(0, 80) : (current.location || '');
  const nextTitle = String(title ?? current.title).trim() || 'Master';
  const nextAvatar = avatar !== undefined ? String(avatar) : (current.avatar || 'preset:alex');
  db.prepare('UPDATE user_accounts SET name = ?, username = ?, email = ?, phone = ?, birthday = ?, location = ?, title = ?, avatar = ? WHERE id = ?')
    .run(nextName, nextUser, nextEmail, nextPhone, nextBday, nextLoc, nextTitle, nextAvatar, current.id);
  return db
    .prepare('SELECT id, name, username, email, phone, birthday, location, title, avatar, dict_accepted, created_at FROM user_accounts WHERE id = ?')
    .get(current.id);
}

// --- AI Uploaded Knowledge Documents (PDF / DOC / TXT — separated by 'skills' vs 'rules') ---
export function getKnowledgeDocs() {
  return db.prepare('SELECT * FROM ai_knowledge_docs ORDER BY id DESC').all();
}

export function addKnowledgeDoc({ category = 'skills', filename, mime_type, summary }) {
  const safeCat = category === 'rules' ? 'rules' : 'skills';
  const info = db
    .prepare('INSERT INTO ai_knowledge_docs (category, filename, mime_type, summary) VALUES (?, ?, ?, ?)')
    .run(safeCat, String(filename).trim(), String(mime_type || 'text/plain').trim(), String(summary).trim());
  return db.prepare('SELECT * FROM ai_knowledge_docs WHERE id = ?').get(Number(info.lastInsertRowid));
}

export function deleteKnowledgeDoc(id) {
  const res = db.prepare('DELETE FROM ai_knowledge_docs WHERE id = ?').run(id);
  return res.changes > 0;
}

// --- Platform MCP Connections ---
export function getMcpConnections() {
  return db.prepare('SELECT * FROM mcp_connections ORDER BY rowid ASC').all();
}

export function updateMcpConnection(id, { mcp_url, launch_url, status }) {
  const existing = db.prepare('SELECT * FROM mcp_connections WHERE id = ?').get(id);
  if (!existing) return null;
  const nextUrl = mcp_url !== undefined ? String(mcp_url).trim() : existing.mcp_url;
  const nextLaunch = launch_url !== undefined ? String(launch_url).trim() : existing.launch_url;
  const nextStatus = status === 'connected' || status === 'disconnected' ? status : (nextUrl ? 'connected' : 'disconnected');
  db.prepare(`
    UPDATE mcp_connections
    SET mcp_url = ?, launch_url = ?, status = ?, updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `).run(nextUrl, nextLaunch, nextStatus, id);
  return db.prepare('SELECT * FROM mcp_connections WHERE id = ?').get(id);
}

// --- AI Skills ---
export function getAiSkills() {
  return db.prepare('SELECT * FROM ai_skills ORDER BY id ASC').all().map((r) => ({ ...r, is_enabled: Boolean(r.is_enabled) }));
}

export function addAiSkill({ name, description }) {
  const info = db
    .prepare('INSERT INTO ai_skills (name, description, is_enabled) VALUES (?, ?, 1)')
    .run(String(name).trim(), String(description).trim());
  const row = db.prepare('SELECT * FROM ai_skills WHERE id = ?').get(Number(info.lastInsertRowid));
  return { ...row, is_enabled: Boolean(row.is_enabled) };
}

export function toggleAiSkill(id, isEnabled = null) {
  const existing = db.prepare('SELECT * FROM ai_skills WHERE id = ?').get(id);
  if (!existing) return null;
  const next = isEnabled === null ? (existing.is_enabled ? 0 : 1) : (isEnabled ? 1 : 0);
  db.prepare('UPDATE ai_skills SET is_enabled = ? WHERE id = ?').run(next, id);
  const row = db.prepare('SELECT * FROM ai_skills WHERE id = ?').get(id);
  return { ...row, is_enabled: Boolean(row.is_enabled) };
}

export function deleteAiSkill(id) {
  const res = db.prepare('DELETE FROM ai_skills WHERE id = ?').run(id);
  return res.changes > 0;
}

export function getFullState() {
  const agents = getAgents();
  const queue = getQueue();
  const logs = getLogs(50);
  const projects = getProjects();
  const summaries = getSummaries();
  const profile = getActiveUser();
  const mcpConnections = getMcpConnections();
  const aiSkills = getAiSkills();
  const knowledgeDocs = getKnowledgeDocs();
  const memories = getUserMemories(30);
  const settings = {
    voice_enabled: true,
    continuous_mode: getSetting('continuous_mode', 'false') === 'true',
    theme: getSetting('theme', 'dark') === 'light' ? 'light' : 'dark',
    always_english: getSetting('always_english', 'true') === 'true',
    improve_ai_data: getSetting('improve_ai_data', 'true') === 'true',
    ai_special_instructions: getSetting('ai_special_instructions', ''),
    user_avatar: profile?.avatar || getSetting('user_avatar', 'preset:initials'),
    elevenlabs_voice_id: getSetting('elevenlabs_voice_id', 'NoLUBf40dkvyOmP4uxfh'),
    elevenlabs_configured: Boolean(process.env.ELEVENLABS_API_KEY || getSetting('elevenlabs_api_key', '')),
    gemini_configured: Boolean(process.env.GEMINI_API_KEY || getSetting('gemini_api_key', ''))
  };
  const stats = {
    activeAgents: agents.filter(a => a.is_enabled).length,
    totalAgents: agents.length,
    totalRuns: parseInt(getSetting('total_runs', '0'), 10) || 0,
    waitingQueue: queue.filter(q => q.status !== 'posted').length,
    activeProjects: projects.filter(p => p.stage !== 'completed').length,
    todayPrompts: getTodayMemoryCount(),
    savedMemories: db.prepare('SELECT COUNT(*) AS c FROM user_memories').get()?.c || 0
  };
  return { agents, queue, logs, projects, summaries, profile, mcpConnections, aiSkills, knowledgeDocs, memories, settings, stats };
}

function safeJsonParse(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

// --- Facebook Messenger Contacts (auto-learned from Aprosopo Page Messenger alerts) ---
db.exec(`
  CREATE TABLE IF NOT EXISTS messenger_contacts (
    psid TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    last_message TEXT DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
`);

export function upsertMessengerContact(psid, name, lastMessage = '') {
  const cleanPsid = String(psid || '').trim();
  const cleanName = String(name || '').trim();
  if (!cleanPsid || !cleanName || cleanPsid === '234567890123456') return null;
  db.prepare(`
    INSERT INTO messenger_contacts (psid, name, last_message, updated_at)
    VALUES (?, ?, ?, datetime('now', 'localtime'))
    ON CONFLICT(psid) DO UPDATE SET
      name = excluded.name,
      last_message = CASE WHEN excluded.last_message != '' THEN excluded.last_message ELSE messenger_contacts.last_message END,
      updated_at = datetime('now', 'localtime')
  `).run(cleanPsid, cleanName, String(lastMessage || '').slice(0, 240));
  return db.prepare('SELECT * FROM messenger_contacts WHERE psid = ?').get(cleanPsid);
}

export function getMessengerContacts() {
  return db.prepare('SELECT * FROM messenger_contacts ORDER BY updated_at DESC').all();
}

export function findMessengerContactByName(text) {
  const contacts = getMessengerContacts();
  if (!contacts.length) return null;
  const lower = String(text || '').toLowerCase();
  // 1. Exact full name match inside prompt
  for (const c of contacts) {
    if (lower.includes(c.name.toLowerCase())) return c;
  }
  // 2. Partial first/last name match (at least 3 chars)
  for (const c of contacts) {
    const parts = c.name.toLowerCase().split(/\s+/).filter((p) => p.length >= 3);
    if (parts.some((p) => lower.includes(p))) return c;
  }
  // 3. Fallback to most recent follower who messaged the page
  return contacts[0];
}

// Seed known live Aprosopo follower contact if table is empty
if (db.prepare('SELECT COUNT(*) AS c FROM messenger_contacts').get()?.c === 0) {
  upsertMessengerContact('30590522627201370', 'John Paul Gonzaga', 'Hello');
}

seedOrUpgradeRoster();
