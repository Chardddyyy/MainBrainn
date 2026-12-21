import {
  getAgents,
  getAgent,
  checkAgentDependencies,
  toggleAgent,
  recordAgentRun,
  getQueue,
  updateQueueItem,
  incrementTotalRuns,
  addLog,
  getProjects,
  createProject,
  getSetting,
  getActiveUser,
  getAiSkills,
  getKnowledgeDocs,
  getUserMemories,
  findMessengerContactByName
} from './db.js';

function getUserTitle() {
  return getActiveUser()?.title?.trim() || 'Master';
}

function getUserFullName() {
  return getActiveUser()?.name?.trim() || 'Richard Belen';
}

function buildAiDirectives() {
  const title = getUserTitle();
  const alwaysEnglish = getSetting('always_english', 'true') === 'true';
  const improveAi = getSetting('improve_ai_data', 'true') === 'true';
  const customRules = String(getSetting('ai_special_instructions', '') || '').trim();
  const activeSkills = getAiSkills().filter((s) => s.is_enabled);
  const docs = getKnowledgeDocs().slice(0, 6);
  const recentMemories = improveAi ? getUserMemories(6) : [];

  const parts = [`Always address the user respectfully as "${title}".`];
  if (alwaysEnglish) {
    parts.push('ALWAYS respond in clear English and automatically translate any non-English user prompts into English.');
  }
  if (activeSkills.length) {
    parts.push(`Active learned skills: ${activeSkills.map((s) => `${s.name} (${s.description})`).join('; ')}.`);
  }
  if (docs.length) {
    parts.push(`Uploaded knowledge documents to apply everywhere: ${docs.map((d) => `[${d.filename}: ${d.summary}]`).join(' ')}`);
  }
  if (recentMemories.length) {
    parts.push(
      `Recent learned context from user history (use this to understand their preferences and improve accuracy): ${recentMemories
        .map((m) => `User(${m.source}): "${m.user_input.slice(0, 80)}"`)
        .join(' | ')}`
    );
  }
  if (customRules) {
    parts.push(`Special instructions: ${customRules}`);
  }
  return parts.join(' ');
}

/**
 * Analyzes an uploaded PDF, DOC/DOCX, TXT, or Markdown file using Gemini 3.1 Flash Lite
 * and extracts concise, reusable rules/knowledge for Main Brain to apply across all tasks.
 */
export async function analyzeUploadedDocument({ filename, mimeType, base64Data, plainText = '' }) {
  const apiKey = process.env.GEMINI_API_KEY || getSetting('gemini_api_key', '');
  const prompt = `Analyze this uploaded file ("${filename}") for Main Brain AI. Extract the key instructions, skills, workflows, or facts the AI should remember and apply across all future tasks. Return a clear, dense 2-to-4 sentence summary in plain English (no markdown symbols).`;

  if (apiKey) {
    for (const model of ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite']) {
      try {
        const parts = [{ text: prompt }];
        if (plainText) {
          parts.push({ text: `File content:\n${plainText.slice(0, 12000)}` });
        } else if (base64Data) {
          const safeMime = mimeType === 'application/pdf' ? 'application/pdf' : 'text/plain';
          parts.push({ inline_data: { mime_type: safeMime, data: base64Data } });
        }
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(15000),
            body: JSON.stringify({
              contents: [{ role: 'user', parts }],
              generationConfig: { temperature: 0.25, maxOutputTokens: 260 }
            })
          }
        );
        if (res.ok) {
          const data = await res.json();
          const out = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (out) return out.replace(/[*#_`]/g, '');
        }
      } catch {
        continue;
      }
    }
  }

  return plainText
    ? `Loaded "${filename}": ${plainText.replace(/\s+/g, ' ').trim().slice(0, 220)}`
    : `Uploaded "${filename}" and attached it to Main Brain's active knowledge base.`;
}

