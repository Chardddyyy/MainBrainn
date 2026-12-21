/**
 * Realistic Living Architectural AI Office ("Office Only" Static Team View)
 * - Strict doorway & hallway pathfinding (zero wall glitching)
 * - Living staff: Office Manager, Office Janitor (sweeping with sparkles), Autonomous Coffee Rover, + all 10 role-named specialists
 * - Instruction Meeting Huddle: when you give an instruction, the Manager and all 10 bots walk through doors into the Meeting Room to coordinate, then return to their stations
 * - Realistic Command Center with live radar sweep, moving data-packet arcs, scrolling telemetry waveform, animated KPI gauges, and spinning HVAC vents
 */
const W = 1120;
const H = 680;
const PW = 620;
const PH = 980;

const P_ROOMS = {
  executive: {
    x: 16, y: 16, w: 230, h: 168, label: 'BOSS SUITE', floor: '#20232d', accent: '#fbbf24',
    doorSide: 'bottom', doorPos: 131, doorW: 36,
    doorIn: { x: 131, y: 168 }, doorOut: { x: 131, y: 199 }, hub: 'r1'
  },
  meeting: {
    x: 264, y: 16, w: 340, h: 168, label: 'MEETING ROOM', floor: '#21242e', accent: '#94a3b8',
    doorSide: 'bottom', doorPos: 434, doorW: 40,
    doorIn: { x: 434, y: 168 }, doorOut: { x: 434, y: 199 }, hub: 'r1'
  },
  workstation: {
    x: 16, y: 214, w: 588, h: 168, label: 'CONTENT & VIDEO STUDIO', floor: '#1d2028', accent: '#60a5fa',
    doorSide: 'top', doorPos: 310, doorW: 44,
    doorIn: { x: 310, y: 232 }, doorOut: { x: 310, y: 199 }, hub: 'r1'
  },
  command: {
    x: 16, y: 412, w: 588, h: 212, label: 'COMMAND CENTER', floor: '#171c26', accent: '#38e8ff',
    doorSide: 'top', doorPos: 310, doorW: 44,
    doorIn: { x: 310, y: 430 }, doorOut: { x: 310, y: 397 }, hub: 'r2'
  },
  briefing: {
    x: 16, y: 654, w: 286, h: 142, label: 'WATCHING ROOM', floor: '#1d202b', accent: '#60a5fa',
    doorSide: 'top', doorPos: 159, doorW: 36,
    doorIn: { x: 159, y: 672 }, doorOut: { x: 159, y: 639 }, hub: 'r3'
  },
  lounge: {
    x: 318, y: 654, w: 286, h: 142, label: 'GAMING ROOM', floor: '#212230', accent: '#f472b6',
    doorSide: 'top', doorPos: 461, doorW: 36,
    doorIn: { x: 461, y: 672 }, doorOut: { x: 461, y: 639 }, hub: 'r3'
  },
  pantry: {
    x: 16, y: 820, w: 332, h: 144, label: 'DINING & PANTRY', floor: '#222530', accent: '#fbbf24',
    doorSide: 'top', doorPos: 182, doorW: 38,
    doorIn: { x: 182, y: 838 }, doorOut: { x: 182, y: 808 }, hub: 'r4'
  },
  server: {
    x: 364, y: 820, w: 240, h: 144, label: 'SERVER & COMMS', floor: '#171a23', accent: '#c084fc',
    doorSide: 'top', doorPos: 484, doorW: 36,
    doorIn: { x: 484, y: 838 }, doorOut: { x: 484, y: 808 }, hub: 'r4'
  }
};

const P_HUBS = {
  r1: { x: 310, y: 199 },
  r2: { x: 310, y: 397 },
  r3: { x: 310, y: 639 },
  r4: { x: 310, y: 808 }
};

const P_MEETING_SEATS = [
  { x: 356, y: 68, facing: Math.PI / 2 },
  { x: 395, y: 68, facing: Math.PI / 2 },
  { x: 434, y: 68, facing: Math.PI / 2 },
  { x: 473, y: 68, facing: Math.PI / 2 },
  { x: 512, y: 68, facing: Math.PI / 2 },
  { x: 356, y: 140, facing: -Math.PI / 2 },
  { x: 395, y: 140, facing: -Math.PI / 2 },
  { x: 434, y: 140, facing: -Math.PI / 2 },
  { x: 473, y: 140, facing: -Math.PI / 2 },
  { x: 512, y: 140, facing: -Math.PI / 2 }
];

const P_AGENT_STATIONS = {
  anim2d:    { room: 'workstation', x: 150, y: 274, facing: -Math.PI / 2 },
  affil:     { room: 'workstation', x: 450, y: 274, facing: -Math.PI / 2 },
  gta6:      { room: 'workstation', x: 150, y: 344, facing: -Math.PI / 2 },
  fbpage:    { room: 'workstation', x: 450, y: 344, facing: -Math.PI / 2 },
  tiktok:    { room: 'command',     x: 185, y: 526, facing: -Math.PI / 2 },
  fbreels:   { room: 'command',     x: 310, y: 526, facing: -Math.PI / 2 },
  discord:   { room: 'command',     x: 435, y: 526, facing: -Math.PI / 2 },
  email:     { room: 'command',     x: 240, y: 594, facing: -Math.PI / 2 },
  gcal:      { room: 'command',     x: 380, y: 594, facing: -Math.PI / 2 },
  messenger: { room: 'server',      x: 458, y: 924, facing: -Math.PI / 2 }
};

const P_HANGOUTS = [
  { room: 'lounge',   x: 388, y: 706, facing: Math.PI / 2,  activity: 'Gaming' },
  { room: 'lounge',   x: 460, y: 706, facing: Math.PI / 2,  activity: 'Gaming' },
  { room: 'lounge',   x: 532, y: 706, facing: Math.PI / 2,  activity: 'Gaming' },
  { room: 'briefing', x: 86,  y: 730, facing: -Math.PI / 2, activity: 'Watching' },
  { room: 'briefing', x: 156, y: 730, facing: -Math.PI / 2, activity: 'Watching' },
  { room: 'briefing', x: 226, y: 730, facing: -Math.PI / 2, activity: 'Watching' },
  { room: 'pantry',   x: 110, y: 932, facing: -Math.PI / 2, activity: 'Eating' },
  { room: 'pantry',   x: 170, y: 932, facing: -Math.PI / 2, activity: 'Eating' },
  { room: 'pantry',   x: 230, y: 932, facing: -Math.PI / 2, activity: 'Eating' },
  { room: 'pantry',   x: 290, y: 932, facing: -Math.PI / 2, activity: 'Coffee' }
];

const ROOMS = {
  briefing: {
    x: 18, y: 18, w: 230, h: 196, label: 'WATCHING ROOM', floor: '#1d202b', accent: '#60a5fa',
    doorSide: 'bottom', doorPos: 132, doorW: 36,
    doorIn: { x: 132, y: 196 }, doorOut: { x: 132, y: 232 }, hub: 'upper'
  },
  meeting: {
    x: 286, y: 18, w: 368, h: 196, label: 'MEETING ROOM', floor: '#21242e', accent: '#94a3b8',
    doorSide: 'bottom', doorPos: 470, doorW: 40,
    doorIn: { x: 470, y: 196 }, doorOut: { x: 470, y: 232 }, hub: 'upper'
  },
  executive: {
    x: 706, y: 18, w: 274, h: 196, label: 'BOSS SUITE', floor: '#20232d', accent: '#fbbf24',
    doorSide: 'bottom', doorPos: 842, doorW: 38,
    doorIn: { x: 842, y: 196 }, doorOut: { x: 842, y: 232 }, hub: 'upper'
  },
  workstation: {
    x: 64, y: 252, w: 430, h: 206, label: 'CONTENT & VIDEO STUDIO', floor: '#1d2028', accent: '#60a5fa',
    doorSide: 'right', doorPos: 356, doorW: 40,
    doorIn: { x: 474, y: 356 }, doorOut: { x: 524, y: 356 }, hub: 'mid'
  },
  command: {
    x: 554, y: 252, w: 540, h: 304, label: 'COMMAND CENTER', floor: '#171c26', accent: '#38e8ff',
    doorSide: 'left', doorPos: 356, doorW: 44,
    doorIn: { x: 576, y: 356 }, doorOut: { x: 524, y: 356 }, hub: 'mid'
  },
  lounge: {
    x: 18, y: 496, w: 218, h: 166, label: 'GAMING ROOM', floor: '#212230', accent: '#f472b6',
    doorSide: 'top', doorPos: 148, doorW: 36,
    doorIn: { x: 148, y: 516 }, doorOut: { x: 148, y: 478 }, hub: 'lower'
  },
  pantry: {
    x: 254, y: 496, w: 252, h: 166, label: 'DINING & PANTRY', floor: '#222530', accent: '#fbbf24',
    doorSide: 'top', doorPos: 380, doorW: 38,
    doorIn: { x: 380, y: 516 }, doorOut: { x: 380, y: 478 }, hub: 'lower'
  },
  server: {
    x: 796, y: 574, w: 298, h: 88, label: 'SERVER & COMMS', floor: '#171a23', accent: '#c084fc',
    doorSide: 'left', doorPos: 618, doorW: 34,
    doorIn: { x: 816, y: 618 }, doorOut: { x: 762, y: 618 }, hub: 'bottom'
  }
};

