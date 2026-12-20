/**
 * Realistic Top-Down Architectural AI Office (Static Full-Viewport Team Page)
 * - Strict doorway & hallway waypoint pathfinding: employees ALWAYS walk through real doors and corridors (zero wall glitching)
 * - Realistic modern architectural lighting, glass partitions, wood-grain desks, drop shadows, laptops, keyboards, plants, coffee bar, fridge, lounge & server racks
 * - Realistic modern top-down AI specialists (natural proportions, directional facing, seated work posture, subtle AI neural accent)
 */
const W = 1120;
const H = 680;

// Architectural Rooms with exact doorway coordinates (doorIn = inside room, doorOut = in open corridor)
const ROOMS = {
  briefing: {
    x: 18, y: 18, w: 230, h: 196, label: 'BRIEFING ROOM', floor: '#1f222b', accent: '#64748b',
    doorSide: 'bottom', doorPos: 132, doorW: 36,
    doorIn: { x: 132, y: 196 }, doorOut: { x: 132, y: 232 }, hub: 'upper'
  },
  meeting: {
    x: 286, y: 18, w: 368, h: 196, label: 'MEETING ROOM', floor: '#21242e', accent: '#64748b',
    doorSide: 'bottom', doorPos: 470, doorW: 40,
    doorIn: { x: 470, y: 196 }, doorOut: { x: 470, y: 232 }, hub: 'upper'
  },
  executive: {
    x: 706, y: 18, w: 274, h: 196, label: 'MAIN BRAIN SUITE', floor: '#20232d', accent: '#a78bfa',
    doorSide: 'bottom', doorPos: 842, doorW: 38,
    doorIn: { x: 842, y: 196 }, doorOut: { x: 842, y: 232 }, hub: 'upper'
  },
  workstation: {
    x: 64, y: 252, w: 430, h: 206, label: 'CONTENT & VIDEO STUDIO', floor: '#1d2028', accent: '#60a5fa',
    doorSide: 'right', doorPos: 356, doorW: 40,
    doorIn: { x: 474, y: 356 }, doorOut: { x: 524, y: 356 }, hub: 'mid'
  },
  command: {
    x: 554, y: 252, w: 540, h: 304, label: 'COMMAND CENTER', floor: '#181c25', accent: '#38e8ff',
    doorSide: 'left', doorPos: 356, doorW: 44,
    doorIn: { x: 576, y: 356 }, doorOut: { x: 524, y: 356 }, hub: 'mid'
  },
  lounge: {
    x: 18, y: 496, w: 218, h: 166, label: 'LOUNGE', floor: '#21232d', accent: '#64748b',
    doorSide: 'top', doorPos: 148, doorW: 36,
    doorIn: { x: 148, y: 516 }, doorOut: { x: 148, y: 478 }, hub: 'lower'
  },
  pantry: {
    x: 254, y: 496, w: 240, h: 166, label: 'PANTRY & COFFEE', floor: '#222530', accent: '#64748b',
    doorSide: 'top', doorPos: 374, doorW: 38,
    doorIn: { x: 374, y: 516 }, doorOut: { x: 374, y: 478 }, hub: 'lower'
  },
  server: {
    x: 796, y: 574, w: 298, h: 88, label: 'SERVER & COMMS', floor: '#171a23', accent: '#c084fc',
    doorSide: 'left', doorPos: 618, doorW: 34,
    doorIn: { x: 816, y: 618 }, doorOut: { x: 762, y: 618 }, hub: 'bottom'
  }
};

// Corridor junction spine (strictly open floor, never crosses any wall)
const CORRIDOR_HUBS = {
  upper:  { x: 524, y: 232 },
  mid:    { x: 524, y: 356 },
  lower:  { x: 524, y: 478 },
  bottom: { x: 524, y: 618 }
};