const AGENT_KEYWORDS = {
  anim2d: ['2d', 'animation', 'animated', 'cartoon', 'story video'],
  affil: ['affiliate', 'promo', 'product promo'],
  gta6: ['gta', 'gta 6', 'gta6', 'clipper'],
  tiktok: ['tiktok', 'tik tok'],
  fbreels: ['reel', 'reels', 'facebook reels', 'fb reels'],
  discord: ['discord'],
  fbpage: ['portfolio', 'facebook page', 'fb page', 'it page', 'business page'],
  email: ['email', 'emails', 'inbox', 'gmail'],
  gcal: ['calendar', 'google calendar', 'schedule', 'meetings'],
  messenger: ['messenger', 'fb messenger', 'auto reply', 'auto message']
};

function findMentionedAgents(text) {
  const hits = [];
  for (const [id, words] of Object.entries(AGENT_KEYWORDS)) {
    if (words.some((w) => new RegExp(`\\b${w}\\b`, 'i').test(text))) {
      hits.push(id);
    }
  }
  return hits;
}

export function pickAgentsForRequest(text) {
  const found = findMentionedAgents(text);
  if (found.length) return found;
  const lower = String(text || '').toLowerCase();
  if (/portfolio|website|it|client|hire|business/.test(lower)) {
    return ['fbpage', 'email', 'messenger'];
  }
  if (/video|viral|upload|post/.test(lower)) {
    return ['affil', 'gta6', 'fbreels', 'discord'];
  }
  return ['affil', 'tiktok', 'discord'];
}

function getGreetingByHour() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

/**
 * Pure safe recursive-descent arithmetic evaluator (zero eval / zero Function constructor)
 */
function safeEvaluateMath(expr) {
  const tokens = expr.match(/\d+(?:\.\d+)?|[+\-*/()]/g);
  if (!tokens) return null;
  let pos = 0;

  function parseExpr() {
    let val = parseTerm();
    while (tokens[pos] === '+' || tokens[pos] === '-') {
      const op = tokens[pos++];
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  }

  function parseTerm() {
    let val = parseFactor();
    while (tokens[pos] === '*' || tokens[pos] === '/') {
      const op = tokens[pos++];
      const rhs = parseFactor();
      if (op === '/' && rhs === 0) return NaN;
      val = op === '*' ? val * rhs : val / rhs;
    }
    return val;
  }

  function parseFactor() {
    if (tokens[pos] === '+') {
      pos++;
      return parseFactor();
    }
    if (tokens[pos] === '-') {
      pos++;
      return -parseFactor();
    }
    if (tokens[pos] === '(') {
      pos++;
      const val = parseExpr();
      if (tokens[pos] !== ')') return NaN;
      pos++;
      return val;
    }
    const num = Number(tokens[pos++]);
    return Number.isFinite(num) ? num : NaN;
  }

  const result = parseExpr();
  if (pos !== tokens.length || !Number.isFinite(result)) return null;
  return result;
}

/**
 * Safe math evaluator for spoken/typed calculations ("25 times 14", "15% of 4000", "(10 + 5) * 3")
 */
function trySolveMath(text) {
  const pctMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(\d+(?:\.\d+)?)/i);
  if (pctMatch) {
    const p = parseFloat(pctMatch[1]);
    const total = parseFloat(pctMatch[2]);
    const val = Number(((p / 100) * total).toFixed(4));
    return `${p} percent of ${total} is ${val}.`;
  }

  const expr = text
    .replace(/^(what is|what's|calculate|compute|solve|how much is)\s+/i, '')
    .replace(/\bplus\b/gi, '+')
    .replace(/\bminus\b/gi, '-')
    .replace(/\b(times|multiplied by|x)\b/gi, '*')
    .replace(/\b(divided by|over)\b/gi, '/')
    .replace(/\?+$/, '')
    .trim();

  if (!/^[\d\s+\-*/().]+$/.test(expr) || !/[+\-*/]/.test(expr)) {
    return null;
  }

  const result = safeEvaluateMath(expr);
  if (result !== null) {
    const clean = Number.isInteger(result) ? result : Number(result.toFixed(4));
    return `The answer is ${clean}.`;
  }
  return null;
}

/**
 * Single-call fast Gemini 3.5 Flash Lite audio understanding:
 * Transcribes AND generates a natural spoken reply in ONE round-trip (~2x-3x faster!).
 * Returns { transcript, aiReply } or null.
 */
export async function transcribeAndReplyWithGemini(audioBase64, mimeType = 'audio/webm') {
  const apiKey = process.env.GEMINI_API_KEY || getSetting('gemini_api_key', '');
  if (!apiKey) return null;

  const agents = getAgents();
  const projects = getProjects();
  const directives = buildAiDirectives();
  const prompt = `You are a highly empathetic, precision speech-to-text & intelligent AI assistant. Listen very carefully and patiently to the user's audio — the speaker may have a soft, hoarse, uneven, accented (English or Filipino/Taglish), or slightly unclear voice. Use full sentence context to infer and reconstruct the EXACT intended natural English words cleanly!
Return ONLY valid JSON with two keys:
{"transcript":"clean, accurate, context-corrected English transcription of what the speaker intended — fix slurred or phonetic mishearings using context (e.g. 'people', 'email', 'office', 'meeting', 'summary', 'calendar', 'Facebook', 'Messenger', 'TikTok', 'Discord', 'GTA 6', 'Aprosopo', and format spoken email addresses like 'name@gmail.com' with no spaces; return empty string ONLY if completely silent)","reply":"concise natural reply in 1-2 short sentences, no markdown"}
Context: You are Main Brain, a loyal, sharp, respectful AI assistant. ${directives} You manage 10 agents (${agents.map((a) => a.short_name).join(', ')}) and ${projects.length} projects. Answer directly, naturally, and concisely.`;

  const models = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite-preview', 'gemini-3-flash-preview'];
  for (const model of models) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(10000),
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  { text: prompt },
                  { inline_data: { mime_type: mimeType, data: audioBase64 } }
                ]
              }
            ],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 240,
              responseMimeType: 'application/json'
            }
          })
        }
      );
      if (!res.ok) continue;
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      return {
        transcript: String(parsed.transcript || '').trim(),
        aiReply: String(parsed.reply || '').replace(/[*#_`]/g, '').trim()
      };
    } catch {
      continue;
    }
  }
  return null;
}