const CORRIDOR_HUBS = {
  upper:  { x: 524, y: 232 },
  mid:    { x: 524, y: 356 },
  lower:  { x: 524, y: 478 },
  bottom: { x: 524, y: 618 }
};

// 10 Conference seats around the walnut table in the Meeting Room
const MEETING_SEATS = [
  { x: 392, y: 78,  facing: Math.PI / 2 },
  { x: 431, y: 78,  facing: Math.PI / 2 },
  { x: 470, y: 78,  facing: Math.PI / 2 },
  { x: 509, y: 78,  facing: Math.PI / 2 },
  { x: 548, y: 78,  facing: Math.PI / 2 },
  { x: 392, y: 162, facing: -Math.PI / 2 },
  { x: 431, y: 162, facing: -Math.PI / 2 },
  { x: 470, y: 162, facing: -Math.PI / 2 },
  { x: 509, y: 162, facing: -Math.PI / 2 },
  { x: 548, y: 162, facing: -Math.PI / 2 }
];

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

// Dedicated non-overlapping seats spread evenly across Watching Room, Gaming Room, and Dining & Pantry
const HANGOUTS = [
  // Gaming Room (Bottom-Left) — 3 distinct seats
  { room: 'lounge',   x: 74,  y: 552, facing: Math.PI / 2,  activity: 'Gaming' },
  { room: 'lounge',   x: 118, y: 552, facing: Math.PI / 2,  activity: 'Gaming' },
  { room: 'lounge',   x: 162, y: 552, facing: Math.PI / 2,  activity: 'Gaming' },
  // Watching Room (Top-Left Theater) — 4 distinct theater seats
  { room: 'briefing', x: 64,  y: 104, facing: -Math.PI / 2, activity: 'Watching' },
  { room: 'briefing', x: 108, y: 104, facing: -Math.PI / 2, activity: 'Watching' },
  { room: 'briefing', x: 152, y: 142, facing: -Math.PI / 2, activity: 'Watching' },
  { room: 'briefing', x: 196, y: 142, facing: -Math.PI / 2, activity: 'Watching' },
  // Dining & Pantry (Bottom-Center) — 5 distinct eating/coffee spots
  { room: 'pantry',   x: 316, y: 636, facing: -Math.PI / 2, activity: 'Eating' },
  { room: 'pantry',   x: 356, y: 636, facing: -Math.PI / 2, activity: 'Eating' },
  { room: 'pantry',   x: 396, y: 636, facing: -Math.PI / 2, activity: 'Eating' },
  { room: 'pantry',   x: 436, y: 636, facing: -Math.PI / 2, activity: 'Eating' },
  { room: 'pantry',   x: 334, y: 552, facing: -Math.PI / 2, activity: 'Coffee' }
];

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

