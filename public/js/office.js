/**
 * Top-Down Architectural RPG AI Office (Team Page)
 * Inspired by dark tactical floor-plan command headquarters:
 * - Briefing Room, Meeting Room, Main Brain Executive Office, Workstation Bay,
 *   Command Center (with glowing World Map & multi-monitor consoles), Lounge, Pantry, and Server Room
 * - Warm sconce lighting, mahogany desks, bookshelves, fridge, coffee bar, sofa, plants, blinking server racks
 * - All 10 chibi AI employees walk smoothly between rooms, sit at desks when working, and show live status pills
 */
const W = 1120;
const H = 680;

// Desk coordinates for all 10 AI employees
const AGENT_STATIONS = {
  // Video & Content Studio -> Workstation Bay (Mid-Left)
  anim2d:    { x: 185, y: 318, room: 'Workstation' },
  affil:     { x: 350, y: 318, room: 'Workstation' },
  gta6:      { x: 185, y: 398, room: 'Workstation' },
  // Posting & Growth -> Command Center + Workstation
  fbpage:    { x: 350, y: 398, room: 'Workstation' },
  tiktok:    { x: 665, y: 372, room: 'Command Center' },
  fbreels:   { x: 755, y: 372, room: 'Command Center' },
  discord:   { x: 845, y: 372, room: 'Command Center' },
  // Inbox, Calendar & Comms -> Command Center Lower Console + Server Room
  email:     { x: 690, y: 468, room: 'Command Center' },
  gcal:      { x: 810, y: 468, room: 'Command Center' },
  messenger: { x: 920, y: 615, room: 'Server Room' }
};

// Idle hangout spots around the office (Pantry, Lounge, Meeting Room, Briefing Room)
const HANGOUTS = [
  { x: 115, y: 580 }, // Lounge
  { x: 155, y: 545 }, // Lounge sofa
  { x: 345, y: 575 }, // Pantry table
  { x: 315, y: 525 }, // Pantry coffee
  { x: 420, y: 145 }, // Meeting room
  { x: 520, y: 145 }, // Meeting room
  { x: 120, y: 150 }, // Briefing room
  { x: 830, y: 135 }  // Boss office
];

// Distinct chibi character palettes for each of the 10 AI employees
const CHAR_STYLES = {
  anim2d:    { hair: '#f472b6', outfit: '#4c1d95', accent: '#a78bfa' },
  affil:     { hair: '#fbbf24', outfit: '#831843', accent: '#f472b6' },
  gta6:      { hair: '#fb923c', outfit: '#1e293b', accent: '#fb923c' },
  tiktok:    { hair: '#34d399', outfit: '#064e3b', accent: '#34d399' },
  fbreels:   { hair: '#38e8ff', outfit: '#164e63', accent: '#2dd4bf' },
  discord:   { hair: '#818cf8', outfit: '#312e81', accent: '#818cf8' },
  fbpage:    { hair: '#fde047', outfit: '#713f12', accent: '#fbbf24' },
  email:     { hair: '#e2e8f0', outfit: '#0f172a', accent: '#38e8ff' },
  gcal:      { hair: '#60a5fa', outfit: '#1e3a8a', accent: '#60a5fa' },
  messenger: { hair: '#c084fc', outfit: '#581c87', accent: '#c084fc' }
};

export class VisualOffice {
  constructor(canvas, { onSelectAgent }) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.onSelectAgent = onSelectAgent;

    this.agents = [];
    this.runningIds = new Set();
    this.bubbles = new Map();
    this.bubbleTimers = new Map();
    this.bossBubble = 'All 10 bots online';
    this.hoveredId = null;

    this.actors = new Map(); // agentId -> { x, y, tx, ty, nextWander, phase }
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (!this.canvas || !this.ctx) return;

    this.canvas.width = W * this.dpr;
    this.canvas.height = H * this.dpr;