export async function transcribeAudioWithGemini(audioBase64, mimeType = 'audio/webm') {
  const res = await transcribeAndReplyWithGemini(audioBase64, mimeType);
  return res ? res.transcript : null;
}

/**
 * Calls Gemini 3.5 Flash Lite if GEMINI_API_KEY is configured in env or SQLite settings.
 */
async function askGemini(userQuestion) {
  const apiKey = process.env.GEMINI_API_KEY || getSetting('gemini_api_key', '');
  if (!apiKey) return null;

  const agents = getAgents();
  const projects = getProjects();
  const directives = buildAiDirectives();
  const systemContext = `You are Main Brain, a loyal, sharp, respectful movie-style AI assistant (like JARVIS). ${directives} Keep answers clear, direct, and conversational (1 to 3 short sentences, no markdown formatting). You manage 10 AI agents (${agents.map((a) => a.name).join(', ')}) and ${projects.length} projects.`;

  const models = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite-preview', 'gemini-3-flash-preview'];
  for (const model of models) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(10000),
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemContext }] },
            contents: [{ role: 'user', parts: [{ text: userQuestion }] }],
            generationConfig: { temperature: 0.7, maxOutputTokens: 220 }
          })
        }
      );
      if (!res.ok) continue;
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (text) return text.replace(/[*#_`]/g, '');
    } catch {
      continue;
    }
  }
  return null;
}

/**
 * Free real-world knowledge fallback using Wikipedia REST Summary + DuckDuckGo Instant Answer
 * so factual questions are answered accurately even before an API key is added.
 */
