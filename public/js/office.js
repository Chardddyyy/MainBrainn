/**
 * Full AI Visual Office (Team Page)
 * Renders a complete modern dark-glass office floor with amenities
 * (Executive Core, Espresso/Coffee Bar, Server Rack, Whiteboard, Water Cooler, Plants, Lamps)
 * and all 10 animated AI employee bots working at their desks with live speech bubbles.
 */
const DESK_XS = [225, 322, 419, 535, 632, 729, 826, 944, 1041, 1138];

function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function wrapLines(text, maxChars = 17) {
  const words = String(text || '').split(/\s+/);
  const lines = [''];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if ((cur + ' ' + w).trim().length > maxChars && cur) lines.push(w);
    else lines[lines.length - 1] = (cur + ' ' + w).trim();
  }
  if (lines.length > 2) {
    lines.length = 2;
    lines[1] = lines[1].slice(0, maxChars - 1) + '…';
  }
  return lines;
}

export class VisualOffice {
  constructor(svgEl, { onSelectAgent }) {
    this.svg = svgEl;
    this.onSelectAgent = onSelectAgent;
    this.agents = [];
    this.runningIds = new Set();
    this.bubbles = new Map();
    this.bubbleTimers = new Map();
    this.bossBubble = 'All 10 bots ready.';
    this.initialized = false;

    if (!this.svg) return;

    this.svg.addEventListener('click', (e) => {
      const unit = e.target.closest('[data-office-run]');
      if (unit && this.onSelectAgent) {
        this.onSelectAgent(unit.dataset.officeRun);
      }
    });

    this.svg.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const unit = e.target.closest('[data-office-run]');
      if (unit && this.onSelectAgent) {
        e.preventDefault();
        this.onSelectAgent(unit.dataset.officeRun);
      }
    });
  }

  setBossBubble(text) {
    this.bossBubble = text;
    this.updateDynamicState();
  }

  setAgentBubble(agentId, text, durationMs = 6500) {
    this.bubbles.set(agentId, text);
    if (this.bubbleTimers.has(agentId)) clearTimeout(this.bubbleTimers.get(agentId));
    if (durationMs < 90000) {
      this.bubbleTimers.set(
        agentId,
        setTimeout(() => {
          this.bubbles.delete(agentId);
          this.updateDynamicState();
        }, durationMs)
      );
    }
    this.updateDynamicState();
  }

  render(agents, runningSet) {
    if (!this.svg) return;
    this.agents = agents || [];
    this.runningIds = new Set(runningSet);

    if (!this.initialized && this.agents.length) {
      this.buildScene();
      this.initialized = true;
    }
    this.updateDynamicState();
  }

  buildScene() {
    const rooms = [
      { x: 0, w: 170, title: 'MAIN BRAIN HQ', accent: '#ec4899' },
      { x: 170, w: 306, title: 'VIDEO & CONTENT STUDIO', accent: '#a78bfa' },
      { x: 476, w: 408, title: 'POSTING & GROWTH DESK', accent: '#34d399' },
      { x: 884, w: 356, title: 'INBOX, CALENDAR & COMMS', accent: '#38e8ff' }
    ];

    let s = `
      <defs>
        <linearGradient id="officeBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#0b0c18"/>
          <stop offset="100%" stop-color="#060710"/>
        </linearGradient>
        <linearGradient id="deskTop" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1e2238"/>
          <stop offset="100%" stop-color="#111324"/>
        </linearGradient>
        <linearGradient id="bossOrbGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#3b82f6"/>
          <stop offset="55%" stop-color="#8b5cf6"/>
          <stop offset="100%" stop-color="#ec4899"/>
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="1240" height="340" rx="14" fill="url(#officeBg)"/>
    `;

    // Glass-walled departments
    for (const r of rooms) {
      s += `
        <rect x="${r.x}" y="0" width="${r.w}" height="340" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1.2"/>
        <rect x="${r.x}" y="0" width="${r.w}" height="30" fill="rgba(255,255,255,0.03)"/>
        <line x1="${r.x}" y1="30" x2="${r.x + r.w}" y2="30" stroke="${r.accent}" stroke-opacity="0.45" stroke-width="1.5"/>
        <text x="${r.x + r.w / 2}" y="19" text-anchor="middle" font-size="10.5" font-weight="600" font-family="Space Grotesk, sans-serif" letter-spacing="0.8" fill="${r.accent}">${r.title}</text>
      `;
    }

    // Back-wall Office Amenities (Coffee Bar, Whiteboard, Server Rack, Water Cooler, Plants)
    s += this.buildAmenities();

    // Executive Main Brain Boss Station
    s += this.buildBossStation();

    // All 10 AI Employee Bots at Equipped Desks
    this.agents.forEach((agent, i) => {
      const x = DESK_XS[i] ?? 225 + i * 97;
      s += this.buildAgentStation(agent, i, x);
    });

    this.svg.innerHTML = s;
  }

  buildAmenities() {
    return `
      <!-- Amenity 1: Espresso & Coffee Bar (Studio back wall) -->
      <g transform="translate(192 42)" aria-label="Coffee bar">
        <rect x="0" y="22" width="72" height="28" rx="4" fill="#17192c" stroke="rgba(255,255,255,0.14)"/>
        <rect x="8" y="4" width="24" height="18" rx="3" fill="#252842" stroke="#a78bfa" stroke-opacity="0.5"/>
        <rect x="13" y="9" width="14" height="8" rx="1.5" fill="#090a14"/>
        <circle cx="20" cy="13" r="2" fill="#ec4899"/>
        <!-- Steam & Coffee Mugs -->
        <rect x="40" y="13" width="9" height="9" rx="2" fill="#f472b6"/>
        <rect x="54" y="13" width="9" height="9" rx="2" fill="#60a5fa"/>
        <path d="M44 10 q2 -4 0 -7 M58 10 q2 -4 0 -7" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="1.2" stroke-linecap="round"/>
        <text x="36" y="61" text-anchor="middle" font-size="8.5" fill="#7c7e96" font-family="Inter, sans-serif">Coffee Bar</text>
      </g>

      <!-- Amenity 2: Project Workflow Whiteboard (Studio/Growth wall) -->
      <g transform="translate(335 40)" aria-label="Workflow whiteboard">
        <rect x="0" y="0" width="118" height="50" rx="4" fill="#0e1020" stroke="rgba(167,139,250,0.45)" stroke-width="1.2"/>
        <text x="59" y="14" text-anchor="middle" font-size="8" font-weight="600" fill="#c4b5fd" font-family="Space Grotesk, sans-serif">WORKFLOW BOARD</text>
        <rect x="10" y="22" width="26" height="16" rx="3" fill="rgba(167,139,250,0.22)" stroke="#a78bfa"/>
        <rect x="46" y="22" width="26" height="16" rx="3" fill="rgba(52,211,153,0.22)" stroke="#34d399"/>
        <rect x="82" y="22" width="26" height="16" rx="3" fill="rgba(236,72,153,0.22)" stroke="#ec4899"/>
        <path d="M36 30 h10 M72 30 h10" stroke="rgba(255,255,255,0.45)" stroke-width="1.2"/>
        <text x="23" y="33" text-anchor="middle" font-size="6.5" fill="#fff">Create</text>
        <text x="59" y="33" text-anchor="middle" font-size="6.5" fill="#fff">Check</text>
        <text x="95" y="33" text-anchor="middle" font-size="6.5" fill="#fff">Post</text>
      </g>

      <!-- Amenity 3: Server Rack & AI Cloud Core (Posting desk back wall) -->
      <g transform="translate(504 38)" aria-label="Server rack">
        <rect x="0" y="0" width="44" height="54" rx="4" fill="#121426" stroke="rgba(56,232,255,0.35)"/>
        <rect x="6" y="7" width="32" height="9" rx="2" fill="#090a14"/>
        <rect x="6" y="21" width="32" height="9" rx="2" fill="#090a14"/>
        <rect x="6" y="35" width="32" height="9" rx="2" fill="#090a14"/>
        <circle class="office-led" cx="12" cy="11.5" r="2" fill="#34d399"/>
        <circle cx="19" cy="11.5" r="2" fill="#38e8ff"/>
        <circle class="office-led" cx="12" cy="25.5" r="2" fill="#ec4899"/>
        <circle cx="19" cy="25.5" r="2" fill="#a78bfa"/>
        <circle class="office-led" cx="12" cy="39.5" r="2" fill="#34d399"/>
        <text x="22" y="65" text-anchor="middle" font-size="8.5" fill="#7c7e96" font-family="Inter, sans-serif">GPU Rack</text>
      </g>

      <!-- Amenity 4: Lounge Sofa & Break Area (Center-right wall) -->
      <g transform="translate(650 48)" aria-label="Lounge area">
        <rect x="0" y="14" width="96" height="26" rx="7" fill="#1b1d34" stroke="rgba(236,72,153,0.35)"/>
        <rect x="6" y="6" width="84" height="14" rx="5" fill="#232645"/>
        <rect x="-4" y="18" width="10" height="22" rx="4" fill="#232645"/>
        <rect x="90" y="18" width="10" height="22" rx="4" fill="#232645"/>
        <text x="48" y="53" text-anchor="middle" font-size="8.5" fill="#7c7e96" font-family="Inter, sans-serif">Break Lounge</text>
      </g>

      <!-- Amenity 5: Water Cooler & Clock (Comms back wall) -->
      <g transform="translate(918 38)" aria-label="Water cooler">
        <rect x="6" y="20" width="22" height="32" rx="3" fill="#1b1e34" stroke="rgba(56,232,255,0.3)"/>
        <rect x="9" y="2" width="16" height="18" rx="6" fill="rgba(56,232,255,0.32)" stroke="#38e8ff" stroke-opacity="0.6"/>
        <circle cx="14" cy="31" r="1.8" fill="#38e8ff"/>
        <circle cx="20" cy="31" r="1.8" fill="#f472b6"/>
        <text x="17" y="64" text-anchor="middle" font-size="8.5" fill="#7c7e96" font-family="Inter, sans-serif">Water</text>
      </g>

      <!-- Amenity 6: Meeting Table & Monitor (Far right wall) -->
      <g transform="translate(1030 40)" aria-label="Analytics wall">
        <rect x="0" y="0" width="118" height="46" rx="5" fill="#0d0f1e" stroke="rgba(56,232,255,0.35)"/>
        <path d="M12 34 l18 -14 l18 6 l22 -16 l20 9 l16 -10" fill="none" stroke="#38e8ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="59" y="58" text-anchor="middle" font-size="8.5" fill="#7c7e96" font-family="Inter, sans-serif">Live Analytics</text>
      </g>

      <!-- Office Potted Plants -->
      ${this.plant(18, 308)}
      ${this.plant(152, 308)}
      ${this.plant(464, 92)}
      ${this.plant(872, 92)}
      ${this.plant(1220, 308)}
    `;
  }

  plant(x, y) {
    return `
      <g transform="translate(${x} ${y})">
        <path d="M-7 0 h14 l-2 14 h-10 z" fill="#4c3549" stroke="rgba(255,255,255,0.2)" stroke-width="1"/>
        <path d="M0 0 c-9 -7 -11 -15 -7 -21 c5 4 7 11 7 21 z M0 0 c9 -7 11 -15 7 -21 c-5 4 -7 11 -7 21 z" fill="#34d399" fill-opacity="0.85"/>
      </g>
    `;
  }

  buildBossStation() {
    return `
      <g id="officeBoss" transform="translate(85 126)">
        <g class="office-bot-float">
          <circle cx="0" cy="64" r="24" fill="url(#bossOrbGrad)" opacity="0.22"/>
          <circle cx="0" cy="64" r="16" fill="url(#bossOrbGrad)" stroke="#ffffff" stroke-width="1.4"/>
          <ellipse cx="0" cy="64" rx="26" ry="9" fill="none" stroke="#f472b6" stroke-width="1.2" transform="rotate(-24 0 64)"/>
          <ellipse cx="0" cy="64" rx="26" ry="9" fill="none" stroke="#60a5fa" stroke-width="1.2" transform="rotate(24 0 64)"/>
        </g>
        <!-- Executive Desk & Wide Monitor -->
        <rect x="-54" y="132" width="108" height="11" rx="4" fill="url(#deskTop)" stroke="rgba(236,72,153,0.5)" stroke-width="1.3"/>
        <rect x="-46" y="143" width="5" height="24" fill="#13162b"/>
        <rect x="41" y="143" width="5" height="24" fill="#13162b"/>
        <rect x="-32" y="100" width="64" height="30" rx="5" fill="#090a16" stroke="#ec4899" stroke-width="1.3"/>
        <rect x="-28" y="104" width="56" height="22" rx="3" fill="rgba(236,72,153,0.18)"/>
        <path d="M-22 115 h9 l4 -7 l6 12 l5 -9 h12" fill="none" stroke="#f472b6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="0" y="186" text-anchor="middle" font-size="10.5" font-weight="600" font-family="Space Grotesk, sans-serif" fill="#ffffff">Main Brain</text>
        <!-- Boss Speech Bubble -->
        <g>
          <rect x="-68" y="-2" width="136" height="30" rx="7" fill="rgba(10,12,24,0.95)" stroke="#ec4899" stroke-width="1.2"/>
          <path d="M-4 28 l4 6 l4 -6" fill="rgba(10,12,24,0.95)" stroke="#ec4899" stroke-width="1.2"/>
          <line x1="-3.5" y1="28" x2="3.5" y2="28" stroke="rgba(10,12,24,0.95)" stroke-width="2"/>
          <text id="bossT1" x="0" y="11" text-anchor="middle" font-size="8.5" font-family="Inter, sans-serif" fill="#ffffff"></text>
          <text id="bossT2" x="0" y="22" text-anchor="middle" font-size="8.5" font-family="Inter, sans-serif" fill="#f9a8d4"></text>
        </g>
      </g>
    `;
  }

  buildAgentStation(agent, i, x) {
    const c = esc(agent.color || '#a78bfa');
    return `
      <g class="office-unit" id="ou_${esc(agent.id)}" transform="translate(${x} 126)" tabindex="0" role="button" aria-label="${esc(agent.name)}: click to run" data-office-run="${esc(agent.id)}">
        <!-- Ergonomic Office Chair -->
        <rect x="-16" y="108" width="32" height="28" rx="6" fill="#141629" stroke="rgba(255,255,255,0.14)" stroke-width="1"/>
        <!-- AI Employee Bot -->
        <g class="office-bot">
          <line x1="0" y1="54" x2="0" y2="44" stroke="${c}" stroke-width="1.6"/>
          <circle class="office-beacon" id="ob_${esc(agent.id)}" cx="0" cy="40" r="3.8" fill="${c}"/>
          <!-- Body -->
          <rect x="-14" y="82" width="28" height="32" rx="8" fill="#181b33" stroke="${c}" stroke-width="1.5"/>
          <circle cx="0" cy="96" r="3.8" fill="${c}" fill-opacity="0.8"/>
          <!-- Head -->
          <rect x="-17" y="54" width="34" height="26" rx="9" fill="#202442" stroke="${c}" stroke-width="1.5"/>
          <rect x="-12" y="60" width="24" height="14" rx="5" fill="#070812"/>
          <g class="eye-open">
            <circle cx="-5.5" cy="67" r="2.7" fill="${c}"/>
            <circle cx="5.5" cy="67" r="2.7" fill="${c}"/>
          </g>
          <path class="eye-closed" d="M-9 67 h6 M3 67 h6" stroke="#64748b" stroke-width="1.8" stroke-linecap="round"/>
        </g>
        <!-- Animated Typing Arms -->
        <line class="office-arm arm-l" x1="-15" y1="94" x2="-12" y2="128" stroke="${c}" stroke-width="4.2" stroke-linecap="round"/>
        <line class="office-arm arm-r" x1="15" y1="94" x2="12" y2="128" stroke="${c}" stroke-width="4.2" stroke-linecap="round"/>
        <!-- Equipped Desk (Monitor + Desk Lamp + Coffee Mug) -->
        <rect class="office-desk" x="-40" y="132" width="80" height="10" rx="3" fill="url(#deskTop)" stroke="rgba(255,255,255,0.18)" stroke-width="1.2"/>
        <rect x="-35" y="142" width="4" height="24" fill="#121426"/>
        <rect x="31" y="142" width="4" height="24" fill="#121426"/>
        <!-- Desk Coffee Mug -->
        <rect x="27" y="124" width="7" height="8" rx="1.5" fill="#f472b6" fill-opacity="0.85"/>
        <!-- Desk Lamp -->
        <path d="M-33 132 v-14 l6 -4" fill="none" stroke="#94a3b8" stroke-width="1.5" stroke-linecap="round"/>
        <circle cx="-26" cy="114" r="2.5" fill="#fde68a"/>
        <!-- Monitor -->
        <rect x="-22" y="102" width="44" height="28" rx="4" fill="#080915" stroke="rgba(255,255,255,0.22)" stroke-width="1.3"/>
        <rect id="os_${esc(agent.id)}" x="-18" y="106" width="36" height="20" rx="2" fill="rgba(167,139,250,0.2)"/>
        <path d="M-14 112 h18 M-14 117 h24 M-14 122 h14" stroke="${c}" stroke-width="1.5" stroke-opacity="0.75" stroke-linecap="round"/>
        <!-- Employee Label -->
        <text x="0" y="186" text-anchor="middle" font-size="9.5" font-weight="600" font-family="Space Grotesk, sans-serif" fill="#e6e6f2">${i + 1}. ${esc(agent.short_name)}</text>
        <!-- Sleep Zzz -->
        <g class="office-zzz">
          <text x="15" y="48" font-size="10" font-weight="700" fill="#64748b">z</text>
          <text x="23" y="39" font-size="8.5" fill="#64748b">z</text>
        </g>
        <!-- Live Progress Speech Bubble -->
        <g class="office-bub" id="obb_${esc(agent.id)}">
          <rect x="-46" y="-2" width="92" height="30" rx="7" fill="rgba(10,12,24,0.96)" stroke="${c}" stroke-width="1.2"/>
          <path d="M-4 28 l4 6 l4 -6" fill="rgba(10,12,24,0.96)" stroke="${c}" stroke-width="1.2"/>
          <line x1="-3.5" y1="28" x2="3.5" y2="28" stroke="rgba(10,12,24,0.96)" stroke-width="2"/>
          <text id="ot1_${esc(agent.id)}" x="0" y="11" text-anchor="middle" font-size="8" font-family="Inter, sans-serif" fill="#ffffff"></text>
          <text id="ot2_${esc(agent.id)}" x="0" y="22" text-anchor="middle" font-size="8" font-family="Inter, sans-serif" fill="#c4b5fd"></text>
        </g>
      </g>
    `;
  }

  updateDynamicState() {
    if (!this.initialized) return;

    const bossLines = wrapLines(this.bossBubble, 21);
    const bt1 = this.svg.querySelector('#bossT1');
    const bt2 = this.svg.querySelector('#bossT2');
    if (bt1) bt1.textContent = bossLines[0] || '';
    if (bt2) bt2.textContent = bossLines[1] || '';

    for (const agent of this.agents) {
      const unit = this.svg.querySelector(`#ou_${agent.id}`);
      if (!unit) continue;
      const isOff = !agent.is_enabled;
      const isRun = this.runningIds.has(agent.id);
      unit.setAttribute('class', `office-unit${isOff ? ' off' : ''}${isRun ? ' work' : ''}`);

      const scr = this.svg.querySelector(`#os_${agent.id}`);
      const beacon = this.svg.querySelector(`#ob_${agent.id}`);
      if (scr) {
        scr.setAttribute('fill', isOff ? 'rgba(15,23,42,0.85)' : isRun ? 'rgba(251,191,36,0.35)' : 'rgba(167,139,250,0.2)');
      }
      if (beacon) {
        beacon.setAttribute('fill', isOff ? '#475569' : isRun ? '#fbbf24' : agent.color || '#a78bfa');
      }

      const bubEl = this.svg.querySelector(`#obb_${agent.id}`);
      const msg = isOff ? '' : this.bubbles.get(agent.id) || '';
      if (bubEl) {
        bubEl.style.display = msg ? 'block' : 'none';
        if (msg) {
          const ls = wrapLines(msg, 16);
          const t1 = this.svg.querySelector(`#ot1_${agent.id}`);
          const t2 = this.svg.querySelector(`#ot2_${agent.id}`);
          if (t1) t1.textContent = ls[0] || '';
          if (t2) t2.textContent = ls[1] || '';
        }
      }
    }
  }
}