function buildDoorPath(fromRoomId, toRoomId, targetX, targetY, isPortrait = false) {
  if (fromRoomId === toRoomId) return [{ x: targetX, y: targetY }];
  const roomMap = isPortrait ? P_ROOMS : ROOMS;
  const hubMap = isPortrait ? P_HUBS : CORRIDOR_HUBS;
  const fromR = roomMap[fromRoomId];
  const toR = roomMap[toRoomId];
  if (!fromR || !toR) return [{ x: targetX, y: targetY }];

  const pts = [
    { x: fromR.doorIn.x, y: fromR.doorIn.y },
    { x: fromR.doorOut.x, y: fromR.doorOut.y }
  ];

  const fromHub = hubMap[fromR.hub];
  const toHub = hubMap[toR.hub];
  if (fromR.hub !== toR.hub) {
    pts.push({ x: fromHub.x, y: fromHub.y });
    pts.push({ x: toHub.x, y: toHub.y });
  } else if (isPortrait || fromR.hub === 'upper' || fromR.hub === 'lower') {
    pts.push({ x: toR.doorOut.x, y: fromR.doorOut.y });
  }

  pts.push({ x: toR.doorOut.x, y: toR.doorOut.y });
  pts.push({ x: toR.doorIn.x, y: toR.doorIn.y });
  pts.push({ x: targetX, y: targetY });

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
    this.hoveredId = null;

    this.meetingUntil = 0;
    this.meetingTopic = '';
    this.cleanSparkles = [];
    this.onboardingUntil = new Map(); // agentId -> timestamp (30s at HR desk before heading to desk)

    // Smooth Room-Focus Camera Zoom (click any room to zoom in; click Full Office or Esc to reset)
    this.focusedRoomId = null;
    this.camera = { x: 0, y: 0, zoom: 1 };
    this.targetCamera = { x: 0, y: 0, zoom: 1 };
    this.canvasDims = { w: W, h: H };
    this.onZoomChange = null;

    this.actors = new Map();

    // Living Core Staff (always present even with 0 MCPs): Boss, AI Manager, HR Director, Janitor, Coffee Rover
    this.boss = {
      name: 'Boss',
      x: 842, y: 68, room: 'executive', targetRoom: 'executive',
      path: [], facing: Math.PI / 2, finalFacing: Math.PI / 2,
      nextPatrol: performance.now() + 14000, bubble: 'In Command'
    };

    this.manager = {
      name: 'AI Manager',
      x: 816, y: 148, room: 'executive', targetRoom: 'executive',
      path: [], facing: -Math.PI / 2, finalFacing: -Math.PI / 2,
      nextPatrol: performance.now() + 8000, bubble: 'Overseeing Ops'
    };

    this.hr = {
      name: 'HR Director',
      x: 896, y: 148, room: 'executive', targetRoom: 'executive',
      path: [], facing: -Math.PI / 2, finalFacing: -Math.PI / 2,
      bubble: 'Ready to Hire'
    };

    this.janitor = {
      name: 'Janitor',
      x: 524, y: 232, room: 'pantry', targetRoom: 'pantry',
      path: [], facing: 0, finalFacing: 0,
      patrolIdx: 0, nextPatrol: performance.now() + 1500,
      currentDuty: 'Sweeping Dining & Pantry',
      nextDuty: 'Sanitizing Gaming Room floor'
    };

    // Coffee Delivery Rover cruising strictly along open hallways
    this.roverRoute = [
      { x: 374, y: 478 },
      { x: 524, y: 478 },
      { x: 524, y: 356 },
      { x: 524, y: 232 },
      { x: 842, y: 232 },
      { x: 524, y: 232 },
      { x: 524, y: 478 }
    ];
    this.rover = { x: 374, y: 478, idx: 1, facing: 0 };

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.isPortrait = window.matchMedia('(max-width: 820px) and (orientation: portrait)').matches;
    if (!this.canvas || !this.ctx) return;

    this.applyLayoutMode(true);
    window.addEventListener('resize', () => this.applyLayoutMode(false));

    this.bindEvents();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  getDims() {
    return this.isPortrait ? { w: PW, h: PH } : { w: W, h: H };
  }

  getCanvasDims() {
    return this.canvasDims || this.getDims();
  }

  setCanvasViewport(cw, ch, customAspect = false) {
    this.canvasDims = { w: cw, h: ch };
    if (!this.canvas) return;
    this.canvas.width = Math.round(cw * this.dpr);
    this.canvas.height = Math.round(ch * this.dpr);
    this.canvas.style.aspectRatio = customAspect ? `${cw} / ${ch}` : '';
  }

  applyLayoutMode(force = false) {
    const nextPortrait = window.matchMedia('(max-width: 820px) and (orientation: portrait)').matches;
    if (!force && nextPortrait === this.isPortrait) return;
    this.isPortrait = nextPortrait;
    const { w, h } = this.getDims();
    this.setCanvasViewport(w, h, false);

    // Snap staff & rover cleanly into the active layout coordinates
    this.resetZoom();
    if (this.isPortrait) {
      this.boss.x = 131; this.boss.y = 66; this.boss.room = 'executive'; this.boss.path = [];
      this.manager.x = 92; this.manager.y = 138; this.manager.room = 'executive'; this.manager.path = [];
      this.hr.x = 172; this.hr.y = 138; this.hr.room = 'executive'; this.hr.path = [];
      this.janitor.x = 310; this.janitor.y = 199; this.janitor.room = 'pantry'; this.janitor.path = [];
      this.roverRoute = [
        { x: 182, y: 808 }, { x: 310, y: 808 }, { x: 310, y: 639 },
        { x: 310, y: 397 }, { x: 310, y: 199 }, { x: 131, y: 199 },
        { x: 310, y: 199 }, { x: 310, y: 808 }
      ];
      this.rover = { x: 182, y: 808, idx: 1, facing: 0 };
    } else {
      this.boss.x = 842; this.boss.y = 68; this.boss.room = 'executive'; this.boss.path = [];
      this.manager.x = 804; this.manager.y = 148; this.manager.room = 'executive'; this.manager.path = [];
      this.hr.x = 892; this.hr.y = 148; this.hr.room = 'executive'; this.hr.path = [];
      this.janitor.x = 524; this.janitor.y = 232; this.janitor.room = 'pantry'; this.janitor.path = [];
      this.roverRoute = [
        { x: 374, y: 478 }, { x: 524, y: 478 }, { x: 524, y: 356 },
        { x: 524, y: 232 }, { x: 842, y: 232 }, { x: 524, y: 232 }, { x: 524, y: 478 }
      ];
      this.rover = { x: 374, y: 478, idx: 1, facing: 0 };
    }

    // Reposition all 10 agents to their matching desks/hangouts in the new layout
    const stations = this.isPortrait ? P_AGENT_STATIONS : AGENT_STATIONS;
    const hangouts = this.isPortrait ? P_HANGOUTS : HANGOUTS;
    this.agents.forEach((a, i) => {
      const actor = this.actors.get(a.id);
      if (!actor) return;
      const desk = stations[a.id];
      const spot = !this.runningIds.has(a.id) && i % 2 === 1 ? hangouts[i % hangouts.length] : null;
      const pos = spot || desk;
      if (pos) {
        actor.x = pos.x;
        actor.y = pos.y;
        actor.room = pos.room;
        actor.targetRoom = pos.room;
        actor.facing = pos.facing;
        actor.finalFacing = pos.facing;
        actor.path = [];
        actor.activity = spot ? spot.activity : null;
      }
    });
  }

  focusRoom(roomId) {
    const rooms = this.isPortrait ? P_ROOMS : ROOMS;
    const r = rooms[roomId];
    if (!r) {
      this.resetZoom();
      return;
    }
    const { w: worldW, h: worldH } = this.getDims();
    let zoom;
    let cw = worldW;
    let ch = worldH;

    if (this.isPortrait) {
      // Mobile Portrait: zoom so the clicked room fills 100% of screen width AND crop viewport height to the exact room
      const pad = 14;
      zoom = Math.min(worldW / (r.w + pad * 2), 2.8);
      cw = worldW;
      ch = Math.max(220, Math.min(520, Math.round((r.h + pad * 2) * zoom)));
      this.setCanvasViewport(cw, ch, true);
    } else {
      const pad = 18;
      const fitZoom = Math.min(worldW / (r.w + pad * 2), worldH / (r.h + pad * 2));
      zoom = Math.max(1.5, Math.min(fitZoom, 3.0));
      this.setCanvasViewport(worldW, worldH, false);
    }

    const viewW = cw / zoom;
    const viewH = ch / zoom;
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const tx = Math.max(0, Math.min(worldW - viewW, cx - viewW / 2));
    const ty = Math.max(0, Math.min(worldH - viewH, cy - viewH / 2));

    this.focusedRoomId = roomId;
    this.targetCamera = { zoom, x: tx, y: ty };

    if (this.isPortrait) {
      // Snap cleanly on portrait viewport resize so there is zero jump, and keep the zoomed room centered in view
      this.camera = { zoom, x: tx, y: ty };
      this.canvas?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    if (this.onZoomChange) this.onZoomChange(roomId, r.label);
  }

  resetZoom() {
    this.focusedRoomId = null;
    const { w, h } = this.getDims();
    this.setCanvasViewport(w, h, false);
    this.targetCamera = { x: 0, y: 0, zoom: 1 };
    if (this.isPortrait) {
      this.camera = { x: 0, y: 0, zoom: 1 };
    }
    if (this.onZoomChange) this.onZoomChange(null, null);
  }

  findRoomAt(mx, my) {
    const rooms = this.isPortrait ? P_ROOMS : ROOMS;
    for (const [id, r] of Object.entries(rooms)) {
      if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) {
        return id;
      }
    }
    return null;
  }

  /**
   * Called when a user connects a new MCP platform:
   * HR hires the newly unlocked agents and keeps them at the HR Desk for 30 seconds
   * before they walk through the doors to their workstations!
   */
  onboardNewAgents(agentIds = [], durationMs = 30000) {
    if (!agentIds.length) return;
    const until = performance.now() + durationMs;
    const hrSpot = this.isPortrait ? { x: 172, y: 146 } : { x: 892, y: 154 };
    this.hr.bubble = `Hiring (${agentIds.length})`;

    agentIds.forEach((id, idx) => {
      this.onboardingUntil.set(id, until);
      const offsetX = (idx % 2 === 0 ? -24 : 24) + (idx > 1 ? 14 : 0);
      const startX = hrSpot.x + offsetX;
      const startY = hrSpot.y + 16;
      const existing = this.actors.get(id);
      if (existing) {
        existing.x = startX;
        existing.y = startY;
        existing.room = 'executive';
        existing.targetRoom = 'executive';
        existing.path = [];
        existing.facing = -Math.PI / 2;
        existing.activity = 'HR Onboarding';
      } else {
        this.actors.set(id, {
          x: startX,
          y: startY,
          room: 'executive',
          targetRoom: 'executive',
          path: [],
          facing: -Math.PI / 2,
          finalFacing: -Math.PI / 2,
          activity: 'HR Onboarding',
          nextWander: until + 6000,
          phase: idx * 0.9
        });
      }
    });
  }

  bindEvents() {
    // Exact 1:1 coordinate mapping accounting for both active canvas viewport AND room zoom camera
    const getPos = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const { w, h } = this.getCanvasDims();
      const scale = Math.min(rect.width / w, rect.height / h);
      const drawW = w * scale;
      const drawH = h * scale;
      const offsetX = (rect.width - drawW) / 2;
      const offsetY = (rect.height - drawH) / 2;
      const canvasX = (e.clientX - rect.left - offsetX) / scale;
      const canvasY = (e.clientY - rect.top - offsetY) / scale;
      return {
        x: canvasX / this.camera.zoom + this.camera.x,
        y: canvasY / this.camera.zoom + this.camera.y
      };
    };

    this.canvas.addEventListener('mousemove', (e) => {
      const p = getPos(e);
      const hit = this.hitTest(p.x, p.y);
      const roomHit = !hit ? this.findRoomAt(p.x, p.y) : null;
      this.hoveredId = hit;
      this.canvas.style.cursor = hit || roomHit ? 'pointer' : 'default';
    });

    this.canvas.addEventListener('mouseleave', () => {
      this.hoveredId = null;
      this.canvas.style.cursor = 'default';
    });

    this.canvas.addEventListener('click', (e) => {
      const p = getPos(e);
      const hit = this.hitTest(p.x, p.y);
      if (hit) {
        if (this.onSelectAgent) this.onSelectAgent(hit);
        return;
      }
      // Clicked empty space: close any open inspector and zoom into the clicked room (or zoom out if clicking corridor)
      if (this.onSelectAgent) this.onSelectAgent(null);
      const roomHit = this.findRoomAt(p.x, p.y);
      if (roomHit && roomHit !== this.focusedRoomId) {
        this.focusRoom(roomHit);
      } else if (!roomHit && this.focusedRoomId) {
        this.resetZoom();
      }
    });
  }

  hitTest(mx, my) {
    const candidates = [
      { id: 'boss', x: this.boss.x, y: this.boss.y },
      { id: 'manager', x: this.manager.x, y: this.manager.y },
      { id: 'hr', x: this.hr.x, y: this.hr.y },
      { id: 'janitor', x: this.janitor.x, y: this.janitor.y },
      { id: 'rover', x: this.rover.x, y: this.rover.y }
    ];
    for (const a of this.agents) {
      const actor = this.actors.get(a.id);
      if (actor) candidates.push({ id: a.id, x: actor.x, y: actor.y });
    }

    // Tighter hit radius in full-office mobile view so tapping a room doesn't accidentally hit an agent; generous when zoomed in
    let bestId = null;
    let bestDist = this.isPortrait
      ? (this.focusedRoomId ? 30 / Math.max(1, this.camera.zoom * 0.72) : 20)
      : 30 / Math.max(1, this.camera.zoom * 0.72);
    for (const c of candidates) {
      const d = Math.hypot(mx - c.x, my - c.y);
      if (d < bestDist) {
        bestDist = d;
        bestId = c.id;
      }
    }
    return bestId;
  }

  getRoomLabel(roomId) {
    const rooms = this.isPortrait ? P_ROOMS : ROOMS;
    return rooms[roomId]?.label || 'CENTRAL CORRIDOR';
  }

  setBossBubble(text) {
    this.manager.bubble = text;
  }

  setAgentBubble(agentId, text, durationMs = 6000) {
    this.bubbles.set(agentId, text);
    if (this.bubbleTimers.has(agentId)) clearTimeout(this.bubbleTimers.get(agentId));
    if (durationMs < 90000) {
      this.bubbleTimers.set(agentId, setTimeout(() => this.bubbles.delete(agentId), durationMs));
    }
  }

  /**
   * Called whenever the user gives an instruction or sets a meeting:
   * Boss, AI Manager, and all active bots walk through doors into the Meeting Room
   * for 30 seconds before returning to their workstations!
   */
  callTeamMeeting(topic = 'New Instruction', durationMs = 30000) {
    this.meetingTopic = String(topic || 'Team Sync').slice(0, 22);
    this.meetingUntil = performance.now() + durationMs;
    this.boss.bubble = `Meeting: ${this.meetingTopic}`;
    this.manager.bubble = 'Facilitating Sync';

    // Boss takes the head of the Meeting Room table; AI Manager stands beside
    if (this.isPortrait) {
      this.sendActorTo(this.boss, 'meeting', 306, 104, 0);
      this.sendActorTo(this.manager, 'meeting', 562, 104, Math.PI);
    } else {
      this.sendActorTo(this.boss, 'meeting', 332, 120, 0);
      this.sendActorTo(this.manager, 'meeting', 606, 120, Math.PI);
    }

    // Send all active bots to the 10 conference seats around the Meeting Room table
    const seats = this.isPortrait ? P_MEETING_SEATS : MEETING_SEATS;
    this.agents.forEach((a, idx) => {
      if (!a.is_enabled) return;
      const actor = this.actors.get(a.id);
      if (!actor) return;
      const seat = seats[idx % seats.length];
      this.sendActorTo(actor, 'meeting', seat.x, seat.y, seat.facing);
      this.setAgentBubble(a.id, 'In Meeting', durationMs);
    });
  }

  sendActorTo(actor, destRoom, destX, destY, finalFacing = -Math.PI / 2) {
    actor.path = buildDoorPath(actor.room, destRoom, destX, destY, this.isPortrait);
    actor.targetRoom = destRoom;
    actor.finalFacing = finalFacing;
  }

  render(agents, runningSet) {
    this.agents = agents || [];
    this.runningIds = new Set(runningSet);

    const now = performance.now();
    const stations = this.isPortrait ? P_AGENT_STATIONS : AGENT_STATIONS;
    const hangouts = this.isPortrait ? P_HANGOUTS : HANGOUTS;
    this.agents.forEach((a, i) => {
      const desk = stations[a.id] || { room: 'workstation', x: 200 + i * 30, y: 340, facing: -Math.PI / 2 };
      if (!this.actors.has(a.id)) {
        const startAtHangout = !this.runningIds.has(a.id) && i % 2 === 1;
        const spot = startAtHangout ? hangouts[i % hangouts.length] : null;
        this.actors.set(a.id, {
          x: spot ? spot.x : desk.x,
          y: spot ? spot.y : desk.y,
          room: spot ? spot.room : desk.room,
          targetRoom: spot ? spot.room : desk.room,
          path: [],
          facing: spot ? spot.facing : desk.facing,
          finalFacing: spot ? spot.facing : desk.facing,
          activity: spot ? spot.activity : null,
          nextWander: now + 4500 + Math.random() * 7000,
          phase: i * 0.9
        });
      }
      if (this.runningIds.has(a.id) && now > this.meetingUntil) {
        const actor = this.actors.get(a.id);
        actor.activity = null;
        if (actor.targetRoom !== desk.room || Math.hypot(actor.x - desk.x, actor.y - desk.y) > 8) {
          this.sendActorTo(actor, desk.room, desk.x, desk.y, desk.facing);
        }
      }
    });
  }

  // --- Upright Native Portrait Floor Plan (Mobile Portrait View: 620 x 980) ---
  drawPortraitFloorPlan(ctx, t) {
    ctx.fillStyle = '#12141a';
    ctx.fillRect(0, 0, PW, PH);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.026)';
    ctx.lineWidth = 1;
    for (let x = 0; x < PW; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, PH); ctx.stroke(); }
    for (let y = 0; y < PH; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(PW, y); ctx.stroke(); }

    // Corridor guide lanes
    ctx.fillStyle = 'rgba(56, 232, 255, 0.045)';
    ctx.fillRect(90, 196, 440, 6);
    ctx.fillRect(307, 196, 6, 616);
    ctx.fillRect(110, 636, 400, 6);
    ctx.fillRect(140, 805, 370, 6);

    for (const r of Object.values(P_ROOMS)) {
      this.drawRoomWithDoor(ctx, r);
    }

    // 1. BOSS SUITE (Top-Left)
    ctx.fillStyle = '#252938';
    ctx.fillRect(54, 56, 154, 96);
    this.drawWoodFurniture(ctx, 76, 76, 110, 38, true);
    this.drawLaptop(ctx, 122, 86);
    this.drawWarmLight(ctx, 90, 86, 26);
    this.drawChair(ctx, 131, 66);
    this.drawChair(ctx, 104, 138);
    this.drawChair(ctx, 158, 138);
    this.drawPlant(ctx, 36, 36);

    // 2. MEETING ROOM (Top-Right)
    const inMeeting = performance.now() < this.meetingUntil;
    if (inMeeting) {
      ctx.fillStyle = 'rgba(167, 139, 250, 0.08)';
      ctx.fillRect(266, 18, 336, 164);
      const secsLeft = Math.max(1, Math.ceil((this.meetingUntil - performance.now()) / 1000));
      this.drawTag(ctx, 434, 44, `TEAM MEETING · ${secsLeft}s`, '#ec4899');
    }
    this.drawWoodFurniture(ctx, 336, 80, 196, 48, true);
    ctx.fillStyle = '#111827';
    ctx.fillRect(396, 98, 76, 10);
    ctx.fillStyle = inMeeting ? '#ec4899' : '#38e8ff';
    ctx.fillRect(428, 101, 12, 4);
    for (const s of P_MEETING_SEATS) this.drawChair(ctx, s.x, s.y);
    this.drawPlant(ctx, 286, 36);
    this.drawPlant(ctx, 582, 36);

    // 3. CONTENT & VIDEO STUDIO (Row 2)
    const pws = [
      { x: 86,  y: 236, id: 'anim2d' },
      { x: 386, y: 236, id: 'affil' },
      { x: 86,  y: 306, id: 'gta6' },
      { x: 386, y: 306, id: 'fbpage' }
    ];
    for (const d of pws) {
      this.drawWoodFurniture(ctx, d.x, d.y, 128, 30, true);
      const run = this.runningIds.has(d.id);
      this.drawMonitor(ctx, d.x + 20, d.y + 4, 36, 11, run ? '#fbbf24' : '#38bdf8');
      this.drawMonitor(ctx, d.x + 66, d.y + 4, 36, 11, run ? '#fbbf24' : '#a78bfa');
      this.drawChair(ctx, d.x + 64, d.y + 38);
    }
    this.drawCeilingFan(ctx, 310, 304, t);
    this.drawPlant(ctx, 40, 240);
    this.drawPlant(ctx, 580, 358);

    // 4. COMMAND CENTER (Row 3)
    this.drawDropShadow(ctx, 84, 426, 452, 56);
    ctx.fillStyle = '#061020';
    ctx.fillRect(84, 424, 452, 56);
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.7)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(84, 424, 452, 56);
    for (let b = 0; b < 7; b++) {
      const bh = 8 + Math.abs(Math.sin(t * 2.2 + b * 0.9)) * 20;
      ctx.fillStyle = b % 2 ? '#38e8ff' : '#a78bfa';
      ctx.fillRect(98 + b * 10, 464 - bh, 6, bh);
    }
    const mx = 190, my = 430, mw = 230, mh = 44;
    ctx.fillStyle = 'rgba(14, 30, 56, 0.75)';
    ctx.fillRect(mx, my, mw, mh);
    const sweepX = mx + ((t * 52) % mw);
    ctx.fillStyle = 'rgba(56, 232, 255, 0.32)';
    ctx.fillRect(Math.max(mx, sweepX - 18), my, Math.min(18, sweepX - mx), mh);
    const gx = 486, gy = 452;
    ctx.strokeStyle = 'rgba(148,163,184,0.22)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(gx, gy, 14, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ec4899';
    ctx.beginPath(); ctx.arc(gx, gy, 14, t * 1.4, t * 1.4 + Math.PI * 1.35); ctx.stroke();

    const drawPConsole = (cy, active) => {
      ctx.fillStyle = '#252a36';
      ctx.fillRect(136, cy, 348, 28);
      ctx.strokeStyle = '#3f4759';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(136, cy, 348, 28);
      for (let m = 0; m < 6; m++) this.drawMonitor(ctx, 148 + m * 54, cy + 4, 42, 10, active ? '#fbbf24' : '#38bdf8');
    };
    drawPConsole(492, this.runningIds.has('tiktok') || this.runningIds.has('fbreels') || this.runningIds.has('discord'));
    drawPConsole(560, this.runningIds.has('email') || this.runningIds.has('gcal'));
    this.drawChair(ctx, 185, 526); this.drawChair(ctx, 310, 526); this.drawChair(ctx, 435, 526);
    this.drawChair(ctx, 240, 594); this.drawChair(ctx, 380, 594);
    this.drawServerRack(ctx, 32, 434, t);
    this.drawServerRack(ctx, 548, 534, t + 1.1);

    // 5. WATCHING ROOM (Row 4 Left)
    const movieHue = (t * 32 + 190) % 360;
    ctx.fillStyle = '#0a0f1e';
    ctx.fillRect(74, 672, 164, 12);
    ctx.fillStyle = `hsla(${movieHue}, 75%, 62%, 0.8)`;
    ctx.fillRect(78, 675, 156, 6);
    for (let col = 0; col < 3; col++) this.drawChair(ctx, 86 + col * 70, 730);

    // 6. GAMING ROOM (Row 4 Right)
    ctx.fillStyle = '#282236';
    ctx.fillRect(344, 684, 234, 96);
    ctx.fillStyle = '#2d2842';
    ctx.beginPath(); ctx.roundRect(364, 692, 194, 26, 6); ctx.fill();
    ctx.strokeStyle = '#ec4899'; ctx.lineWidth = 1; ctx.stroke();
    const tvHue = (t * 75) % 360;
    ctx.fillStyle = '#090b16';
    ctx.fillRect(386, 774, 150, 10);
    ctx.fillStyle = `hsla(${tvHue}, 85%, 62%, 0.82)`;
    ctx.fillRect(390, 776, 142, 6);

    // 7. DINING & PANTRY (Row 5 Left)
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(30, 840, 30, 44);
    ctx.fillStyle = '#2e3342';
    ctx.fillRect(70, 840, 250, 26);
    this.drawWoodFurniture(ctx, 84, 892, 224, 30, true);
    for (let s = 0; s < 4; s++) {
      ctx.fillStyle = '#5c3a21';
      ctx.beginPath(); ctx.arc(110 + s * 60, 932, 8, 0, Math.PI * 2); ctx.fill();
    }

    // 8. SERVER & COMMS (Row 5 Right)
    this.drawServerRack(ctx, 542, 840, t + 2.0);
    this.drawWoodFurniture(ctx, 404, 886, 108, 28, true);
    this.drawMonitor(ctx, 418, 890, 32, 10, this.runningIds.has('messenger') ? '#fbbf24' : '#c084fc');
    this.drawMonitor(ctx, 460, 890, 32, 10, this.runningIds.has('messenger') ? '#fbbf24' : '#38e8ff');
    this.drawChair(ctx, 458, 924);

    // Clean floor sparkles
    this.cleanSparkles = this.cleanSparkles.filter((sp) => performance.now() - sp.born < 1800);
    for (const sp of this.cleanSparkles) {
      const a = 1 - (performance.now() - sp.born) / 1800;
      ctx.fillStyle = `rgba(125, 249, 255, ${(a * 0.7).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(sp.x, sp.y, 2.2 * a, 0, Math.PI * 2); ctx.fill();
    }
  }

  // --- Realistic Architectural Drawing ---
  drawFloorPlan(ctx, t) {
    ctx.fillStyle = '#12141a';
    ctx.fillRect(0, 0, W, H);

    // Subtle stone floor grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.026)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    // Subtle glowing corridor guide lanes
    ctx.fillStyle = 'rgba(56, 232, 255, 0.045)';
    ctx.fillRect(100, 229, 860, 6);
    ctx.fillRect(521, 229, 6, 392);
    ctx.fillRect(120, 475, 404, 6);

    for (const r of Object.values(ROOMS)) {
      this.drawRoomWithDoor(ctx, r);
    }

    // 1. WATCHING ROOM (Top-Left Cinema Theater with live movie screen & 8 theater seats)
    const movieHue = (t * 32 + 190) % 360;
    ctx.fillStyle = '#0a0f1e';
    ctx.fillRect(62, 30, 142, 14);
    ctx.fillStyle = `hsla(${movieHue}, 75%, 62%, 0.8)`;
    ctx.fillRect(66, 33, 134, 8);
    ctx.fillStyle = '#334155';
    ctx.fillRect(126, 56, 14, 14);
    const projGrad = ctx.createLinearGradient(133, 62, 133, 38);
    projGrad.addColorStop(0, `hsla(${movieHue}, 80%, 65%, 0.25)`);
    projGrad.addColorStop(1, 'rgba(147, 197, 253, 0.02)');
    ctx.fillStyle = projGrad;
    ctx.beginPath(); ctx.moveTo(133, 60); ctx.lineTo(66, 44); ctx.lineTo(200, 44); ctx.closePath(); ctx.fill();
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 4; col++) this.drawChair(ctx, 64 + col * 44, 104 + row * 38);
    }

    // 2. MEETING ROOM (Highlights subtly during active 30s team huddle + live countdown!)
    const inMeeting = performance.now() < this.meetingUntil;
    if (inMeeting) {
      ctx.fillStyle = 'rgba(167, 139, 250, 0.08)';
      ctx.fillRect(288, 20, 364, 192);
      const secsLeft = Math.max(1, Math.ceil((this.meetingUntil - performance.now()) / 1000));
      this.drawTag(ctx, 470, 56, `TEAM MEETING · ${secsLeft}s`, '#ec4899');
    }
    ctx.fillStyle = '#090f1d';
    ctx.fillRect(422, 26, 94, 12);
    ctx.fillStyle = inMeeting ? '#ec4899' : '#38bdf8';
    ctx.fillRect(424, 36, 90, 2);
    // Live analog wall clock in Meeting Room
    this.drawWallClock(ctx, 566, 34, t);
    this.drawWoodFurniture(ctx, 336, 26, 64, 22);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.fillRect(344, 72, 252, 106);
    this.drawWoodFurniture(ctx, 366, 92, 208, 56, true);
    ctx.fillStyle = '#111827';
    ctx.fillRect(426, 114, 88, 12);
    ctx.fillStyle = inMeeting ? '#ec4899' : '#38e8ff';
    ctx.fillRect(464, 118, 12, 4);
    this.drawLaptop(ctx, 392, 100);
    this.drawLaptop(ctx, 514, 128);
    for (const s of MEETING_SEATS) this.drawChair(ctx, s.x, s.y);
    this.drawPlant(ctx, 308, 42);
    this.drawPlant(ctx, 632, 42);

    // 3. MANAGER SUITE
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

    // 4. CONTENT & VIDEO STUDIO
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
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(d.x + 42, d.y + 21, 34, 6);
      ctx.fillStyle = '#f472b6';
      ctx.beginPath(); ctx.arc(d.x + 114, d.y + 22, 3.5, 0, Math.PI * 2); ctx.fill();
      this.drawChair(ctx, d.x + 64, d.y + 42);
    }
    this.drawWoodFurniture(ctx, 90, 434, 162, 16);
    this.drawPlant(ctx, 86, 276);
    this.drawPlant(ctx, 468, 436);
    this.drawCeilingFan(ctx, 278, 355, t);

    // 5. HYPER-REALISTIC COMMAND CENTER (Live Moving Analytics, Radar Sweep & Data Arcs!)
    this.drawCommandCenterAnalytics(ctx, t);

    // 6. GAMING ROOM (Bottom-Left — Dedicated Console & Esports Setup!)
    ctx.fillStyle = '#282236';
    ctx.fillRect(42, 562, 152, 82);
    this.drawDropShadow(ctx, 54, 524, 126, 30);
    ctx.fillStyle = '#2d2842';
    ctx.beginPath(); ctx.roundRect(54, 520, 126, 30, 6); ctx.fill();
    ctx.strokeStyle = '#ec4899'; ctx.lineWidth = 1; ctx.stroke();
    this.drawWoodFurniture(ctx, 76, 574, 82, 24, true);
    ctx.fillStyle = '#38e8ff'; ctx.fillRect(88, 582, 10, 6);
    ctx.fillStyle = '#f472b6'; ctx.fillRect(112, 582, 10, 6);
    ctx.fillStyle = '#a78bfa'; ctx.fillRect(136, 582, 10, 6);
    ctx.fillStyle = '#090b16';
    ctx.fillRect(54, 642, 126, 12);
    const tvHue = (t * 75) % 360;
    ctx.fillStyle = `hsla(${tvHue}, 85%, 62%, 0.82)`;
    ctx.fillRect(58, 644, 118, 6);
    const tvGlow = ctx.createLinearGradient(117, 642, 117, 600);
    tvGlow.addColorStop(0, `hsla(${tvHue}, 85%, 60%, 0.28)`);
    tvGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = tvGlow;
    ctx.fillRect(54, 600, 126, 42);
    this.drawPlant(ctx, 206, 522);

    // 7. DINING & PANTRY (Bottom-Center — Fridge, Espresso Bar, Long Dining Table with 4 Seats & Plates!)
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(268, 512, 34, 48);
    ctx.fillStyle = '#fde047'; ctx.fillRect(276, 524, 6, 6);
    ctx.fillStyle = '#f472b6'; ctx.fillRect(286, 530, 6, 6);
    ctx.fillStyle = '#2e3342';
    ctx.fillRect(310, 512, 178, 30);
    ctx.fillStyle = '#0f172a'; ctx.fillRect(322, 516, 22, 20);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.2;
    const steamY = (t * 14) % 10;
    ctx.beginPath(); ctx.moveTo(333, 514 - steamY); ctx.lineTo(335, 509 - steamY); ctx.stroke();
    ctx.fillStyle = '#1e293b'; ctx.fillRect(358, 516, 32, 18);
    ctx.fillStyle = '#64748b'; ctx.fillRect(408, 518, 30, 16);
    this.drawWoodFurniture(ctx, 294, 582, 166, 38, true);
    for (let s = 0; s < 4; s++) {
      const sx = 316 + s * 40;
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.arc(sx, 602, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = s % 2 === 0 ? '#34d399' : '#fb923c';
      ctx.beginPath(); ctx.arc(sx, 602, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5c3a21';
      ctx.beginPath(); ctx.arc(sx, 636, 8.5, 0, Math.PI * 2); ctx.fill();
    }

    // 8. SERVER & COMMS ROOM
    this.drawServerRack(ctx, 1028, 584, t + 2.0);
    this.drawWoodFurniture(ctx, 874, 594, 104, 30, true);
    this.drawMonitor(ctx, 888, 598, 30, 10, this.runningIds.has('messenger') ? '#fbbf24' : '#c084fc');
    this.drawMonitor(ctx, 926, 598, 30, 10, this.runningIds.has('messenger') ? '#fbbf24' : '#38e8ff');
    this.drawChair(ctx, 924, 634);

    // Subtle warm sconce glows
    this.drawWarmLight(ctx, 316, 28, 28);
    this.drawWarmLight(ctx, 740, 28, 28);
    this.drawWarmLight(ctx, 948, 28, 28);
    this.drawWarmLight(ctx, 554, 290, 26);

    // Clean floor sparkles left by the Janitor
    this.cleanSparkles = this.cleanSparkles.filter((sp) => performance.now() - sp.born < 1800);
    for (const sp of this.cleanSparkles) {
      const a = 1 - (performance.now() - sp.born) / 1800;
      ctx.fillStyle = `rgba(125, 249, 255, ${(a * 0.7).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(sp.x, sp.y, 2.2 * a, 0, Math.PI * 2); ctx.fill();
    }
  }

  /**
   * Command Center with realistic live moving analytics:
   * - Rotating radar sweep over World Map
   * - Moving glowing data-packet arcs between hubs
   * - Real-time scrolling telemetry waveform
   * - Animated bar chart & rotating KPI ring
   * - Rotating holographic floor emitter
   */
  drawCommandCenterAnalytics(ctx, t) {
    // Rotating subtle holo floor telemetry ring in Command Center
    ctx.save();
    ctx.translate(796, 434);
    ctx.rotate(t * 0.25);
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([8, 8]);
    ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    // Giant Panoramic Wall Display (3 Live Panels)
    this.drawDropShadow(ctx, 636, 266, 390, 76);
    ctx.fillStyle = '#061020';
    ctx.fillRect(636, 264, 390, 76);
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.7)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(636, 264, 390, 76);

    // Panel 1 (Left): Live Animated Bar Chart + Scrolling Waveform
    for (let b = 0; b < 6; b++) {
      const h = 8 + Math.abs(Math.sin(t * 2.2 + b * 0.9)) * 22;
      ctx.fillStyle = b % 2 ? '#38e8ff' : '#a78bfa';
      ctx.fillRect(648 + b * 9, 304 - h, 5, h);
    }
    // Scrolling ECG/network throughput waveform
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let px = 0; px < 64; px += 3) {
      const wy = 324 + Math.sin(px * 0.35 - t * 6) * 5 * Math.cos(px * 0.12 + t);
      if (px === 0) ctx.moveTo(646 + px, wy);
      else ctx.lineTo(646 + px, wy);
    }
    ctx.stroke();

    // Panel 2 (Center): Tactical World Map + Radar Sweep + Moving Data Arcs
    const mx = 724, my = 270, mw = 198, mh = 64;
    ctx.fillStyle = 'rgba(14, 30, 56, 0.75)';
    ctx.fillRect(mx, my, mw, mh);

    // Map continents
    ctx.fillStyle = 'rgba(56, 232, 255, 0.32)';
    ctx.beginPath();
    ctx.ellipse(mx + 42, my + 28, 24, 13, -0.2, 0, Math.PI * 2);
    ctx.ellipse(mx + 102, my + 26, 22, 15, 0.1, 0, Math.PI * 2);
    ctx.ellipse(mx + 158, my + 30, 26, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Moving Radar Sweep Bar across the World Map
    const sweepX = mx + ((t * 52) % mw);
    const sweepG = ctx.createLinearGradient(sweepX - 24, my, sweepX, my);
    sweepG.addColorStop(0, 'rgba(56, 232, 255, 0)');
    sweepG.addColorStop(1, 'rgba(56, 232, 255, 0.38)');
    ctx.fillStyle = sweepG;
    ctx.fillRect(Math.max(mx, sweepX - 24), my, Math.min(24, sweepX - mx), mh);

    // Moving glowing data packets arcing between continents
    const routes = [
      { x1: mx + 44, y1: my + 26, x2: mx + 104, y2: my + 24, c: '#34d399', sp: 0.55 },
      { x1: mx + 104, y1: my + 24, x2: mx + 160, y2: my + 32, c: '#ec4899', sp: 0.42 },
      { x1: mx + 160, y1: my + 32, x2: mx + 44, y2: my + 30, c: '#fbbf24', sp: 0.35 }
    ];
    for (const rt of routes) {
      const p = (t * rt.sp) % 1;
      const cx = (rt.x1 + rt.x2) / 2;
      const cy = Math.min(rt.y1, rt.y2) - 16;
      const bx = (1 - p) * (1 - p) * rt.x1 + 2 * (1 - p) * p * cx + p * p * rt.x2;
      const by = (1 - p) * (1 - p) * rt.y1 + 2 * (1 - p) * p * cy + p * p * rt.y2;

      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(rt.x1, rt.y1); ctx.quadraticCurveTo(cx, cy, rt.x2, rt.y2); ctx.stroke();

      ctx.fillStyle = rt.c;
      ctx.beginPath(); ctx.arc(bx, by, 2.4, 0, Math.PI * 2); ctx.fill();
    }

    // Panel 3 (Right): Rotating KPI Donut Gauge + Live Telemetry Text
    const gx = 968, gy = 296;
    ctx.strokeStyle = 'rgba(148,163,184,0.2)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(gx, gy, 16, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ec4899';
    ctx.beginPath(); ctx.arc(gx, gy, 16, t * 1.4, t * 1.4 + Math.PI * 1.35); ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 8px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LIVE', gx, gy);

    ctx.fillStyle = '#34d399';
    ctx.font = '600 7.5px "Inter", sans-serif';
    ctx.fillText(`${98 + Math.floor(Math.sin(t) * 1.5)}% OPS`, gx, gy + 28);

    // Two Tactical Consoles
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
  }

  drawWallClock(ctx, cx, cy, t) {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1; ctx.stroke();
    ctx.strokeStyle = '#38e8ff';
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(t * 0.5) * 5, cy + Math.sin(t * 0.5) * 5); ctx.stroke();
  }

  drawCeilingFan(ctx, cx, cy, t) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(14, 0); ctx.stroke();
    }
    ctx.restore();
  }

  drawRoomWithDoor(ctx, r) {
    ctx.fillStyle = r.floor;
    ctx.fillRect(r.x, r.y, r.w, r.h);

    ctx.strokeStyle = r.accent;
    ctx.lineWidth = 2.2;
    const halfD = r.doorW / 2;
    const seg = (x1, y1, x2, y2) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };

    if (r.doorSide === 'top') {
      seg(r.x, r.y, r.doorPos - halfD, r.y);
      seg(r.doorPos + halfD, r.y, r.x + r.w, r.y);
      this.drawDoorLeaf(ctx, r.doorPos - halfD, r.y, r.doorW, 'down');
    } else seg(r.x, r.y, r.x + r.w, r.y);

    if (r.doorSide === 'bottom') {
      seg(r.x, r.y + r.h, r.doorPos - halfD, r.y + r.h);
      seg(r.doorPos + halfD, r.y + r.h, r.x + r.w, r.y + r.h);
      this.drawDoorLeaf(ctx, r.doorPos - halfD, r.y + r.h, r.doorW, 'up');
    } else seg(r.x, r.y + r.h, r.x + r.w, r.y + r.h);

    if (r.doorSide === 'left') {
      seg(r.x, r.y, r.x, r.doorPos - halfD);
      seg(r.x, r.doorPos + halfD, r.x, r.y + r.h);
      this.drawDoorLeaf(ctx, r.x, r.doorPos - halfD, r.doorW, 'right');
    } else seg(r.x, r.y, r.x, r.y + r.h);

    if (r.doorSide === 'right') {
      seg(r.x + r.w, r.y, r.x + r.w, r.doorPos - halfD);
      seg(r.x + r.w, r.doorPos + halfD, r.x + r.w, r.y + r.h);
      this.drawDoorLeaf(ctx, r.x + r.w, r.doorPos - halfD, r.doorW, 'left');
    } else seg(r.x + r.w, r.y, r.x + r.w, r.y + r.h);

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
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    if (swingDir === 'up') {
      ctx.arc(hx, hy, w * 0.72, -Math.PI / 2, 0); ctx.stroke();
      ctx.setLineDash([]); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx, hy - w * 0.72); ctx.stroke();
    } else if (swingDir === 'down') {
      ctx.arc(hx, hy, w * 0.72, 0, Math.PI / 2); ctx.stroke();
      ctx.setLineDash([]); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx, hy + w * 0.72); ctx.stroke();
    } else if (swingDir === 'right') {
      ctx.arc(hx, hy, w * 0.72, 0, Math.PI / 2); ctx.stroke();
      ctx.setLineDash([]); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + w * 0.72, hy); ctx.stroke();
    } else if (swingDir === 'left') {
      ctx.arc(hx, hy, w * 0.72, Math.PI / 2, Math.PI); ctx.stroke();
      ctx.setLineDash([]); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2;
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
  }

  drawLaptop(ctx, x, y) {
    ctx.fillStyle = '#94a3b8'; ctx.fillRect(x, y, 16, 11);
    ctx.fillStyle = '#0f172a'; ctx.fillRect(x + 1.5, y + 1.5, 13, 8);
  }

  drawMonitor(ctx, x, y, w, h, glowColor) {
    ctx.fillStyle = '#090d16'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = glowColor; ctx.globalAlpha = 0.3; ctx.fillRect(x + 1.5, y + 1.5, w - 3, h - 3);
    ctx.globalAlpha = 1; ctx.strokeStyle = glowColor; ctx.lineWidth = 1; ctx.strokeRect(x, y, w, h);
  }

  drawChair(ctx, cx, cy) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.arc(cx + 1, cy + 2, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#151822';
    ctx.beginPath(); ctx.roundRect(cx - 9, cy - 8, 18, 16, 5); ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1; ctx.stroke();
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
    ctx.fillStyle = '#0e121c'; ctx.fillRect(x, y, 42, 66);
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.3; ctx.strokeRect(x, y, 42, 66);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = '#1b2436'; ctx.fillRect(x + 5, y + 6 + i * 11.5, 32, 8);
      ctx.fillStyle = Math.sin(t * 3.5 + i * 1.3) > 0 ? '#38e8ff' : '#34d399';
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
    ctx.fillStyle = 'rgba(11, 13, 22, 0.92)';
    ctx.beginPath(); ctx.roundRect(x - tw / 2, y - 8, tw, 16, 8); ctx.fill();
    ctx.strokeStyle = borderColor; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  drawPerson(ctx, { x, y, facing, walking, phase, look, label, tagText, tagColor, isOff = false, isHighlight = false, extra = null }, t) {
    const stride = walking ? Math.sin(t * 10 + phase) * 3.2 : 0;

    ctx.save();
    if (isOff) ctx.globalAlpha = 0.45;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath(); ctx.ellipse(x + 1, y + 3, 12, 9, 0, 0, Math.PI * 2); ctx.fill();

    if (isHighlight) {
      ctx.strokeStyle = tagColor || '#ec4899';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(x, y, 16, 0, Math.PI * 2); ctx.stroke();
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(facing + Math.PI / 2);

    // Optional Janitor push-broom/mop ahead of hands
    if (extra === 'mop') {
      const sweep = Math.sin(t * 7) * 5;
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(sweep, -16); ctx.stroke();
      ctx.fillStyle = '#38e8ff';
      ctx.fillRect(sweep - 7, -18, 14, 4);
    }

    // Arms
    ctx.fillStyle = look.jacket;
    ctx.beginPath();
    ctx.roundRect(-12, -3 + stride, 5, 9, 2.5);
    ctx.roundRect(7, -3 - stride, 5, 9, 2.5);
    ctx.fill();

    // Tailored blazer/uniform shoulders
    ctx.fillStyle = look.jacket;
    ctx.beginPath(); ctx.ellipse(0, 1, 10.5, 6.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 0.9; ctx.stroke();

    // Subtle neural collar accent
    ctx.strokeStyle = look.accent;
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(0, -1, 5.5, 0.25, Math.PI - 0.25); ctx.stroke();

    // Natural head & hair
    ctx.fillStyle = look.skin;
    ctx.beginPath(); ctx.arc(0, -1.5, 6.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = look.hair;
    ctx.beginPath(); ctx.arc(0, 0.4, 6.4, -Math.PI * 0.15, Math.PI * 1.15); ctx.fill();

    ctx.restore();
    ctx.restore();

    if (tagText) this.drawTag(ctx, x, y - 22, tagText, tagColor || look.accent);

    ctx.font = '500 9px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = isHighlight ? '#ffffff' : '#cbd5e1';
    ctx.fillText(label, x, y + 13);
  }

  drawCoffeeRover(ctx, t) {
    const r = this.rover;
    if (this.hoveredId === 'rover') {
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(r.x, r.y, 16, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(r.facing);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(1, 2, 11, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.roundRect(-9, -7, 18, 14, 5); ctx.fill();
    ctx.strokeStyle = '#f472b6'; ctx.lineWidth = 1.2; ctx.stroke();
    // Two little espresso cups on the tray
    ctx.fillStyle = '#fde68a';
    ctx.beginPath(); ctx.arc(-2, -2, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(3, 2, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    ctx.font = '500 8px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f9a8d4';
    ctx.fillText('Coffee Rover', r.x, r.y + 12);
    void t;
  }

  stepPath(actor, speed) {
    if (!actor.path.length) return false;
    const nextPt = actor.path[0];
    const dx = nextPt.x - actor.x;
    const dy = nextPt.y - actor.y;
    const dist = Math.hypot(dx, dy);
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
    return true;
  }

  loop(now) {
    requestAnimationFrame(this.loop);
    if (!this.ctx) return;

    const t = now * 0.001;
    const ctx = this.ctx;
    const inMeeting = now < this.meetingUntil;

    // 0. Update Boss (primarily in Boss Suite, occasionally checks Command Center)
    if (!this.stepPath(this.boss, inMeeting ? 2.4 : 0.95) && !inMeeting && now > this.boss.nextPatrol) {
      const bSpots = this.isPortrait
        ? [
            { room: 'executive', x: 131, y: 66, f: Math.PI / 2, b: 'In Command' },
            { room: 'command', x: 310, y: 486, f: -Math.PI / 2, b: 'Inspecting Ops' }
          ]
        : [
            { room: 'executive', x: 842, y: 68, f: Math.PI / 2, b: 'In Command' },
            { room: 'executive', x: 842, y: 68, f: Math.PI / 2, b: 'Reviewing Plans' },
            { room: 'command', x: 800, y: 342, f: -Math.PI / 2, b: 'Inspecting Ops' }
          ];
      const bp = bSpots[Math.floor(Math.random() * bSpots.length)];
      this.sendActorTo(this.boss, bp.room, bp.x, bp.y, bp.f);
      this.boss.bubble = bp.b;
      this.boss.nextPatrol = now + 15000;
    }

    // 1. Update AI Manager (actively facilitates all departments & tracks task completion)
    if (!this.stepPath(this.manager, inMeeting ? 2.4 : 1.05) && !inMeeting && now > this.manager.nextPatrol) {
      const activeRunCount = this.runningIds.size;
      const spots = this.isPortrait
        ? [
            { room: 'workstation', x: 310, y: 304, f: -Math.PI / 2, b: activeRunCount ? `Facilitating (${activeRunCount})` : 'Checking Studio' },
            { room: 'command', x: 310, y: 486, f: -Math.PI / 2, b: activeRunCount ? `Monitoring (${activeRunCount})` : 'Verifying Done' },
            { room: 'server', x: 458, y: 874, f: 0, b: 'Checking Comms' },
            { room: 'executive', x: 104, y: 138, f: -Math.PI / 2, b: 'Reporting to Boss' }
          ]
        : [
            { room: 'workstation', x: 274, y: 356, f: -Math.PI / 2, b: activeRunCount ? `Facilitating (${activeRunCount})` : 'Checking Studio' },
            { room: 'command', x: 752, y: 342, f: -Math.PI / 2, b: activeRunCount ? `Monitoring (${activeRunCount})` : 'Verifying Done' },
            { room: 'server', x: 868, y: 618, f: 0, b: 'Checking Comms' },
            { room: 'executive', x: 816, y: 148, f: -Math.PI / 2, b: 'Reporting to Boss' }
          ];
      const pick = spots[Math.floor(Math.random() * spots.length)];
      this.sendActorTo(this.manager, pick.room, pick.x, pick.y, pick.f);
      this.manager.bubble = pick.b;
      this.manager.nextPatrol = now + 9500;
    }

    // 2. Update Janitor (sweeps rooms & hallways cleanly through doors with scheduled duties!)
    const janitorMoving = this.stepPath(this.janitor, 0.9);
    if (janitorMoving && Math.random() < 0.08) {
      this.cleanSparkles.push({ x: this.janitor.x, y: this.janitor.y, born: now });
    }
    if (!janitorMoving && now > this.janitor.nextPatrol) {
      const stops = this.isPortrait
        ? [
            { room: 'pantry', x: 182, y: 874, duty: 'Wiping Dining & Pantry counters and restocking cups' },
            { room: 'lounge', x: 461, y: 748, duty: 'Tidying Gaming Room controllers & sweeping floor' },
            { room: 'briefing', x: 159, y: 760, duty: 'Dusting Watching Room theater seats & projector lens' },
            { room: 'meeting', x: 434, y: 156, duty: 'Polishing Meeting Room walnut table for next sync' },
            { room: 'command', x: 112, y: 550, duty: 'Sanitizing Command Center consoles & server vents' },
            { room: 'workstation', x: 310, y: 356, duty: 'Vacuuming Content & Video Studio editing bays' }
          ]
        : [
            { room: 'pantry', x: 374, y: 552, duty: 'Wiping Dining & Pantry counters and restocking cups' },
            { room: 'lounge', x: 148, y: 576, duty: 'Tidying Gaming Room controllers & sweeping floor' },
            { room: 'briefing', x: 132, y: 174, duty: 'Dusting Watching Room theater seats & projector lens' },
            { room: 'meeting', x: 470, y: 178, duty: 'Polishing Meeting Room walnut table for next sync' },
            { room: 'command', x: 618, y: 420, duty: 'Sanitizing Command Center consoles & server vents' },
            { room: 'workstation', x: 274, y: 424, duty: 'Vacuuming Content & Video Studio editing bays' }
          ];
      const stop = stops[this.janitor.patrolIdx % stops.length];
      const nextStop = stops[(this.janitor.patrolIdx + 1) % stops.length];
      this.janitor.patrolIdx++;
      this.janitor.currentDuty = stop.duty;
      this.janitor.nextDuty = nextStop.duty;
      this.sendActorTo(this.janitor, stop.room, stop.x, stop.y, 0);
      this.janitor.nextPatrol = now + 4500;
    }

    // 3. Update Autonomous Coffee Rover along open corridors
    const rTarget = this.roverRoute[this.rover.idx];
    const rdx = rTarget.x - this.rover.x;
    const rdy = rTarget.y - this.rover.y;
    const rdist = Math.hypot(rdx, rdy);
    if (rdist <= 1.2) {
      this.rover.idx = (this.rover.idx + 1) % this.roverRoute.length;
    } else {
      this.rover.x += (rdx / rdist) * 0.85;
      this.rover.y += (rdy / rdist) * 0.85;
      this.rover.facing = Math.atan2(rdy, rdx);
    }

    // 4. Update all hired Specialists (respecting 30-second HR onboarding before proceeding to desk!)
    const activeStations = this.isPortrait ? P_AGENT_STATIONS : AGENT_STATIONS;
    const activeHangouts = this.isPortrait ? P_HANGOUTS : HANGOUTS;
    let onboardingActiveCount = 0;

    for (const a of this.agents) {
      const actor = this.actors.get(a.id);
      if (!actor) continue;
      const desk = activeStations[a.id] || { room: 'workstation', x: 250, y: 340, facing: -Math.PI / 2 };
      const isRun = this.runningIds.has(a.id);
      const onboardEnd = this.onboardingUntil.get(a.id) || 0;

      if (onboardEnd > now) {
        onboardingActiveCount++;
        actor.activity = 'HR Onboarding';
        continue;
      } else if (onboardEnd > 0) {
        // 30-second HR onboarding just finished -> walk cleanly through doors to assigned workstation!
        this.onboardingUntil.delete(a.id);
        actor.activity = null;
        this.sendActorTo(actor, desk.room, desk.x, desk.y, desk.facing);
        this.setAgentBubble(a.id, 'Starting Work!', 5000);
        continue;
      }

      if (!this.stepPath(actor, inMeeting || isRun ? 2.5 : 1.05) && !inMeeting) {
        if (isRun) {
          actor.activity = null;
          if (actor.room !== desk.room || Math.hypot(actor.x - desk.x, actor.y - desk.y) > 4) {
            this.sendActorTo(actor, desk.room, desk.x, desk.y, desk.facing);
          }
        } else if (!a.is_enabled) {
          actor.activity = 'Break';
          if (actor.room !== 'lounge') {
            this.sendActorTo(actor, 'lounge', this.isPortrait ? 460 : 82 + (actor.phase * 15) % 85, this.isPortrait ? 706 : 552, Math.PI / 2);
          }
        } else if (now > actor.nextWander) {
          if (Math.random() < 0.72) {
            const spot = activeHangouts[Math.floor(Math.random() * activeHangouts.length)];
            actor.activity = spot.activity;
            this.sendActorTo(actor, spot.room, spot.x, spot.y, spot.facing);
          } else {
            actor.activity = null;
            this.sendActorTo(actor, desk.room, desk.x, desk.y, desk.facing);
          }
          actor.nextWander = now + 9000 + Math.random() * 9000;
        }
      }
    }

    this.hr.bubble = onboardingActiveCount
      ? `Onboarding (${onboardingActiveCount})`
      : this.agents.length
        ? `Hired: ${this.agents.length}`
        : 'Ready to Hire';

    // Smooth camera interpolation for Room-Focus Zoom (always reset transform per frame -> zero drift!)
    const lerp = 0.14;
    this.camera.zoom += (this.targetCamera.zoom - this.camera.zoom) * lerp;
    this.camera.x += (this.targetCamera.x - this.camera.x) * lerp;
    this.camera.y += (this.targetCamera.y - this.camera.y) * lerp;

    const { w: curW, h: curH } = this.getCanvasDims();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, Math.round(curW * this.dpr), Math.round(curH * this.dpr));
    ctx.setTransform(
      this.dpr * this.camera.zoom,
      0,
      0,
      this.dpr * this.camera.zoom,
      -this.camera.x * this.dpr * this.camera.zoom,
      -this.camera.y * this.dpr * this.camera.zoom
    );
    try {
      if (this.isPortrait) this.drawPortraitFloorPlan(ctx, t);
      else this.drawFloorPlan(ctx, t);
      this.drawCoffeeRover(ctx, t);

      // Draw Boss, Manager, Janitor, and all 10 Specialists sorted by Y
      const drawList = [];

      drawList.push({
        y: this.boss.y,
        fn: () =>
          this.drawPerson(
            ctx,
            {
              x: this.boss.x,
              y: this.boss.y,
              facing: this.boss.facing,
              walking: this.boss.path.length > 0,
              phase: 0,
              look: { hair: '#111827', skin: '#efc6a6', jacket: '#18181b', accent: '#fbbf24' },
              label: 'Boss',
              tagText: this.boss.bubble,
              tagColor: '#fbbf24',
              isHighlight: true
            },
            t
          )
      });

      drawList.push({
        y: this.manager.y,
        fn: () =>
          this.drawPerson(
            ctx,
            {
              x: this.manager.x,
              y: this.manager.y,
              facing: this.manager.facing,
              walking: this.manager.path.length > 0,
              phase: 0.2,
              look: { hair: '#1e1b24', skin: '#ecc3a4', jacket: '#311b47', accent: '#fbbf24' },
              label: 'AI Manager',
              tagText: this.manager.bubble,
              tagColor: '#ec4899',
              isHighlight: inMeeting || this.hoveredId === 'manager'
            },
            t
          )
      });

      drawList.push({
        y: this.hr.y,
        fn: () =>
          this.drawPerson(
            ctx,
            {
              x: this.hr.x,
              y: this.hr.y,
              facing: this.hr.facing,
              walking: false,
              phase: 0.9,
              look: { hair: '#4a2c2a', skin: '#f0c4a8', jacket: '#1e3a5f', accent: '#38e8ff' },
              label: 'HR Director',
              tagText: this.hr.bubble,
              tagColor: '#38e8ff',
              isHighlight: this.hoveredId === 'hr' || onboardingActiveCount > 0
            },
            t
          )
      });

      drawList.push({
        y: this.janitor.y,
        fn: () =>
          this.drawPerson(
            ctx,
            {
              x: this.janitor.x,
              y: this.janitor.y,
              facing: this.janitor.facing,
              walking: this.janitor.path.length > 0,
              phase: 1.7,
              look: { hair: '#3f3f46', skin: '#e5b899', jacket: '#115e59', accent: '#2dd4bf' },
              label: 'Janitor',
              tagText: this.janitor.path.length > 0 ? 'Cleaning' : 'On Standby',
              tagColor: '#2dd4bf',
              isHighlight: this.hoveredId === 'janitor',
              extra: 'mop'
            },
            t
          )
      });

      for (const a of this.agents) {
        const actor = this.actors.get(a.id);
        if (!actor) continue;
        const isRun = this.runningIds.has(a.id);
        const isOff = !a.is_enabled;
        const isHover = this.hoveredId === a.id;
        const bubble = this.bubbles.get(a.id);
        const look = SPECIALIST_LOOKS[a.id] || { hair: '#1e1b24', skin: '#e8bc9c', jacket: '#1f2937', accent: '#38e8ff' };

        const onboardLeft = this.onboardingUntil.has(a.id)
          ? Math.max(1, Math.ceil((this.onboardingUntil.get(a.id) - now) / 1000))
          : 0;
        const tagText = onboardLeft
          ? `HR Setup · ${onboardLeft}s`
          : isRun || bubble
            ? (bubble || 'Working').slice(0, 18)
            : isOff
              ? 'Break'
              : actor.path.length === 0 && actor.activity
                ? actor.activity
                : a.waiting_for_creators
                  ? 'Waiting'
                  : null;
        const tagColor = isRun
          ? '#fbbf24'
          : isOff
            ? '#64748b'
            : actor.activity === 'Gaming'
              ? '#f472b6'
              : actor.activity === 'Watching'
                ? '#60a5fa'
                : actor.activity === 'Eating' || actor.activity === 'Coffee'
                  ? '#fbbf24'
                  : a.waiting_for_creators
                    ? '#fb923c'
                    : look.accent;

        drawList.push({
          y: actor.y,
          fn: () =>
            this.drawPerson(
              ctx,
              {
                x: actor.x,
                y: actor.y,
                facing: actor.facing,
                walking: actor.path.length > 0,
                phase: actor.phase,
                look,
                label: a.short_name,
                tagText,
                tagColor,
                isOff,
                isHighlight: isHover || isRun
              },
              t
            )
        });
      }

      drawList.sort((a, b) => a.y - b.y).forEach((item) => item.fn());

      // Spotlight mask outside the focused room so the selected room stands out 100% clearly
      if (this.focusedRoomId) {
        const rooms = this.isPortrait ? P_ROOMS : ROOMS;
        const fr = rooms[this.focusedRoomId];
        if (fr) {
          const { w: ww, h: wh } = this.getDims();
          const pad = 4;
          const rx = fr.x - pad;
          const ry = fr.y - pad;
          const rw = fr.w + pad * 2;
          const rh = fr.h + pad * 2;
          ctx.fillStyle = 'rgba(8, 10, 16, 0.78)';
          ctx.fillRect(0, 0, ww, Math.max(0, ry));
          ctx.fillRect(0, ry + rh, ww, Math.max(0, wh - (ry + rh)));
          ctx.fillRect(0, ry, Math.max(0, rx), rh);
          ctx.fillRect(rx + rw, ry, Math.max(0, ww - (rx + rw)), rh);
          ctx.strokeStyle = fr.accent;
          ctx.lineWidth = 2;
          ctx.strokeRect(rx, ry, rw, rh);
        }
      }
    } finally {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
  }
}