async function askLiveKnowledge(question) {
  const topic = question
    .replace(/^(who is|who was|what is|what are|what was|where is|tell me about|explain|define|can you explain|do you know)\s+(a|an|the)?\s*/i, '')
    .replace(/[?!.]+$/, '')
    .trim();

  if (!topic || topic.length < 2) return null;

  // 1. Try Wikipedia REST summary
  try {
    const wikiRes = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topic.replace(/\s+/g, '_'))}`,
      { headers: { 'User-Agent': 'MainBrain/2.0 (localhost)' }, signal: AbortSignal.timeout(3500) }
    );
    if (wikiRes.ok) {
      const data = await wikiRes.json();
      if (data.extract && data.type !== 'disambiguation') {
        const sentences = data.extract.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ');
        if (sentences.length > 20) return sentences;
      }
    }
  } catch {
    // Continue to DuckDuckGo fallback
  }

  // 2. Try DuckDuckGo Instant Answer API
  try {
    const ddgRes = await fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(topic)}&format=json&no_html=1&skip_disambig=1`,
      { signal: AbortSignal.timeout(3500) }
    );
    if (ddgRes.ok) {
      const data = await ddgRes.json();
      const text = data.AbstractText || data.Answer || data.Definition;
      if (text) {
        return text.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ');
      }
    }
  } catch {
    // Ignore
  }

  return null;
}