    this.bindEvents();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  bindEvents() {
    const getPos = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * W,
        y: ((e.clientY - rect.top) / rect.height) * H
      };
    };

    this.canvas.addEventListener('mousemove', (e) => {
      const p = getPos(e);
      const hit = this.hitTest(p.x, p.y);
      this.hoveredId = hit;
      this.canvas.style.cursor = hit ? 'pointer' : 'default';
    });

    this.canvas.addEventListener('mouseleave', () => {
      this.hoveredId = null;
      this.canvas.style.cursor = 'default';
    });

    this.canvas.addEventListener('click', (e) => {
      const p = getPos(e);
      const hit = this.hitTest(p.x, p.y);
      if (hit && this.onSelectAgent) {
        this.onSelectAgent(hit);
      }
    });
  }

  hitTest(mx, my) {
    for (const a of this.agents) {
      const actor = this.actors.get(a.id);
      if (!actor) continue;
      const dx = mx - actor.x;
      const dy = my - (actor.y - 10);
      if (dx * dx + dy * dy <= 28 * 28) return a.id;
    }
    return null;
  }

  setBossBubble(text) {
    this.bossBubble = text;
  }

  setAgentBubble(agentId, text, durationMs = 6000) {
    this.bubbles.set(agentId, text);
    if (this.bubbleTimers.has(agentId)) clearTimeout(this.bubbleTimers.get(agentId));
    if (durationMs < 90000) {
      this.bubbleTimers.set(
        agentId,
        setTimeout(() => this.bubbles.delete(agentId), durationMs)
      );
    }
  }

  render(agents, runningSet) {
    this.agents = agents || [];
    this.runningIds = new Set(runningSet);

    const now = performance.now();
    this.agents.forEach((a, i) => {
      const desk = AGENT_STATIONS[a.id] || { x: 200 + i * 70, y: 340 };
      if (!this.actors.has(a.id)) {
        this.actors.set(a.id, {
          x: desk.x,
          y: desk.y,
          tx: desk.x,
          ty: desk.y,
          nextWander: now + 3000 + Math.random() * 6000,
          phase: i * 0.8
        });
      }
      // If working, immediately send character to their desk!
      if (this.runningIds.has(a.id)) {
        const actor = this.actors.get(a.id);
        actor.tx = desk.x;
        actor.ty = desk.y;
      }
    });
  }

  // --- Architectural Floor Plan Drawing ---
  drawFloorPlan(ctx, t) {
    // Dark tactical building base
    ctx.fillStyle = '#14161c';
    ctx.fillRect(0, 0, W, H);

    // Subtle floor tile grid across corridors
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 28) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += 28) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // Room shells (matching uploaded blueprint!)
    this.drawRoom(ctx, 18, 18, 224, 206, 'BRIEFING ROOM', '#22252e');
    this.drawRoom(ctx, 294, 18, 356, 206, 'MEETING ROOM', '#242731');
    this.drawRoom(ctx, 732, 18, 232, 206, 'MAIN BRAIN OFFICE', '#232630');
    this.drawRoom(ctx, 70, 254, 412, 208, 'WORKSTATION BAY', '#21242d', '#60a5fa');
    this.drawRoom(ctx, 566, 244, 520, 326, 'COMMAND CENTER', '#1b1f29', '#38e8ff');
    this.drawRoom(ctx, 18, 480, 212, 182, 'LOUNGE', '#232530');
    this.drawRoom(ctx, 246, 480, 236, 182, 'PANTRY', '#242732');
    this.drawRoom(ctx, 846, 578, 240, 84, 'SERVER ROOM', '#191c25', '#a78bfa');

    // --- 1. BRIEFING ROOM (Top-Left) ---
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(72, 42, 116, 42);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3;
    ctx.strokeRect(72, 42, 116, 42);
    // Projector
    ctx.fillStyle = '#334155';
    ctx.fillRect(122, 56, 16, 18);
    // Seating rows
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 4; col++) {
        this.drawChair(ctx, 64 + col * 42, 118 + row * 40);
      }
    }

    // --- 2. MEETING ROOM (Top-Center) ---
    // Wall TV + Whiteboard + Side cabinet
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(436, 30, 84, 34);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(436, 30, 84, 34);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(540, 32, 56, 32);
    ctx.fillStyle = '#3b2416';
    ctx.fillRect(356, 32, 58, 30);
    // Long mahogany conference table
    this.drawWoodDesk(ctx, 368, 102, 210, 56);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(422, 122, 102, 16);
    ctx.fillStyle = '#38e8ff';
    ctx.fillRect(470, 126, 6, 8);
    // Chairs around table
    for (let i = 0; i < 5; i++) {
      this.drawChair(ctx, 392 + i * 38, 88);
      this.drawChair(ctx, 392 + i * 38, 172);
    }
    this.drawPlant(ctx, 316, 46);
    this.drawPlant(ctx, 628, 46);

    // --- 3. MAIN BRAIN EXECUTIVE OFFICE (Top-Right) ---
    // Carpet rug
    ctx.fillStyle = '#2d3142';
    ctx.fillRect(772, 84, 152, 102);
    // Executive mahogany desk
    this.drawWoodDesk(ctx, 788, 92, 120, 44);
    // Desk lamp glow
    this.drawWarmLight(ctx, 808, 106, 26);
    this.drawChair(ctx, 848, 76);
    this.drawChair(ctx, 822, 154);
    this.drawChair(ctx, 874, 154);
    this.drawPlant(ctx, 754, 46);
    this.drawPlant(ctx, 942, 46);
    // Main Brain mini-orb boss hovering behind executive desk!
    const bob = Math.sin(t * 2.4) * 2.5;
    const grad = ctx.createRadialGradient(848, 106 + bob, 2, 848, 106 + bob, 18);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.4, '#ec4899');
    grad.addColorStop(0.8, '#3b82f6');
    grad.addColorStop(1, 'rgba(59,130,246,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(848, 106 + bob, 18, 0, Math.PI * 2);
    ctx.fill();
    this.drawTag(ctx, 848, 60, this.bossBubble, '#ec4899');

    // --- 4. WORKSTATION BAY (Mid-Left) ---
    const wsCoords = [
      { x: 126, y: 278 },
      { x: 292, y: 278 },
      { x: 126, y: 358 },
      { x: 292, y: 358 }
    ];
    wsCoords.forEach((d, idx) => {
      this.drawWoodDesk(ctx, d.x, d.y, 124, 34);
      const isActive =
        (idx === 0 && this.runningIds.has('anim2d')) ||
        (idx === 1 && this.runningIds.has('affil')) ||
        (idx === 2 && this.runningIds.has('gta6')) ||
        (idx === 3 && this.runningIds.has('fbpage'));
      this.drawMonitor(ctx, d.x + 22, d.y + 4, 34, 16, isActive ? '#fbbf24' : '#38e8ff');
      this.drawMonitor(ctx, d.x + 68, d.y + 4, 34, 16, isActive ? '#fbbf24' : '#a78bfa');
      this.drawChair(ctx, d.x + 62, d.y + 44);
    });
    // Bookshelf along bottom of Workstation Bay
    ctx.fillStyle = '#4a2e1b';
    ctx.fillRect(88, 434, 160, 20);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(268, 434, 180, 20);

    // --- 5. COMMAND CENTER (Mid-Right — Giant World Map + Tactical Consoles!) ---
    // Giant glowing blue World Map & Analytics Wall Screen
    ctx.fillStyle = '#071326';
    ctx.fillRect(646, 260, 342, 74);
    ctx.strokeStyle = '#38e8ff';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(646, 260, 342, 74);
    // Left chart panel (pie + bars)
    ctx.fillStyle = '#fb923c';
    ctx.beginPath(); ctx.moveTo(714, 286); ctx.arc(714, 286, 12, 0, Math.PI * 1.3); ctx.fill();
    ctx.fillStyle = '#38e8ff';
    ctx.beginPath(); ctx.moveTo(714, 286); ctx.arc(714, 286, 12, Math.PI * 1.3, Math.PI * 2); ctx.fill();
    for (let b = 0; b < 5; b++) {
      ctx.fillStyle = b % 2 ? '#38e8ff' : '#a78bfa';
      ctx.fillRect(660 + b * 8, 322 - (10 + ((b * 7 + Math.floor(t * 2)) % 18)), 5, 10 + ((b * 7 + Math.floor(t * 2)) % 18));
    }
    // Center World Map silhouette
    ctx.fillStyle = 'rgba(56, 232, 255, 0.32)';
    ctx.beginPath();
    ctx.ellipse(786, 290, 26, 14, -0.2, 0, Math.PI * 2); // Americas
    ctx.ellipse(846, 288, 22, 16, 0.1, 0, Math.PI * 2);  // Europe/Africa
    ctx.ellipse(898, 292, 28, 15, 0, 0, Math.PI * 2);    // Asia/Pacific
    ctx.fill();
    // Pulsing map ping dots
    const ping = 2 + Math.sin(t * 5) * 1.2;
    ctx.fillStyle = '#f472b6';
    ctx.beginPath(); ctx.arc(895, 296, ping, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#34d399';
    ctx.beginPath(); ctx.arc(784, 288, ping, 0, Math.PI * 2); ctx.fill();

    // Two long dark multi-monitor tactical consoles
    const drawConsoleRow = (cy, activeCheck) => {
      ctx.fillStyle = '#2b303d';
      ctx.fillRect(646, cy, 296, 36);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(646, cy, 296, 36);
      for (let m = 0; m < 6; m++) {
        this.drawMonitor(ctx, 656 + m * 46, cy + 6, 38, 16, activeCheck ? '#fbbf24' : '#38bdf8');
      }
    };
    const anyPostRun = this.runningIds.has('tiktok') || this.runningIds.has('fbreels') || this.runningIds.has('discord');
    const anyCommRun = this.runningIds.has('email') || this.runningIds.has('gcal');
    drawConsoleRow(356, anyPostRun);
    drawConsoleRow(452, anyCommRun);

    // Server racks inside Command Center
    this.drawServerRack(ctx, 586, 282, t);
    this.drawServerRack(ctx, 1004, 464, t + 1.2);
    this.drawPlant(ctx, 586, 488);
    this.drawPlant(ctx, 586, 536);

    // --- 6. LOUNGE (Bottom-Left) ---
    ctx.fillStyle = '#322b38';
    ctx.fillRect(58, 558, 126, 80); // Rug
    // Leather sofa
    ctx.fillStyle = '#2c2f3b';
    ctx.fillRect(64, 504, 112, 34);
    ctx.strokeStyle = '#475569';
    ctx.strokeRect(64, 504, 112, 34);
    // Wooden coffee table
    this.drawWoodDesk(ctx, 84, 574, 72, 36);
    this.drawWarmLight(ctx, 198, 548, 28);
    this.drawPlant(ctx, 206, 512);

    // --- 7. PANTRY (Bottom-Center-Left) ---
    // Stainless fridge with sticky notes
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(264, 500, 36, 52);
    ctx.fillStyle = '#fde047'; ctx.fillRect(272, 514, 7, 7);
    ctx.fillStyle = '#f472b6'; ctx.fillRect(284, 520, 7, 7);
    // Counter + Coffee machine + Microwave + Sink
    ctx.fillStyle = '#333847';
    ctx.fillRect(308, 500, 152, 34);
    ctx.fillStyle = '#0f172a'; ctx.fillRect(316, 506, 22, 22); // Coffee maker
    ctx.fillStyle = '#1e293b'; ctx.fillRect(348, 506, 30, 20); // Microwave
    ctx.fillStyle = '#64748b'; ctx.fillRect(392, 508, 28, 18); // Sink
    // Dining table & stools
    this.drawWoodDesk(ctx, 302, 574, 102, 40);
    for (let s = 0; s < 3; s++) {
      ctx.fillStyle = '#78350f';
      ctx.beginPath(); ctx.arc(322 + s * 32, 628, 9, 0, Math.PI * 2); ctx.fill();
    }

    // --- 8. SERVER ROOM (Bottom-Right) ---
    this.drawServerRack(ctx, 756, 580, t + 0.5);
    this.drawServerRack(ctx, 1020, 580, t + 2.1);
    this.drawWoodDesk(ctx, 876, 608, 96, 34);
    this.drawMonitor(ctx, 892, 612, 28, 14, this.runningIds.has('messenger') ? '#fbbf24' : '#c084fc');
    this.drawMonitor(ctx, 928, 612, 28, 14, this.runningIds.has('messenger') ? '#fbbf24' : '#38e8ff');

    // Warm architectural wall sconce glows (matching reference mood!)
    this.drawWarmLight(ctx, 326, 28, 28);
    this.drawWarmLight(ctx, 766, 28, 28);
    this.drawWarmLight(ctx, 932, 28, 28);
    this.drawWarmLight(ctx, 566, 310, 26);
    this.drawWarmLight(ctx, 70, 310, 26);
    this.drawWarmLight(ctx, 740, 594, 28);
  }

  drawRoom(ctx, x, y, w, h, label, bg, accent = '#475569') {
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    // Room label badge on top-left border
    ctx.fillStyle = '#0b0d14';
    ctx.fillRect(x + 6, y - 8, label.length * 6.5 + 14, 16);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 9.5px "Space Grotesk", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 13, y);
  }

  drawWoodDesk(ctx, x, y, w, h) {
    ctx.fillStyle = '#5c3a21';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#3b2414';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(x + 2, y + 2, w - 4, 4);
  }

  drawMonitor(ctx, x, y, w, h, glowColor) {
    ctx.fillStyle = '#090d16';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = glowColor;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
  }

  drawChair(ctx, cx, cy) {
    ctx.fillStyle = '#11131a';
    ctx.beginPath();
    ctx.roundRect(cx - 10, cy - 8, 20, 16, 4);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  drawPlant(ctx, x, y) {
    ctx.fillStyle = '#78350f';
    ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath(); ctx.arc(x - 4, y - 3, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 4, y - 2, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#15803d';
    ctx.beginPath(); ctx.arc(x, y + 3, 5, 0, Math.PI * 2); ctx.fill();
  }

  drawServerRack(ctx, x, y, t) {
    ctx.fillStyle = '#0f131d';
    ctx.fillRect(x, y, 42, 68);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, 42, 68);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x + 5, y + 6 + i * 12, 32, 8);
      const blink = Math.sin(t * 4 + i * 1.4) > 0;
      ctx.fillStyle = blink ? '#38e8ff' : '#34d399';
      ctx.fillRect(x + 8, y + 8.5 + i * 12, 3, 3);
      ctx.fillStyle = i % 2 ? '#ec4899' : '#60a5fa';
      ctx.fillRect(x + 14, y + 8.5 + i * 12, 3, 3);
    }
  }

  drawWarmLight(ctx, x, y, r) {
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(253, 224, 71, 0.34)');
    g.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  drawTag(ctx, x, y, text, borderColor) {
    ctx.font = '600 9.5px "Inter", sans-serif';
    const tw = ctx.measureText(text).width + 14;
    ctx.fillStyle = 'rgba(10, 12, 22, 0.9)';
    ctx.beginPath();
    ctx.roundRect(x - tw / 2, y - 9, tw, 18, 9);
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  drawChibiCharacter(ctx, agent, actor, t) {
    const style = CHAR_STYLES[agent.id] || { hair: '#a78bfa', outfit: '#1e293b', accent: '#38e8ff' };
    const isOff = !agent.is_enabled;
    const isRun = this.runningIds.has(agent.id);
    const isHover = this.hoveredId === agent.id;
    const moving = Math.hypot(actor.tx - actor.x, actor.ty - actor.y) > 2;

    const bounce = isOff ? 0 : moving ? Math.abs(Math.sin(t * 11 + actor.phase)) * 3.5 : Math.sin(t * 3 + actor.phase) * 1.2;
    const x = actor.x;
    const y = actor.y - bounce;

    ctx.save();
    if (isOff) ctx.globalAlpha = 0.45;

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(actor.x, actor.y + 10, 11, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Hover selection ring
    if (isHover || isRun) {
      ctx.strokeStyle = isRun ? '#fbbf24' : '#ec4899';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(actor.x, actor.y + 10, 15, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Body / Outfit
    ctx.fillStyle = style.outfit;
    ctx.beginPath();
    ctx.roundRect(x - 8, y - 4, 16, 13, 4);
    ctx.fill();
    // Accent tie/badge
    ctx.fillStyle = style.accent;
    ctx.fillRect(x - 2, y - 2, 4, 7);

    // Chibi Head
    ctx.fillStyle = '#fde2c8';
    ctx.beginPath();
    ctx.arc(x, y - 13, 9.5, 0, Math.PI * 2);
    ctx.fill();

    // Stylish Hair Cap
    ctx.fillStyle = style.hair;
    ctx.beginPath();
    ctx.arc(x, y - 15, 10, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    ctx.fillRect(x - 9.5, y - 16, 19, 4);

    // Eyes
    ctx.fillStyle = '#0f172a';
    if (isOff) {
      ctx.fillRect(x - 5, y - 12, 3, 1);
      ctx.fillRect(x + 2, y - 12, 3, 1);
    } else {
      ctx.fillRect(x - 4.5, y - 13, 2.5, 3);
      ctx.fillRect(x + 2, y - 13, 2.5, 3);
    }

    ctx.restore();

    // Floating status pill above head (matching reference "working" pill!)
    const bubble = this.bubbles.get(agent.id);
    if (isRun || bubble) {
      const label = bubble ? bubble.slice(0, 20) : 'working';
      this.drawTag(ctx, x, y - 33, label, isRun ? '#fbbf24' : style.accent);
    } else if (isOff) {
      this.drawTag(ctx, x, y - 32, 'off', '#64748b');
    } else if (agent.waiting_for_creators) {
      this.drawTag(ctx, x, y - 32, 'waiting', '#fb923c');
    }

    // Nameplate below feet
    ctx.font = '600 9.5px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = isHover ? '#ffffff' : '#cbd5e1';
    ctx.fillText(agent.short_name, actor.x, actor.y + 15);
  }

  loop(now) {
    requestAnimationFrame(this.loop);
    if (!this.ctx) return;

    const t = now * 0.001;
    const ctx = this.ctx;

    // Update smooth autonomous movement
    for (const a of this.agents) {
      const actor = this.actors.get(a.id);
      if (!actor) continue;
      const desk = AGENT_STATIONS[a.id] || { x: 250, y: 340 };
      const isRun = this.runningIds.has(a.id);

      if (isRun) {
        actor.tx = desk.x;
        actor.ty = desk.y;
      } else if (!a.is_enabled) {
        // Powered-off bots chill in the Lounge
        actor.tx = 110 + (actor.phase * 14) % 90;
        actor.ty = 555 + (actor.phase * 11) % 60;
      } else if (now > actor.nextWander) {
        // Gently alternate between their own desk and office amenities (Pantry, Lounge, Meeting Room)
        if (Math.random() < 0.65) {
          actor.tx = desk.x + (Math.random() - 0.5) * 14;
          actor.ty = desk.y + (Math.random() - 0.5) * 10;
        } else {
          const spot = HANGOUTS[Math.floor(Math.random() * HANGOUTS.length)];
          actor.tx = spot.x + (Math.random() - 0.5) * 26;
          actor.ty = spot.y + (Math.random() - 0.5) * 20;
        }
        actor.nextWander = now + 7000 + Math.random() * 9000;
      }

      const dx = actor.tx - actor.x;
      const dy = actor.ty - actor.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1.2) {
        const speed = isRun ? 2.8 : 0.85;
        actor.x += (dx / dist) * Math.min(speed, dist);
        actor.y += (dy / dist) * Math.min(speed, dist);
      }
    }

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    this.drawFloorPlan(ctx, t);

    // Painter's sort by Y so characters overlap naturally
    const sorted = [...this.agents].sort((a, b) => {
      const ay = this.actors.get(a.id)?.y || 0;
      const by = this.actors.get(b.id)?.y || 0;
      return ay - by;
    });

    for (const a of sorted) {
      const actor = this.actors.get(a.id);
      if (actor) this.drawChibiCharacter(ctx, a, actor, t);
    }

    ctx.restore();
  }
}