// Assigned workstation coordinates (with facing angle so seated specialists face their monitors)
const AGENT_STATIONS = {
  anim2d:    { room: 'workstation', x: 188, y: 316, facing: -Math.PI / 2 },
  affil:     { room: 'workstation', x: 360, y: 316, facing: -Math.PI / 2 },
  gta6:      { room: 'workstation', x: 188, y: 396, facing: -Math.PI / 2 },
  fbpage:    { room: 'workstation', x: 360, y: 396, facing: -Math.PI / 2 },
  tiktok:    { room: 'command',     x: 688, y: 398, facing: -Math.PI / 2 },
  fbreels:   { room: 'command',     x: 786, y: 398, facing: -Math.PI / 2 },
  discord:   { room: 'command',     x: 884, y: 398, facing: -Math.PI / 2 },
  email:     { room: 'command',     x: 726, y: 494, facing: -Math.PI / 2 },
  gcal:      { room: 'command',     x: 846, y: 494, facing: -Math.PI / 2 },
  messenger: { room: 'server',      x: 924, y: 634, facing: -Math.PI / 2 }
};

const HANGOUTS = [
  { room: 'pantry',    x: 348, y: 552, facing: -Math.PI / 2 },
  { room: 'pantry',    x: 392, y: 626, facing: -Math.PI / 2 },
  { room: 'lounge',    x: 118, y: 550, facing: Math.PI / 2 },
  { room: 'lounge',    x: 158, y: 622, facing: -Math.PI / 2 },
  { room: 'meeting',   x: 422, y: 170, facing: -Math.PI / 2 },
  { room: 'meeting',   x: 518, y: 170, facing: -Math.PI / 2 },
  { room: 'briefing',  x: 132, y: 154, facing: -Math.PI / 2 },
  { room: 'executive', x: 842, y: 162, facing: -Math.PI / 2 }
];

// Natural modern office attire & realistic hair tones (with subtle AI holo accent)
const SPECIALIST_LOOKS = {
  anim2d:    { hair: '#2c1e1a', skin: '#ecc3a4', jacket: '#262b3d', accent: '#a78bfa' },
  affil:     { hair: '#4a3121', skin: '#e8bc9c', jacket: '#2e2436', accent: '#f472b6' },
  gta6:      { hair: '#18181b', skin: '#d8a684', jacket: '#1f2937', accent: '#fb923c' },
  tiktok:    { hair: '#3b2416', skin: '#f0c9ad', jacket: '#1b2d2b', accent: '#34d399' },
  fbreels:   { hair: '#1e1b24', skin: '#e6b898', jacket: '#1c2b3a', accent: '#2dd4bf' },
  discord:   { hair: '#523421', skin: '#efc6a6', jacket: '#232642', accent: '#818cf8' },
  fbpage:    { hair: '#27201c', skin: '#dfb190', jacket: '#2d2922', accent: '#fbbf24' },
  email:     { hair: '#3d2a1d', skin: '#f2ccb2', jacket: '#1f2937', accent: '#38e8ff' },
  gcal:      { hair: '#1c1917', skin: '#e5b899', jacket: '#1e293b', accent: '#60a5fa' },
  messenger: { hair: '#472c1e', skin: '#ecc2a3', jacket: '#2a2138', accent: '#c084fc' }
};

/**
 * Computes a strict wall-free path through actual room doorways & central corridors.
 */
function buildDoorPath(fromRoomId, toRoomId, targetX, targetY) {
  if (fromRoomId === toRoomId) {
    return [{ x: targetX, y: targetY }];
  }
  const fromR = ROOMS[fromRoomId];
  const toR = ROOMS[toRoomId];
  if (!fromR || !toR) return [{ x: targetX, y: targetY }];

  const pts = [
    { x: fromR.doorIn.x, y: fromR.doorIn.y },
    { x: fromR.doorOut.x, y: fromR.doorOut.y }
  ];

  // Move along central vertical corridor spine x = 524 if hubs differ
  const fromHub = CORRIDOR_HUBS[fromR.hub];
  const toHub = CORRIDOR_HUBS[toR.hub];
  if (fromR.hub !== toR.hub) {
    pts.push({ x: fromHub.x, y: fromHub.y });
    pts.push({ x: toHub.x, y: toHub.y });
  } else if (fromR.hub === 'upper' || fromR.hub === 'lower') {
    // Same horizontal corridor: move directly along corridor Y
    pts.push({ x: toR.doorOut.x, y: fromR.doorOut.y });
  }

  pts.push({ x: toR.doorOut.x, y: toR.doorOut.y });
  pts.push({ x: toR.doorIn.x, y: toR.doorIn.y });
  pts.push({ x: targetX, y: targetY });

  // Deduplicate consecutive identical waypoints
  return pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) > 2);
}