function builtInConversationalAnswer(lower, original) {
  const title = getUserTitle();
  if (/(what time|current time|time is it)/i.test(lower)) {
    const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return `It is ${t} right now, ${title}.`;
  }
  if (/(what day|today'?s date|what is the date)/i.test(lower)) {
    const d = new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    return `Today is ${d}, ${title}.`;
  }
  if (/(thank you|thanks|appreciate)/i.test(lower)) {
    return `My pleasure, ${title}. How else can I assist you?`;
  }
  if (/(who are you|what are you|your name)/i.test(lower)) {
    return `I am Main Brain, your personal AI assistant, ${title}. I command your 10 agents, manage your office, and answer any question you have.`;
  }
  if (/(what can you do|help me|how do you work)/i.test(lower)) {
    return `At your service, ${title}. You can ask me any question, check your Gmail, Google Calendar, or Messenger, run your video creation and posting pipeline, or promote your IT portfolio.`;
  }
  if (/(idea|script|hook|viral|content)/i.test(lower)) {
    return `Certainly, ${title}. Start with a 2-second visual hook, state the problem clearly, and end with a strong call to action. Shall I dispatch your 2D Animation or Affiliate Promo creator?`;
  }
  if (/(client|freelance|portfolio|hire|website)/i.test(lower)) {
    return `Right away, ${title}. To attract more IT and web clients fast, showcase a before-and-after result with your email. Say "promote my IT portfolio" and I will dispatch your promoter.`;
  }
  return `I heard "${original}", ${title}. How can I help you with that?`;
}

export async function processCommand(rawText, precomputedAiReply = null) {
  const title = getUserTitle();
  const original = String(rawText || '').trim();
  if (!original) {
    return { reply: `How can I help you, ${title}?`, triggeredAgents: [], action: 'noop' };
  }

  const cleaned = original
    .replace(/^(hi|hey|hello|yo|ok|okay|please)?\s*(main\s*brain|brain|jarvis|computer|system)[,:\s]*/i, '')
    .trim();

  const lower = (cleaned || original).toLowerCase().replace(/[.!?]+$/, '').trim();
  addLog('You', original, 'user');

  // 1. Pure wake / greeting ("Hi MainBrain", "Hey Brain", "How are you")
  if (!cleaned || /^(hi|hey|hello|yo|good morning|good afternoon|good evening|are you there|you up|wake up|how are you|what'?s up)$/i.test(lower)) {
    const reply = `${getGreetingByHour()}, ${title}. How can I help you today?`;
    addLog('Main Brain', reply, 'brain');
    return { reply, triggeredAgents: [], action: 'wake' };
  }

  // 2. Full Video Pipeline (Creators FIRST -> then Posters!)
  if (/(video pipeline|full pipeline|create and post|make videos and post|run creators)/i.test(lower)) {
    const creators = ['anim2d', 'affil', 'gta6'];
    const posters = ['tiktok', 'fbreels', 'discord'];
    const ranCreators = [];
    const ranPosters = [];

    for (const id of creators) {
      const a = getAgent(id);
      if (a && a.is_enabled) {
        recordAgentRun(id);
        ranCreators.push(id);
        addLog(a.name, a.sample_result, 'agent');
      }
    }
    for (const id of posters) {
      const a = getAgent(id);
      if (a && a.is_enabled && checkAgentDependencies(id).ok) {
        recordAgentRun(id);
        ranPosters.push(id);
        addLog(a.name, a.sample_result, 'agent');
      }
    }

    const reply = `Right away, ${title}. Video pipeline complete: your ${ranCreators.length} creators finished the 2D animation, affiliate promo, and GTA 6 clips, and your ${ranPosters.length} posters published to TikTok, Facebook Reels, and Discord.`;
    addLog('Main Brain', reply, 'brain');
    return { reply, triggeredAgents: [...ranCreators, ...ranPosters], action: 'pipeline' };
  }

  // 2.4. Call a 30-second team meeting in the Office
  if (/\b(set a meeting|call a meeting|team meeting|meet the agents|gather the agents|meeting with (?:the )?agents|huddle)\b/i.test(lower)) {
    const activeIds = getAgents().filter((a) => a.is_enabled).map((a) => a.id);
    const reply = `Right away, ${title}. Gathering all ${activeIds.length} agents in the Meeting Room for a 30-second briefing before they head back to their workstations.`;
    addLog('Main Brain', reply, 'brain');
    return { reply, triggeredAgents: activeIds, action: 'meeting', meetingSeconds: 30 };
  }

  // 2.5. Direct email send intent with an email address (works from Home voice/text too!)
  if (
    /\b(email|gmail|send|message|mail)\b/i.test(lower) &&
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(original)
  ) {
    const draft = await prepareEmailDraft(original);
    if (draft) {
      recordAgentRun('email');
      const reply = `Right away, ${title}. I prepared your email to ${draft.to} with subject "${draft.subject}". Say "Approve" or click Approve & Send to deliver it.`;
      addLog('Priority Email Manager', `Drafted real Gmail to ${draft.to} ("${draft.subject}") — awaiting ${title}'s approval.`, 'agent');
      return { reply, triggeredAgents: ['email'], pendingAction: draft, action: 'draft_email' };
    }
  }

  // 2.6. Facebook Page / Messenger reply intent — drafts & wires real Zapier Messenger sending!
  if (
    /\b(reply|send\s+(?:a\s+)?message|message|chat|dm)\b/i.test(lower) &&
    /\b(fb|facebook|messenger|page\s+message|fb\s+page)\b/i.test(lower)
  ) {
    const contact = findMessengerContactByName(original);
    const recipientName = contact?.name || 'your Facebook Page follower';
    const recipientId = contact?.psid || '';
    const apiKey = process.env.GEMINI_API_KEY || getSetting('gemini_api_key', '');
    let draftText = '';
    if (apiKey) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(10000),
            body: JSON.stringify({
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: `Write a short, warm Facebook Page Messenger reply from the Aprosopo Page to "${recipientName}" based on this instruction: "${original}".
Rules:
- Address ${recipientName} directly (NEVER use "Master", "Boss", or the page owner's nickname).
- Keep it natural, polite, and 1–2 sentences.
- Output ONLY the message text with no quotes or preamble.`
                    }
                  ]
                }
              ],
              generationConfig: { temperature: 0.35, maxOutputTokens: 140 }
            })
          }
        );
        if (res.ok) {
          const data = await res.json();
          draftText = (data?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim().replace(/^["']|["']$/g, '');
        }
      } catch {
        // Fallback below
      }
    }
    if (!draftText) {
      draftText = `Hi ${recipientName}! Thank you so much for supporting our Aprosopo page! (This is an AI-automated reply from Main Brain.)`;
    }

    recordAgentRun('messenger');
    if (recipientId) {
      const pendingAction = {
        type: 'send_messenger',
        recipient_id: recipientId,
        recipient_name: recipientName,
        text: draftText
      };
      const reply = `Right away, ${title}. I prepared your Facebook Page Messenger reply to ${recipientName}. Say "Approve" or click Approve & Send to deliver it now.`;
      addLog('Facebook Messenger', `Drafted real FB Page reply to ${recipientName} — awaiting ${title}'s approval.`, 'agent');
      return { reply, triggeredAgents: ['messenger'], pendingAction, action: 'draft_messenger' };
    }
    const reply = `${title}, I drafted your Messenger reply: "${draftText}". Once a follower messages your Aprosopo page, their contact is automatically saved so Main Brain can send replies directly.`;
    addLog('Facebook Messenger', `Drafted FB Page reply: "${draftText}"`, 'agent');
    return { reply, triggeredAgents: ['messenger'], action: 'draft_messenger' };
  }

  // 3. Project progress query
  if (/(my progress|project progress|my projects|how are my projects|update me)/i.test(lower)) {
    const projects = getProjects();
    const active = projects.filter((p) => p.stage !== 'completed');
    if (!active.length) {
      const reply = 'All your projects are 100 percent complete.';
      addLog('Main Brain', reply, 'brain');
      return { reply, triggeredAgents: [], action: 'progress' };
    }
    const top = active[0];
    const reply = `You have ${active.length} active project${active.length === 1 ? '' : 's'}. "${top.title}" is at ${top.progress} percent. ${top.current_update}`;
    addLog('Main Brain', reply, 'brain');
    return { reply, triggeredAgents: top.assigned_agents, action: 'progress' };
  }

  // 4. Create new project
  const projMatch = (cleaned || original).match(/^(?:start|create|add|new|launch|build|request)\s+(?:a\s+)?(?:new\s+)?(?:project|task|mission|campaign)\s*(?:called|named|for|about|:)?\s*(.+)/i);
  if (projMatch && projMatch[1]) {
    const title = projMatch[1].trim();
    const assigned = pickAgentsForRequest(title);
    const names = assigned.map((id) => getAgent(id)?.short_name || id);
    const project = createProject({
      title,
      assigned_agents: assigned,
      stage: 'in_progress',
      progress: 20,
      current_update: `${names.join(', ')} assigned to "${title}".`
    });
    const reply = `Created project "${title}" and assigned it to ${names.join(' and ')}.`;
    addLog('Main Brain', reply, 'brain');
    return { reply, triggeredAgents: assigned, projectId: project.id, action: 'create_project' };
  }

  // 5. Morning brief (Email + Google Calendar + Messenger)
  if (/\b(morning brief|morning briefing|brief me|inbox summary)\b/.test(lower)) {
    const targets = ['email', 'gcal', 'messenger'];
    const executed = [];
    const summaries = [];
    for (const id of targets) {
      const a = getAgent(id);
      if (a && a.is_enabled) {
        recordAgentRun(id);
        executed.push(id);
        addLog(a.name, a.sample_result, 'agent');
        summaries.push(`${a.short_name}: ${a.sample_result}`);
      }
    }
    const reply = executed.length ? `Here is your morning briefing, ${title}. ${summaries.join(' ')}` : `${title}, your inbox, calendar, and Messenger agents are currently turned off.`;
    addLog('Main Brain', `Dispatched briefing to ${executed.length} agents.`, 'brain');
    return { reply, triggeredAgents: executed, action: 'brief' };
  }

  // 6. Toggle agents on/off
  if (/\b(turn|switch|power|enable|disable)\b/.test(lower) && /\b(on|off|enable|disable)\b/.test(lower)) {
    const turningOff = /\b(off|disable)\b/.test(lower);
    if (/\b(all|everyone|everything)\b/.test(lower)) {
      const agents = getAgents();
      agents.forEach((a) => toggleAgent(a.id, !turningOff));
      const reply = turningOff ? 'Turned all 10 agents off.' : 'Turned all 10 agents on.';
      addLog('Main Brain', reply, 'brain');
      return { reply, triggeredAgents: turningOff ? [] : agents.map((a) => a.id), action: 'toggle_all' };
    }
    const mentioned = findMentionedAgents(lower);
    if (mentioned.length) {
      const names = mentioned.map((id) => toggleAgent(id, !turningOff)?.name).filter(Boolean);
      const reply = `${names.join(' and ')} ${turningOff ? 'turned off' : 'turned on'}.`;
      addLog('Main Brain', reply, 'brain');
      return { reply, triggeredAgents: turningOff ? [] : mentioned, action: 'toggle' };
    }
  }

  // 7. Approve / Post queue
  if (/\b(approve all|approve drafts)\b/.test(lower)) {
    const drafts = getQueue().filter((q) => q.status === 'draft');
    drafts.forEach((item) => updateQueueItem(item.id, { status: 'ready' }));
    const reply = drafts.length ? `Approved ${drafts.length} draft${drafts.length === 1 ? '' : 's'}.` : 'No pending drafts to approve.';
    addLog('Main Brain', reply, 'brain');
    return { reply, triggeredAgents: [], action: 'approve' };
  }

  if (/\b(post approved|publish approved|post all approved)\b/.test(lower)) {
    const ready = getQueue().filter((q) => q.status === 'ready' && q.platforms.length > 0);
    ready.forEach((item) => updateQueueItem(item.id, { status: 'posted' }));
    incrementTotalRuns(ready.length);
    const reply = ready.length ? `Published ${ready.length} approved item${ready.length === 1 ? '' : 's'}.` : 'Nothing is approved yet.';
    addLog('Main Brain', reply, 'brain');
    return { reply, triggeredAgents: ['tiktok', 'fbreels', 'discord'], action: 'post' };
  }

  // 8. Action verb + mentioned agent (only trigger agent when user is asking to run/check/create/post, not asking general trivia)
  const isActionIntent = /\b(run|check|summarize|create|make|cut|post|publish|promote|open|start|send|manage|reply|handle|do)\b/i.test(lower);
  const mentioned = findMentionedAgents(lower);
  if (mentioned.length && (isActionIntent || lower.split(/\s+/).length <= 4)) {
    const sorted = [...mentioned].sort((a, b) => (getAgent(a)?.depends_on?.length || 0) - (getAgent(b)?.depends_on?.length || 0));
    const executed = [];
    const blocked = [];
    const disabled = [];
    const results = [];

    for (const id of sorted) {
      const a = getAgent(id);
      if (!a) continue;
      if (!a.is_enabled) {
        disabled.push(a.name);
        continue;
      }
      const depCheck = checkAgentDependencies(id);
      if (!depCheck.ok) {
        blocked.push(depCheck.error);
        addLog('Main Brain', depCheck.error, 'warn');
        continue;
      }
      recordAgentRun(id);
      executed.push(id);
      addLog(a.name, a.sample_result, 'agent');
      results.push(`${a.name}: ${a.sample_result}`);
    }

    const parts = [];
    if (results.length) parts.push(results.join(' '));
    if (blocked.length) parts.push(blocked.join(' '));
    if (disabled.length) parts.push(`${disabled.join(' and ')} turned off.`);
    const reply = parts.join(' ');
    return { reply, triggeredAgents: executed, action: blocked.length && !executed.length ? 'blocked' : 'run' };
  }

  // 9. Math solver
  const mathAns = trySolveMath(cleaned || original);
  if (mathAns) {
    addLog('Main Brain', mathAns, 'brain');
    return { reply: mathAns, triggeredAgents: [], action: 'answer' };
  }

  // 10. Full AI Answer via Gemini API (reuse precomputed single-call reply if already generated!)
  const geminiAns = precomputedAiReply || (await askGemini(cleaned || original));
  if (geminiAns) {
    addLog('Main Brain', geminiAns, 'brain');
    return { reply: geminiAns, triggeredAgents: [], action: 'ai_answer' };
  }

  // 11. Free Live Knowledge Lookup (Wikipedia / DuckDuckGo) for factual questions
  const wikiAns = await askLiveKnowledge(cleaned || original);
  if (wikiAns) {
    addLog('Main Brain', wikiAns, 'brain');
    return { reply: wikiAns, triggeredAgents: [], action: 'knowledge_answer' };
  }

  // 12. Built-in conversational advisor
  const fallback = builtInConversationalAnswer(lower, original);
  addLog('Main Brain', fallback, 'brain');
  return { reply: fallback, triggeredAgents: [], action: 'chat' };
}

function ensureUserSignature(body) {
  const fullName = getUserFullName();
  const cleaned = String(body || '')
    .replace(/\n*\s*(?:best regards|kind regards|regards|sincerely|cheers),?\s*(?:\n.*)?$/i, '')
    .trim();
  return `${cleaned}\n\nBest regards,\n${fullName}`;
}

/**
 * Parses a natural-language email instruction into { to, subject, body } for real Gmail sending.
 */
export async function prepareEmailDraft(task) {
  const cleanTask = String(task || '').trim();
  const emailMatch = cleanTask.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (!emailMatch) return null;
  const fallbackTo = emailMatch[0];
  const fullName = getUserFullName();

  const apiKey = process.env.GEMINI_API_KEY || getSetting('gemini_api_key', '');
  if (apiKey) {
    for (const model of ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite']) {
      try {
        const prompt = `Extract a ready-to-send email from ${fullName}'s request: "${cleanTask}".
Always end the email body with:
Best regards,
${fullName}
Return ONLY valid JSON: {"to":"email@example.com","subject":"short clear subject","body":"polite concise email body ending with Best regards,\\n${fullName}"}`;
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(10000),
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.3, maxOutputTokens: 250, responseMimeType: 'application/json' }
            })
          }
        );
        if (res.ok) {
          const data = await res.json();
          const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed.to && parsed.subject && parsed.body) {
              return {
                type: 'send_email',
                to: String(parsed.to).trim(),
                subject: String(parsed.subject).trim(),
                body: ensureUserSignature(parsed.body)
              };
            }
          }
        }
      } catch {
        continue;
      }
    }
  }

  return {
    type: 'send_email',
    to: fallbackTo,
    subject: `Message from ${fullName}`,
    body: ensureUserSignature(
      cleanTask.replace(fallbackTo, '').replace(/^(send\s+(an?\s+)?(email|message)\s+to\s*)/i, '').trim() ||
        'Hello, reaching out to connect with you.'
    )
  };
}

/**
 * Generates a tailored execution plan/draft when Master assigns a custom task to a specific agent.
 */
export async function executeAgentTask(agent, task) {
  const title = getUserTitle();
  const cleanTask = String(task || '').trim();
  if (!cleanTask) return { reply: agent.sample_result, pendingAction: null };

  // If this is an email-sending task with a recipient address, prepare a real Gmail send draft!
  if (agent.id === 'email' && /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(cleanTask)) {
    const draft = await prepareEmailDraft(cleanTask);
    if (draft) {
      return {
        reply: `Right away, ${title}. I drafted your real Gmail to ${draft.to} with subject "${draft.subject}". Review it below and click Confirm & Send Email.`,
        pendingAction: draft
      };
    }
  }

  const prompt = `You are "${agent.name}" (${agent.job}), one of ${title}'s AI office specialists. ${title} just assigned you this specific task: "${cleanTask}". Reply directly to ${title} in 1 to 3 concise sentences confirming what you prepared or drafted. No markdown symbols.`;
  const aiOut = await askGemini(prompt);
  return {
    reply: aiOut || `${title}, ${agent.name} has prepared your task: "${cleanTask}" and queued it for your review.`,
    pendingAction: null
  };
}