export class VisualOffice {
  constructor(canvas, { onSelectAgent }) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.onSelectAgent = onSelectAgent;

    this.agents = [];
    this.runningIds = new Set();
    this.bubbles = new Map();
    this.bubbleTimers = new Map();
    this.bossBubble = 'Core Active';
    this.hoveredId = null;

    this.actors = new Map(); // id -> { x, y, room, targetRoom, path, facing, finalFacing, nextWander, phase }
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
      if (Math.hypot(mx - actor.x, my - actor.y) <= 22) return a.id;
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
      this.bubbleTimers.set(agentId, setTimeout(() => this.bubbles.delete(agentId), durationMs));
    }
  }

  sendActorTo(actor, destRoom, destX, destY, finalFacing = -Math.PI / 2) {
    const startRoom = actor.path.length ? actor.targetRoom : actor.room;
    // If already mid-path to another room, complete exit cleanly from current room
    const path = buildDoorPath(actor.room, destRoom, destX, destY);
    actor.targetRoom = destRoom;
    actor.path = path;
    actor.finalFacing = finalFacing;
    void startRoom;
  }

  render(agents, runningSet) {
    this.agents = agents || [];
    this.runningIds = new Set(runningSet);

    const now = performance.now();
    this.agents.forEach((a, i) => {
      const desk = AGENT_STATIONS[a.id] || { room: 'workstation', x: 200 + i * 30, y: 340, facing: -Math.PI / 2 };
      if (!this.actors.has(a.id)) {
        this.actors.set(a.id, {
          x: desk.x,
          y: desk.y,
          room: desk.room,
          targetRoom: desk.room,
          path: [],
          facing: desk.facing,
          finalFacing: desk.facing,
          nextWander: now + 5000 + Math.random() * 8000,
          phase: i * 0.9
        });
      }
      if (this.runningIds.has(a.id)) {
        const actor = this.actors.get(a.id);
        if (actor.targetRoom !== desk.room || Math.hypot(actor.x - desk.x, actor.y - desk.y) > 8) {
          this.sendActorTo(actor, desk.room, desk.x, desk.y, desk.facing);
        }
      }
    });
  }

  // --- Realistic Architectural Drawing ---
  drawFloorPlan(ctx, t) {
    // Brushed slate building shell & corridors
    ctx.fillStyle = '#13151b';
    ctx.fillRect(0, 0, W, H);

    // Subtle architectural stone tile pattern in corridors
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.028)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // Subtle corridor floor lighting guide strips
    ctx.fillStyle = 'rgba(56, 232, 255, 0.045)';
    ctx.fillRect(100, 229, 860, 6);
    ctx.fillRect(521, 229, 6, 392);
    ctx.fillRect(120, 475, 404, 6);

    // Draw all 8 rooms with realistic walls & real open doorways!
    for (const r of Object.values(ROOMS)) {
      this.drawRoomWithDoor(ctx, r);
    }

    // 1. BRIEFING ROOM
    this.drawDropShadow(ctx, 72, 34, 122, 10);
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(72, 32, 122, 10);
    ctx.fillStyle = '#334155';
    ctx.fillRect(126, 54, 14, 14);
    // Soft projector beam cone
    const projGrad = ctx.createLinearGradient(133, 62, 133, 36);
    projGrad.addColorStop(0, 'rgba(147, 197, 253, 0.25)');
    projGrad.addColorStop(1, 'rgba(147, 197, 253, 0.02)');
    ctx.fillStyle = projGrad;
    ctx.beginPath(); ctx.moveTo(133, 60); ctx.lineTo(76, 42); ctx.lineTo(190, 42); ctx.closePath(); ctx.fill();
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 4; col++) {
        this.drawChair(ctx, 64 + col * 44, 104 + row * 38);
      }
    }

    // 2. MEETING ROOM
    // Wall display + glass whiteboard + credenza
    ctx.fillStyle = '#090f1d';
    ctx.fillRect(422, 26, 94, 10);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(424, 34, 90, 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(540, 26, 62, 8);
    this.drawWoodFurniture(ctx, 336, 26, 64, 22);
    // Conference carpet + walnut conference table
    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.fillRect(344, 72, 252, 106);
    this.drawWoodFurniture(ctx, 366, 92, 208, 56, true);
    // Center power/AV strip + laptops on conference table
    ctx.fillStyle = '#111827';
    ctx.fillRect(426, 114, 88, 12);
    ctx.fillStyle = '#38e8ff';
    ctx.fillRect(466, 118, 8, 4);
    this.drawLaptop(ctx, 392, 100);
    this.drawLaptop(ctx, 514, 128);
    for (let i = 0; i < 5; i++) {
      this.drawChair(ctx, 392 + i * 39, 78);
      this.drawChair(ctx, 392 + i * 39, 162);
    }
    this.drawPlant(ctx, 308, 42);
    this.drawPlant(ctx, 632, 42);

    // 3. MAIN BRAIN EXECUTIVE SUITE
    ctx.fillStyle = '#252938';
    ctx.fillRect(756, 68, 174, 114);
    this.drawWoodFurniture(ctx, 782, 86, 122, 44, true);
    this.drawLaptop(ctx, 834, 98);
    this.drawWarmLight(ctx, 798, 98, 30);
    this.drawChair(ctx, 842, 68);
    this.drawChair(ctx, 816, 148);
    this.drawChair(ctx, 868, 148);
    this.drawPlant(ctx, 730, 42);
    this.drawPlant(ctx, 956, 42);
    // Subtle floating holographic Main Brain core centerpiece on executive desk
    const pulse = 10 + Math.sin(t * 2.2) * 1.2;
    const coreG = ctx.createRadialGradient(842, 106, 1, 842, 106, pulse + 6);
    coreG.addColorStop(0, '#ffffff');
    coreG.addColorStop(0.35, 'rgba(236, 72, 153, 0.85)');
    coreG.addColorStop(0.75, 'rgba(59, 130, 246, 0.45)');
    coreG.addColorStop(1, 'rgba(59, 130, 246, 0)');
    ctx.fillStyle = coreG;
    ctx.beginPath(); ctx.arc(842, 106, pulse + 6, 0, Math.PI * 2); ctx.fill();
    this.drawTag(ctx, 842, 46, this.bossBubble, '#a78bfa');

    // 4. CONTENT & VIDEO STUDIO (Workstation Bay — 4 realistic dual-monitor desks)
    const ws = [
      { x: 124, y: 274, id: 'anim2d' },
      { x: 296, y: 274, id: 'affil' },
      { x: 124, y: 354, id: 'gta6' },
      { x: 296, y: 354, id: 'fbpage' }
    ];
    for (const d of ws) {
      this.drawWoodFurniture(ctx, d.x, d.y, 128, 34, true);
      const run = this.runningIds.has(d.id);
      this.drawMonitor(ctx, d.x + 20, d.y + 4, 36, 12, run ? '#fbbf24' : '#38bdf8');
      this.drawMonitor(ctx, d.x + 66, d.y + 4, 36, 12, run ? '#fbbf24' : '#a78bfa');
      // Keyboard + mouse + coffee mug
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(d.x + 42, d.y + 21, 34, 6);
      ctx.fillStyle = '#f472b6';
      ctx.beginPath(); ctx.arc(d.x + 114, d.y + 22, 3.5, 0, Math.PI * 2); ctx.fill();
      this.drawChair(ctx, d.x + 64, d.y + 42);
    }
    this.drawWoodFurniture(ctx, 90, 434, 162, 16);
    this.drawPlant(ctx, 86, 276);
    this.drawPlant(ctx, 468, 436);

    // 5. COMMAND CENTER (Tactical Wall Map + Dual Multi-Monitor Consoles + Server Racks)
    // Wall display housing
    this.drawDropShadow(ctx, 646, 266, 354, 72);
    ctx.fillStyle = '#071224';
    ctx.fillRect(646, 264, 354, 72);
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(646, 264, 354, 72);
    // Live analytics charts (left)
    for (let b = 0; b < 5; b++) {
      const bh = 10 + ((b * 9 + Math.floor(t * 1.5)) % 22);
      ctx.fillStyle = b % 2 ? '#38e8ff' : '#a78bfa';
      ctx.fillRect(660 + b * 9, 324 - bh, 5, bh);
    }
    // World map (center)
    ctx.fillStyle = 'rgba(56, 232, 255, 0.28)';
    ctx.beginPath();
    ctx.ellipse(792, 294, 28, 14, -0.2, 0, Math.PI * 2);
    ctx.ellipse(856, 292, 24, 16, 0.1, 0, Math.PI * 2);
    ctx.ellipse(914, 296, 30, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    const ping = 2 + Math.sin(t * 4) * 1;
    ctx.fillStyle = '#ec4899';
    ctx.beginPath(); ctx.arc(912, 300, ping, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#34d399';
    ctx.beginPath(); ctx.arc(788, 292, ping, 0, Math.PI * 2); ctx.fill();

    // Command Consoles (Row 1: Posting; Row 2: Inbox/Calendar)
    const drawConsole = (cy, active) => {
      this.drawDropShadow(ctx, 646, cy + 4, 298, 34);
      ctx.fillStyle = '#252a36';
      ctx.fillRect(646, cy, 298, 34);
      ctx.strokeStyle = '#3f4759';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(646, cy, 298, 34);
      for (let m = 0; m < 6; m++) {
        this.drawMonitor(ctx, 656 + m * 46, cy + 5, 38, 12, active ? '#fbbf24' : '#38bdf8');
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(664 + m * 46, cy + 22, 22, 5);
      }
    };
    drawConsole(356, this.runningIds.has('tiktok') || this.runningIds.has('fbreels') || this.runningIds.has('discord'));
    drawConsole(452, this.runningIds.has('email') || this.runningIds.has('gcal'));
    this.drawChair(ctx, 688, 398);
    this.drawChair(ctx, 786, 398);
    this.drawChair(ctx, 884, 398);
    this.drawChair(ctx, 726, 494);
    this.drawChair(ctx, 846, 494);

    this.drawServerRack(ctx, 578, 272, t);
    this.drawServerRack(ctx, 1024, 464, t + 1.1);
    this.drawPlant(ctx, 584, 526);

    // 6. LOUNGE (Bottom-Left)
    ctx.fillStyle = '#2c2836';
    ctx.fillRect(52, 566, 134, 78);
    // Plush dark leather sofa
    this.drawDropShadow(ctx, 58, 522, 120, 32);
    ctx.fillStyle = '#2b2f3c';
    ctx.beginPath(); ctx.roundRect(58, 518, 120, 32, 6); ctx.fill();
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 1; ctx.stroke();
    this.drawWoodFurniture(ctx, 82, 584, 74, 34, true);
    this.drawWarmLight(ctx, 200, 560, 32);
    this.drawPlant(ctx, 206, 522);

    // 7. PANTRY & COFFEE BAR (Bottom-Center-Left)
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(270, 512, 34, 48); // Stainless fridge
    ctx.fillStyle = '#fde047'; ctx.fillRect(278, 524, 6, 6);
    ctx.fillStyle = '#f472b6'; ctx.fillRect(288, 530, 6, 6);
    ctx.fillStyle = '#2e3342';
    ctx.fillRect(312, 512, 162, 30); // Countertop
    ctx.fillStyle = '#0f172a'; ctx.fillRect(322, 516, 22, 20); // Espresso machine
    ctx.fillStyle = '#1e293b'; ctx.fillRect(356, 516, 30, 18); // Microwave
    ctx.fillStyle = '#64748b'; ctx.fillRect(404, 518, 28, 16); // Sink
    this.drawWoodFurniture(ctx, 312, 582, 114, 38, true);
    for (let s = 0; s < 3; s++) {
      ctx.fillStyle = '#5c3a21';
      ctx.beginPath(); ctx.arc(334 + s * 34, 632, 8.5, 0, Math.PI * 2); ctx.fill();
    }

    // 8. SERVER & COMMS ROOM (Bottom-Right)
    this.drawServerRack(ctx, 1028, 584, t + 2.0);
    this.drawWoodFurniture(ctx, 874, 594, 104, 30, true);
    this.drawMonitor(ctx, 888, 598, 30, 10, this.runningIds.has('messenger') ? '#fbbf24' : '#c084fc');
    this.drawMonitor(ctx, 926, 598, 30, 10, this.runningIds.has('messenger') ? '#fbbf24' : '#38e8ff');
    this.drawChair(ctx, 924, 634);

    // Subtle warm architectural sconce lighting pools
    this.drawWarmLight(ctx, 316, 28, 28);
    this.drawWarmLight(ctx, 740, 28, 28);
    this.drawWarmLight(ctx, 948, 28, 28);
    this.drawWarmLight(ctx, 554, 290, 26);
    this.drawWarmLight(ctx, 64, 290, 26);
  }

  /**
   * Draws a room with crisp architectural walls AND an actual open doorway gap + glass door swing arc!
   */
  drawRoomWithDoor(ctx, r) {
    ctx.fillStyle = r.floor;
    ctx.fillRect(r.x, r.y, r.w, r.h);

    ctx.strokeStyle = r.accent;
    ctx.lineWidth = 2.2;
    const halfD = r.doorW / 2;

    const seg = (x1, y1, x2, y2) => {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    };

    // Top wall
    if (r.doorSide === 'top') {
      seg(r.x, r.y, r.doorPos - halfD, r.y);
      seg(r.doorPos + halfD, r.y, r.x + r.w, r.y);
      this.drawDoorLeaf(ctx, r.doorPos - halfD, r.y, r.doorW, 'down');
    } else {
      seg(r.x, r.y, r.x + r.w, r.y);
    }

    // Bottom wall
    if (r.doorSide === 'bottom') {
      seg(r.x, r.y + r.h, r.doorPos - halfD, r.y + r.h);
      seg(r.doorPos + halfD, r.y + r.h, r.x + r.w, r.y + r.h);
      this.drawDoorLeaf(ctx, r.doorPos - halfD, r.y + r.h, r.doorW, 'up');
    } else {
      seg(r.x, r.y + r.h, r.x + r.w, r.y + r.h);
    }

    // Left wall
    if (r.doorSide === 'left') {
      seg(r.x, r.y, r.x, r.doorPos - halfD);
      seg(r.x, r.doorPos + halfD, r.x, r.y + r.h);
      this.drawDoorLeaf(ctx, r.x, r.doorPos - halfD, r.doorW, 'right');
    } else {
      seg(r.x, r.y, r.x, r.y + r.h);
    }

    // Right wall
    if (r.doorSide === 'right') {
      seg(r.x + r.w, r.y, r.x + r.w, r.doorPos - halfD);
      seg(r.x + r.w, r.doorPos + halfD, r.x + r.w, r.y + r.h);
      this.drawDoorLeaf(ctx, r.x + r.w, r.doorPos - halfD, r.doorW, 'left');
    } else {
      seg(r.x + r.w, r.y, r.x + r.w, r.y + r.h);
    }

    // Clean room title tag
    ctx.font = '600 9px "Space Grotesk", sans-serif';
    const tw = ctx.measureText(r.label).width + 12;
    ctx.fillStyle = '#0e1017';
    ctx.fillRect(r.x + 8, r.y - 8, tw, 15);
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(r.label, r.x + 14, r.y);
  }

  drawDoorLeaf(ctx, hx, hy, w, swingDir) {
    ctx.save();
    // Subtle threshold sill
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    if (swingDir === 'up') {
      ctx.arc(hx, hy, w * 0.72, -Math.PI / 2, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx, hy - w * 0.72); ctx.stroke();
    } else if (swingDir === 'down') {
      ctx.arc(hx, hy, w * 0.72, 0, Math.PI / 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx, hy + w * 0.72); ctx.stroke();
    } else if (swingDir === 'right') {
      ctx.arc(hx, hy, w * 0.72, 0, Math.PI / 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + w * 0.72, hy); ctx.stroke();
    } else if (swingDir === 'left') {
      ctx.arc(hx, hy, w * 0.72, Math.PI / 2, Math.PI);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - w * 0.72, hy); ctx.stroke();
    }
    ctx.restore();
  }

  drawDropShadow(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fillRect(x + 3, y + 4, w, h);
  }

  drawWoodFurniture(ctx, x, y, w, h, shadow = false) {
    if (shadow) this.drawDropShadow(ctx, x, y, w, h);
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, '#5a3a24');
    g.addColorStop(1, '#432a19');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#2d1b0f';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fillRect(x + 1, y + 1, w - 2, 3);
  }

  drawLaptop(ctx, x, y) {
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(x, y, 16, 11);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + 1.5, y + 1.5, 13, 8);
  }

  drawMonitor(ctx, x, y, w, h, glowColor) {
    ctx.fillStyle = '#090d16';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = glowColor;
    ctx.globalAlpha = 0.3;
    ctx.fillRect(x + 1.5, y + 1.5, w - 3, h - 3);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
  }

  drawChair(ctx, cx, cy) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.arc(cx + 1, cy + 2, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#151822';
    ctx.beginPath(); ctx.roundRect(cx - 9, cy - 8, 18, 16, 5); ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  drawPlant(ctx, x, y) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.arc(x + 2, y + 2, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5c3a21';
    ctx.beginPath(); ctx.arc(x, y, 7.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath(); ctx.arc(x - 3.5, y - 2.5, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 3.5, y - 1.5, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#15803d';
    ctx.beginPath(); ctx.arc(x, y + 3, 4.5, 0, Math.PI * 2); ctx.fill();
  }

  drawServerRack(ctx, x, y, t) {
    this.drawDropShadow(ctx, x, y, 42, 66);
    ctx.fillStyle = '#0e121c';
    ctx.fillRect(x, y, 42, 66);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(x, y, 42, 66);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = '#1b2436';
      ctx.fillRect(x + 5, y + 6 + i * 11.5, 32, 8);
      const blink = Math.sin(t * 3.5 + i * 1.3) > 0;
      ctx.fillStyle = blink ? '#38e8ff' : '#34d399';
      ctx.fillRect(x + 8, y + 8.5 + i * 11.5, 2.5, 2.5);
      ctx.fillStyle = i % 2 ? '#ec4899' : '#60a5fa';
      ctx.fillRect(x + 13, y + 8.5 + i * 11.5, 2.5, 2.5);
    }
  }

  drawWarmLight(ctx, x, y, r) {
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(253, 224, 71, 0.28)');
    g.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  drawTag(ctx, x, y, text, borderColor) {
    ctx.font = '500 9px "Inter", sans-serif';
    const tw = ctx.measureText(text).width + 12;
    ctx.fillStyle = 'rgba(11, 13, 22, 0.9)';
    ctx.beginPath();
    ctx.roundRect(x - tw / 2, y - 8, tw, 16, 8);
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  /**
   * Realistic Top-Down Modern Office Specialist (natural proportions, blazer, subtle AI accent, directional walking stride)
   */
  drawSpecialist(ctx, agent, actor, t) {
    const look = SPECIALIST_LOOKS[agent.id] || { hair: '#1e1b24', skin: '#e8bc9c', jacket: '#1f2937', accent: '#38e8ff' };
    const isOff = !agent.is_enabled;
    const isRun = this.runningIds.has(agent.id);
    const isHover = this.hoveredId === agent.id;
    const walking = actor.path.length > 0;
    const stride = walking ? Math.sin(t * 10 + actor.phase) * 3.2 : 0;

    ctx.save();
    if (isOff) ctx.globalAlpha = 0.45;

    // Soft ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(actor.x + 1, actor.y + 3, 12, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle selection / active aura ring
    if (isHover || isRun) {
      ctx.strokeStyle = isRun ? '#fbbf24' : '#ec4899';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(actor.x, actor.y, 16, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Rotate top-down shoulders & head to face direction of travel / monitor!
    ctx.save();
    ctx.translate(actor.x, actor.y);
    ctx.rotate(actor.facing + Math.PI / 2);

    // Subtle arm swing when walking
    ctx.fillStyle = look.jacket;
    ctx.beginPath();
    ctx.roundRect(-12, -3 + stride, 5, 9, 2.5);
    ctx.roundRect(7, -3 - stride, 5, 9, 2.5);
    ctx.fill();

    // Shoulders / tailored office blazer
    ctx.fillStyle = look.jacket;
    ctx.beginPath();
    ctx.ellipse(0, 1, 10.5, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Subtle AI neural collar/lanyard glow (clean futuristic cue without looking like a cartoon robot)
    ctx.strokeStyle = look.accent;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, -1, 5.5, 0.25, Math.PI - 0.25);
    ctx.stroke();

    // Natural head & hair from top-down view
    ctx.fillStyle = look.skin;
    ctx.beginPath();
    ctx.arc(0, -1.5, 6.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = look.hair;
    ctx.beginPath();
    ctx.arc(0, 0.4, 6.4, -Math.PI * 0.15, Math.PI * 1.15);
    ctx.fill();

    ctx.restore();
    ctx.restore();

    // Crisp status tag only when working, waiting, or showing a bubble
    const bubble = this.bubbles.get(agent.id);
    if (isRun || bubble) {
      this.drawTag(ctx, actor.x, actor.y - 22, (bubble || 'Working').slice(0, 18), isRun ? '#fbbf24' : look.accent);
    } else if (isOff) {
      this.drawTag(ctx, actor.x, actor.y - 22, 'Off', '#64748b');
    } else if (agent.waiting_for_creators) {
      this.drawTag(ctx, actor.x, actor.y - 22, 'Waiting', '#fb923c');
    }

    // Clean nameplate below
    ctx.font = '500 9px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = isHover ? '#ffffff' : '#cbd5e1';
    ctx.fillText(agent.short_name, actor.x, actor.y + 13);
  }

  loop(now) {
    requestAnimationFrame(this.loop);
    if (!this.ctx) return;

    const t = now * 0.001;
    const ctx = this.ctx;

    // Update doorway-respecting movement for all 10 specialists
    for (const a of this.agents) {
      const actor = this.actors.get(a.id);
      if (!actor) continue;
      const desk = AGENT_STATIONS[a.id] || { room: 'workstation', x: 250, y: 340, facing: -Math.PI / 2 };
      const isRun = this.runningIds.has(a.id);

      if (actor.path.length === 0) {
        if (isRun) {
          if (actor.room !== desk.room || Math.hypot(actor.x - desk.x, actor.y - desk.y) > 4) {
            this.sendActorTo(actor, desk.room, desk.x, desk.y, desk.facing);
          }
        } else if (!a.is_enabled) {
          if (actor.room !== 'lounge') {
            this.sendActorTo(actor, 'lounge', 110 + (actor.phase * 15) % 85, 555 + (actor.phase * 11) % 60, Math.PI / 2);
          }
        } else if (now > actor.nextWander) {
          if (Math.random() < 0.65) {
            this.sendActorTo(actor, desk.room, desk.x, desk.y, desk.facing);
          } else {
            const spot = HANGOUTS[Math.floor(Math.random() * HANGOUTS.length)];
            this.sendActorTo(actor, spot.room, spot.x, spot.y, spot.facing);
          }
          actor.nextWander = now + 9000 + Math.random() * 10000;
        }
      }

      // Follow doorway waypoint queue strictly (zero wall clipping!)
      if (actor.path.length > 0) {
        const nextPt = actor.path[0];
        const dx = nextPt.x - actor.x;
        const dy = nextPt.y - actor.y;
        const dist = Math.hypot(dx, dy);
        const speed = isRun ? 2.4 : 1.05;

        if (dist <= speed) {
          actor.x = nextPt.x;
          actor.y = nextPt.y;
          actor.path.shift();
          if (actor.path.length === 0) {
            actor.room = actor.targetRoom;
            actor.facing = actor.finalFacing;
          }
        } else {
          actor.x += (dx / dist) * speed;
          actor.y += (dy / dist) * speed;
          actor.facing = Math.atan2(dy, dx);
        }
      }
    }

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    this.drawFloorPlan(ctx, t);

    const sorted = [...this.agents].sort((a, b) => (this.actors.get(a.id)?.y || 0) - (this.actors.get(b.id)?.y || 0));
    for (const a of sorted) {
      const actor = this.actors.get(a.id);
      if (actor) this.drawSpecialist(ctx, a, actor, t);
    }

    ctx.restore();
  }
}
