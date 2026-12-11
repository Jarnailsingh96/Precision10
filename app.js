/* ═══════════════════════════════════════════════════════════════
   PRECISION10 — APP.JS  v2
   ISSF 10m Air Pistol Training & Score Tracker
   Vanilla ES6+, zero dependencies
═══════════════════════════════════════════════════════════════ */

'use strict';

/* ── CONSTANTS ─────────────────────────────────────────────────── */
const STORAGE_KEY = 'p10_sessions_v2';
const NOTES_KEY   = 'p10_notes_v1';
const PB_KEY      = 'p10_pb_v1';
const THEME_KEY   = 'p10_theme_v1';

const MODE_CONFIG = {
  qualification: { shots: 60, series: 6, maxScore: 600,   seriesSize: 10, label: 'QUALIFICATION MATCH · 60 SHOTS', maxDisplay: '/ 600' },
  finals10:      { shots: 10, series: 1, maxScore: 109,   seriesSize: 10, label: 'FINALS DRILL · 10 SHOTS',        maxDisplay: '/ 10 shots' },
  finals24:      { shots: 24, series: 3, maxScore: 261.6, seriesSize: 8,  label: 'FINALS DRILL · 24 SHOTS',        maxDisplay: '/ 24 shots' },
};

/* ─────────────────────────────────────────────────────────────
   ISSF 10m Air Pistol target dimensions (all in mm, full card)
   Card:          170 × 170 mm
   Aiming circle: 59.5 mm diameter  (black, rings 7-10)
   Ring diameters (scoring value → outer edge of ring):
     10X (inner-10): 5.0 mm   → radius 2.5 mm
     10:            11.5 mm   → radius  5.75 mm
      9:            27.5 mm   → radius 13.75 mm
      8:            43.5 mm   → radius 21.75 mm
      7:            59.5 mm   → radius 29.75 mm   (= aiming circle)
      6:            75.5 mm   → radius 37.75 mm
      5:            91.5 mm   → radius 45.75 mm
      4:           107.5 mm   → radius 53.75 mm
      3:           123.5 mm   → radius 61.75 mm
      2:           139.5 mm   → radius 69.75 mm
      1:           155.5 mm   → radius 77.75 mm
   Card edge used as   0 ring.
   Pellet calibre: 4.5 mm → radius 2.25 mm
─────────────────────────────────────────────────────────────── */
const TARGET = {
  cardMM: 170,
  pelletRadiusMM: 2.25,
  // outer radius of each ring in mm (index = ring value 0..10)
  ringRadiiMM: [85, 77.75, 69.75, 61.75, 53.75, 45.75, 37.75, 29.75, 21.75, 13.75, 5.75, 2.5],
  // ringRadiiMM[11] = inner-10 (10X)
};

const SAMPLE_SESSIONS = [
  {
    id: 'sample_1', isSample: true,
    date: '2026-11-28', mode: 'qualification', scoring: 'integer',
    totalScore: 572, inner10: 14, sighters: 5,
    shots: [10,10,9,10,9,10,10,9,10,9, 9,10,10,9,10,9,10,10,9,9,
            10,9,9,10,10,9,10,9,10,10, 9,10,9,10,9,10,10,9,9,10,
            10,10,9,10,9,10,9,10,10,9, 9,10,10,9,10,9,10,10,9,10],
    setup: 'Walther LP500 · RWS Meisterkugeln 4.49mm · Standard grip',
    notes: 'Solid session. Sight alignment consistent throughout. Minor fatigue in series 4, trigger pressure creeping up. Focus on follow-through in series 5 & 6 — improved significantly.',
    sessionType: 'Live Match',
  },
  {
    id: 'sample_2', isSample: true,
    date: '2026-11-30', mode: 'qualification', scoring: 'integer',
    totalScore: 558, inner10: 8, sighters: 3,
    shots: [9,10,9,9,10,9,8,10,9,10, 10,9,9,8,10,9,9,10,9,9,
            9,10,9,9,8,10,9,10,9,9,  10,9,9,10,9,9,10,9,8,10,
            9,9,10,9,10,9,9,8,10,9,  9,10,9,9,10,9,9,10,9,9],
    setup: 'Walther LP500 · H&N Match Green 4.50mm · Grip tape added left side',
    notes: 'Tried new H&N Match Green pellets for first time. Groupings slightly wider. Wrist tension noted in series 2-3. Trigger felt heavy — worth adjusting shoe height next session.',
    sessionType: 'Live Match',
  },
];

/* ── STATE ─────────────────────────────────────────────────────── */
const state = {
  mode:    'qualification',
  scoring: 'integer',
  phase:   'match',
  shots:   [],           // { score, isInner10, tx?, ty? }  tx/ty = target canvas coords (0-1 fraction)
  sighters: 0,
  sessions: [],
  notes:    [],
  pb:       null,
  theme:    'dark',
  entryMode: 'pad',      // 'pad' | 'target'
  timerRunning: false,
  timerSeconds: 75 * 60,
  timerInterval: null,
  expandedCards: new Set(),
  // trend chart hover
  trendHoverIdx: -1,
};

/* ── DOM REFS ──────────────────────────────────────────────────── */
const $ = id => document.getElementById(id);
const dom = {};
function cacheDom() {
  Object.assign(dom, {
    heroTotal:    $('heroTotal'),
    heroMax:      $('heroMax'),
    modeLabel:    $('modeLabel'),
    statAvg:      $('statAvg'),
    statInner:    $('statInner'),
    statShots:    $('statShots'),
    statPB:       $('statPB'),
    statSighters: $('statSighters'),
    sighterPill:  $('sighterPill'),
    padStatus:    $('padStatus'),
    integerPad:   $('integerPad'),
    decimalPad:   $('decimalPad'),
    scorecard:    $('scorecard'),
    scorecardTotal: $('scorecardTotal'),
    timerDisplay: $('timerDisplay'),
    timerStart:   $('timerStart'),
    timerPause:   $('timerPause'),
    timerReset:   $('timerReset'),
    themeIcon:    $('themeIcon'),
    historyList:  $('historyList'),
    notesListContainer: $('notesListContainer'),
    saveModal:    $('saveModal'),
    modalScore:   $('modalScore'),
    modalInner:   $('modalInner'),
    toast:        $('toast'),
    // new
    targetPanel:  $('targetPanel'),
    targetCanvas: $('targetCanvas'),
    targetInfo:   $('targetInfo'),
    trendCanvas:  $('trendCanvas'),
    trendTooltip: $('trendTooltip'),
    trendCard:    $('trendCard'),
  });
}

/* ═══════════════════════════════════════════════════════════════
   INIT
═══════════════════════════════════════════════════════════════ */
function init() {
  cacheDom();
  loadPersisted();
  applyTheme(state.theme);
  buildDecimalPad();
  buildScorecard();
  renderAll();
  drawTarget();
  bindEvents();
  animateSection('tracker');
  $('sessionDate').value = new Date().toISOString().slice(0, 10);
  // v4 additions
  loadPistolPreset();
  loadDFSessions();
  renderDFLog();
}

/* ── PERSIST ───────────────────────────────────────────────────── */
function loadPersisted() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try { state.sessions = JSON.parse(raw); } catch { state.sessions = []; }
  } else {
    state.sessions = JSON.parse(JSON.stringify(SAMPLE_SESSIONS));
    saveSessions();
  }
  const rawNotes = localStorage.getItem(NOTES_KEY);
  if (rawNotes) { try { state.notes = JSON.parse(rawNotes); } catch { state.notes = []; } }
  const pb = localStorage.getItem(PB_KEY);
  if (pb) state.pb = parseFloat(pb);
  const theme = localStorage.getItem(THEME_KEY);
  if (theme) state.theme = theme;
}
function saveSessions() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.sessions)); }
function saveNotes()    { localStorage.setItem(NOTES_KEY,   JSON.stringify(state.notes)); }
function savePB(score)  {
  if (state.pb === null || score > state.pb) {
    state.pb = score;
    localStorage.setItem(PB_KEY, String(score));
  }
}

/* ═══════════════════════════════════════════════════════════════
   SHOT LOGIC
═══════════════════════════════════════════════════════════════ */
function cfg() { return MODE_CONFIG[state.mode]; }
function totalShots() { return state.shots.length; }
function totalScore() {
  const raw = state.shots.reduce((acc, s) => acc + (s.isInner10 ? 10 : Number(s.score)), 0);
  // Fix floating-point rounding for decimal scoring
  return state.scoring === 'decimal' ? Math.round(raw * 10) / 10 : raw;
}
function inner10Count() { return state.shots.filter(s => s.isInner10).length; }
function average() {
  if (!state.shots.length) return null;
  return (totalScore() / state.shots.length).toFixed(2);
}
function seriesData() {
  const { seriesSize, series } = cfg();
  const rows = [];
  for (let s = 0; s < series; s++) {
    const slice = state.shots.slice(s * seriesSize, (s + 1) * seriesSize);
    const raw = slice.reduce((a, sh) => a + (sh.isInner10 ? 10 : Number(sh.score)), 0);
    // Fix floating-point rounding for decimal scoring
    const subtotal = state.scoring === 'decimal' ? Math.round(raw * 10) / 10 : raw;
    rows.push({ shots: slice, subtotal });
  }
  return rows;
}

/* Format score for display (handles decimal rounding) */
function formatScore(score) {
  return state.scoring === 'decimal' ? score.toFixed(1) : String(score);
}

function addShot(scoreRaw, isInner10 = false, tx = null, ty = null) {
  const { shots } = cfg();
  if (state.phase === 'sighter') {
    state.sighters++;
    renderStats();
    showToast(`Sighter: ${isInner10 ? '10X' : scoreRaw}`);
    return;
  }
  if (totalShots() >= shots) return;
  state.shots.push({ score: isInner10 ? 10 : scoreRaw, isInner10, tx, ty });
  renderAll();
  drawTarget();
  if (totalShots() === shots) onMatchComplete();
}

function undoShot() {
  if (state.phase === 'sighter') {
    if (state.sighters > 0) { state.sighters--; renderStats(); }
    return;
  }
  if (!state.shots.length) return;
  state.shots.pop();
  renderAll();
  drawTarget();
}

function resetMatch() {
  state.shots = [];
  state.sighters = 0;
  renderAll();
  drawTarget();
  showToast('Match reset');
}

/* ═══════════════════════════════════════════════════════════════
   RENDER
═══════════════════════════════════════════════════════════════ */
function renderAll() {
  renderStats();
  renderScorecard();
  renderPadStatus();
}

function renderStats() {
  const score = totalScore();
  const { maxScore } = cfg();
  // Hero score: pad integers to 3 digits; show 1 decimal for decimal mode
  dom.heroTotal.textContent = state.scoring === 'decimal'
    ? score.toFixed(1)
    : String(score).padStart(3, '0');
  dom.heroMax.textContent   = `/ ${maxScore}`;
  dom.modeLabel.textContent = cfg().label;
  dom.statAvg.textContent   = average() ?? '—';
  dom.statInner.textContent = inner10Count();
  dom.statShots.textContent = totalShots();
  dom.statPB.textContent    = state.pb !== null ? state.pb : '—';
  dom.statSighters.textContent = state.sighters;
  dom.scorecardTotal.textContent = `${formatScore(score)} / ${maxScore}`;
  const pct = maxScore > 0 ? score / maxScore : 0;
  dom.heroTotal.style.color = pct >= 0.95 ? 'var(--green)' : pct >= 0.9 ? 'var(--amber)' : 'var(--text-1)';
}

function renderPadStatus() {
  const { seriesSize } = cfg();
  const n = totalShots();
  if (state.phase === 'sighter') {
    dom.padStatus.textContent = `Sighter Mode · ${state.sighters} logged`;
    return;
  }
  if (n >= cfg().shots) { dom.padStatus.textContent = 'Match Complete ✓'; return; }
  const ser  = Math.floor(n / seriesSize) + 1;
  const shot = (n % seriesSize) + 1;
  dom.padStatus.textContent = `Series ${ser} · Shot ${shot}`;
}

function renderScorecard() {
  const { series, seriesSize } = cfg();
  const sc = dom.scorecard;
  sc.innerHTML = '';

  const hdr = document.createElement('div');
  hdr.className = 'scorecard-header';
  hdr.innerHTML = `<div class="sc-header-cell">Series</div>` +
    Array.from({ length: seriesSize }, (_, i) => `<div class="sc-header-cell">${i + 1}</div>`).join('') +
    `<div class="sc-header-cell">Total</div>`;
  sc.appendChild(hdr);

  const rows = seriesData();
  const totalN = totalShots();

  rows.forEach((row, si) => {
    const rowEl = document.createElement('div');
    rowEl.className = 'scorecard-row';
    const lbl = document.createElement('div');
    lbl.className = 'sc-label';
    lbl.textContent = `S${si + 1}`;
    rowEl.appendChild(lbl);

    for (let i = 0; i < seriesSize; i++) {
      const shotIndex = si * seriesSize + i;
      const cell = document.createElement('div');
      cell.className = 'sc-cell';
      if (shotIndex < totalN) {
        const sh = state.shots[shotIndex];
        cell.classList.add('filled');
        if (sh.isInner10)         { cell.textContent = '10X'; cell.classList.add('ten-x'); }
        else if (+sh.score === 10) { cell.textContent = '10';  cell.classList.add('ten'); }
        else {
          // Format decimal shot scores cleanly (e.g. 9.3, not 9.299999...)
          cell.textContent = state.scoring === 'decimal'
            ? Number(sh.score).toFixed(1)
            : String(sh.score);
        }
      } else if (shotIndex === totalN && state.phase === 'match') {
        cell.classList.add('current-shot');
        cell.textContent = '·';
      }
      rowEl.appendChild(cell);
    }

    const sub = document.createElement('div');
    const filled = row.shots.length;
    if (filled === 0) {
      sub.className = 'sc-subtotal sc-subtotal--empty';
      sub.textContent = '—';
    } else {
      const pct = row.subtotal / (seriesSize * 10);
      sub.className = `sc-subtotal sc-subtotal--${pct >= 0.95 ? 'green' : pct >= 0.90 ? 'amber' : 'red'}`;
      sub.textContent = `${formatScore(row.subtotal)}${filled < seriesSize ? '*' : ''}`;
    }
    rowEl.appendChild(sub);
    sc.appendChild(rowEl);
  });
}

/* ═══════════════════════════════════════════════════════════════
   ① INTERACTIVE TARGET CANVAS
═══════════════════════════════════════════════════════════════ */
function mmToPx(mm, canvasSize) {
  return (mm / TARGET.cardMM) * canvasSize;
}

function drawTarget() {
  const canvas = dom.targetCanvas;
  if (!canvas) return;

  // ── Retina / HiDPI scaling ──────────────────────────────────
  const dpr     = Math.max(window.devicePixelRatio || 1, 2);
  const cssSize = canvas.offsetWidth || 460;   // CSS display size (px)
  if (canvas.width !== cssSize * dpr || canvas.height !== cssSize * dpr) {
    canvas.width  = cssSize * dpr;
    canvas.height = cssSize * dpr;
  }
  const size = cssSize;   // logical coordinate space stays in CSS px
  const cx = size / 2;
  const cy = size / 2;

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);   // scale all drawing by DPR
  ctx.imageSmoothingEnabled  = true;
  ctx.imageSmoothingQuality  = 'high';
  ctx.clearRect(0, 0, size, size);

  const toR = mm => mmToPx(mm, size);

  // ── Card background (cream/white) ──────────────────────────
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, toR(TARGET.cardMM / 2), 0, Math.PI * 2);
  ctx.fillStyle = '#f5f0e8';
  ctx.fill();
  ctx.restore();

  // ── Outer rings 1-6 (light/cream card, black lines) ────────
  const outerRingStyle = '#1a1a1a';
  for (let ring = 1; ring <= 6; ring++) {
    const r = toR(TARGET.ringRadiiMM[ring]);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = outerRingStyle;
    ctx.lineWidth = ring === 6 ? 1.8 : 0.9;
    ctx.stroke();
  }

  // ── Aiming circle black fill (ring 7 inward) ───────────────
  ctx.beginPath();
  ctx.arc(cx, cy, toR(TARGET.ringRadiiMM[7]), 0, Math.PI * 2);
  ctx.fillStyle = '#111';
  ctx.fill();

  // ── Black rings 7-10 dividers ──────────────────────────────
  const innerRingColours = ['#555', '#888', '#aaa', '#fff'];
  for (let ring = 7; ring <= 10; ring++) {
    const r = toR(TARGET.ringRadiiMM[ring]);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = innerRingColours[ring - 7];
    ctx.lineWidth = ring === 10 ? 1.5 : 0.8;
    ctx.stroke();
  }

  // ── Inner-10 (10X) ring ─────────────────────────────────────
  ctx.beginPath();
  ctx.arc(cx, cy, toR(TARGET.ringRadiiMM[11]), 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // ── Ring numbers (outer 1-6 on card, 7-9 white on black) ───
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = Math.max(8, toR(5.5));
  ctx.font = `600 ${fontSize}px 'Inter',sans-serif`;

  for (let ring = 1; ring <= 9; ring++) {
    const rOuter = toR(TARGET.ringRadiiMM[ring]);
    const rInner = toR(TARGET.ringRadiiMM[ring + 1]);
    const midR   = (rOuter + rInner) / 2;
    // place number at top (12 o'clock)
    const nx = cx;
    const ny = cy - midR;
    ctx.fillStyle = ring <= 6 ? '#222' : '#fff';
    ctx.fillText(String(ring), nx, ny);
  }

  // ── Centre dot (white on black) ─────────────────────────────
  ctx.beginPath();
  ctx.arc(cx, cy, toR(0.8), 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fill();

  // ── Cross-hairs (fine, grey) ────────────────────────────────
  const ch = toR(TARGET.ringRadiiMM[7]);
  ctx.strokeStyle = 'rgba(120,120,120,0.35)';
  ctx.lineWidth = 0.8;
  ctx.setLineDash([2, 3]);
  ctx.beginPath(); ctx.moveTo(cx - ch, cy); ctx.lineTo(cx + ch, cy); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy - ch); ctx.lineTo(cx, cy + ch); ctx.stroke();
  ctx.setLineDash([]);

  // ── Shot markers ────────────────────────────────────────────
  const pelletR = toR(TARGET.pelletRadiusMM);
  const matchShots = state.shots.filter(s => s.tx !== null && s.tx !== undefined);
  matchShots.forEach((sh, idx) => {
    const sx = sh.tx * size;
    const sy = sh.ty * size;
    const isLast = idx === matchShots.length - 1;

    // hole fill
    ctx.beginPath();
    ctx.arc(sx, sy, pelletR, 0, Math.PI * 2);
    ctx.fillStyle = sh.isInner10 ? 'rgba(245,200,66,0.9)' :
                    +sh.score >= 9 ? 'rgba(255,255,255,0.85)' :
                    +sh.score >= 7 ? 'rgba(200,220,255,0.75)' :
                    'rgba(255,100,100,0.75)';
    ctx.fill();

    // border
    ctx.beginPath();
    ctx.arc(sx, sy, pelletR, 0, Math.PI * 2);
    ctx.strokeStyle = isLast ? 'rgba(108,99,255,1)' : 'rgba(0,0,0,0.6)';
    ctx.lineWidth   = isLast ? 2.5 : 1.2;
    ctx.stroke();

    // sequence number
    if (matchShots.length <= 20) {
      ctx.fillStyle = '#000';
      ctx.font      = `700 ${Math.max(7, pelletR * 1.1)}px 'Inter',sans-serif`;
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(idx + 1), sx, sy);
    }
  });

  // ── MPI (Mean Point of Impact) ──────────────────────────────
  if (matchShots.length >= 2) {
    const mpiX = matchShots.reduce((a, s) => a + s.tx, 0) / matchShots.length * size;
    const mpiY = matchShots.reduce((a, s) => a + s.ty, 0) / matchShots.length * size;
    const mpiR = toR(2);

    // MPI circle
    ctx.beginPath();
    ctx.arc(mpiX, mpiY, mpiR + 2, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(108,99,255,0.9)';
    ctx.lineWidth   = 2;
    ctx.stroke();

    // MPI crosshair arms
    const arm = mpiR + 6;
    ctx.strokeStyle = 'rgba(108,99,255,0.9)';
    ctx.lineWidth   = 1.5;
    ctx.beginPath(); ctx.moveTo(mpiX - arm, mpiY); ctx.lineTo(mpiX + arm, mpiY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(mpiX, mpiY - arm); ctx.lineTo(mpiX, mpiY + arm); ctx.stroke();

    // MPI offset label
    const offXmm = ((mpiX / size) - 0.5) * TARGET.cardMM;
    const offYmm = (0.5 - (mpiY / size)) * TARGET.cardMM;
    const windage = offXmm >= 0 ? `${offXmm.toFixed(1)}R` : `${Math.abs(offXmm).toFixed(1)}L`;
    const elev    = offYmm >= 0 ? `${offYmm.toFixed(1)}H` : `${Math.abs(offYmm).toFixed(1)}Lo`;
    dom.targetInfo.textContent = `MPI  ${windage}  ·  ${elev}  (${matchShots.length} shots)`;
    // Click calculator
    const ccRow = $('clickCalcRow');
    if (ccRow) ccRow.classList.remove('hidden');
    renderClickCalc(offXmm, offYmm);
  } else if (matchShots.length === 0) {
    dom.targetInfo.textContent = 'Click / tap target to log a shot';
    const ccRow = $('clickCalcRow');
    if (ccRow) ccRow.classList.add('hidden');
  } else {
    dom.targetInfo.textContent = `1 shot logged — need 2+ for MPI`;
    const ccRow = $('clickCalcRow');
    if (ccRow) ccRow.classList.add('hidden');
  }
}

/* Score from click position ─────────────────────────────────── */
function scoreFromTargetClick(fracX, fracY) {
  // fracX, fracY = 0..1 from top-left of canvas
  const dx = (fracX - 0.5) * TARGET.cardMM;   // mm from centre
  const dy = (fracY - 0.5) * TARGET.cardMM;
  const dist = Math.sqrt(dx * dx + dy * dy);  // radius in mm

  // pellet edge is dist + pelletRadius (scoring is leading-edge)
  // ISSF rule: score = highest ring the pellet touches
  const edge = dist - TARGET.pelletRadiusMM;   // inner edge of pellet
  const effectiveR = Math.max(0, edge);

  if (effectiveR <= TARGET.ringRadiiMM[11]) return { score: 10, isInner10: true };

  for (let ring = 10; ring >= 1; ring--) {
    if (effectiveR <= TARGET.ringRadiiMM[ring]) return { score: ring, isInner10: false };
  }
  return { score: 0, isInner10: false };
}

/* Decimal scoring from click (finals mode) ─────────────────── */
function decimalScoreFromClick(fracX, fracY) {
  const dx  = (fracX - 0.5) * TARGET.cardMM;
  const dy  = (fracY - 0.5) * TARGET.cardMM;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const edge = Math.max(0, dist - TARGET.pelletRadiusMM);

  // Map distance to 0.0 – 10.9 linearly within each ring band
  if (edge <= TARGET.ringRadiiMM[11]) return 10.9;

  for (let ring = 10; ring >= 1; ring--) {
    const outer = TARGET.ringRadiiMM[ring];
    const inner = TARGET.ringRadiiMM[ring + 1] ?? 0;
    if (edge <= outer) {
      const frac = 1 - (edge - inner) / (outer - inner);
      const dec  = Math.round(frac * 9) / 10;  // 0.0 – 0.9 within ring
      return Math.min(10.9, +(ring - 1 + dec).toFixed(1));
    }
  }
  return 0.0;
}

function handleTargetClick(e) {
  const canvas = dom.targetCanvas;
  const rect   = canvas.getBoundingClientRect();
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches ? e.touches[0].clientY : e.clientY;
  const fracX = (clientX - rect.left) / rect.width;
  const fracY = (clientY - rect.top)  / rect.height;

  let scoreVal, isInner10;
  if (state.scoring === 'decimal') {
    scoreVal  = decimalScoreFromClick(fracX, fracY);
    isInner10 = false;
  } else {
    const r   = scoreFromTargetClick(fracX, fracY);
    scoreVal  = r.score;
    isInner10 = r.isInner10;
  }

  addShot(scoreVal, isInner10, fracX, fracY);

  // ripple effect
  const wrap = canvas.closest('.target-wrap');
  wrap.classList.remove('ripple');
  void wrap.offsetWidth;
  wrap.classList.add('ripple');

  const displayVal = isInner10 ? '10X' : (state.scoring === 'decimal' ? Number(scoreVal).toFixed(1) : scoreVal);
  showToast(`Shot ${totalShots()}: ${displayVal}`);
}

/* ═══════════════════════════════════════════════════════════════
   ② SAVE PARTIAL SESSION
═══════════════════════════════════════════════════════════════ */
function savePartialSession() {
  if (totalShots() === 0) { showToast('No shots to save yet'); return; }
  const session = {
    id:          `s_${Date.now()}`,
    isSample:    false,
    date:        new Date().toISOString().slice(0, 10),
    mode:        state.mode,
    scoring:     state.scoring,
    totalScore:  totalScore(),
    inner10:     inner10Count(),
    sighters:    state.sighters,
    shotCount:   totalShots(),
    shots:       state.shots.map(s => s.isInner10 ? '10X' : s.score),
    setup:       '',
    notes:       `Partial session — ${totalShots()} of ${cfg().shots} shots`,
    sessionType: 'Live Match',
  };
  state.sessions.unshift(session);
  saveSessions();
  if (session.totalScore > 0) savePB(session.totalScore);
  showToast(`Session saved — ${totalShots()} shots, score ${formatScore(totalScore())}`);
}

/* ═══════════════════════════════════════════════════════════════
   MATCH COMPLETE
═══════════════════════════════════════════════════════════════ */
function onMatchComplete() {
  const score = totalScore();
  savePB(score);
  renderStats();
  dom.modalScore.textContent = formatScore(score);
  dom.modalInner.textContent = inner10Count();
  $('saveModal').classList.remove('hidden');
}

function saveMatchToHistory() {
  const session = {
    id:          `s_${Date.now()}`,
    isSample:    false,
    date:        new Date().toISOString().slice(0, 10),
    mode:        state.mode,
    scoring:     state.scoring,
    totalScore:  totalScore(),
    inner10:     inner10Count(),
    sighters:    state.sighters,
    shotCount:   cfg().shots,
    shots:       state.shots.map(s => s.isInner10 ? '10X' : s.score),
    setup:       '',
    notes:       '',
    sessionType: 'Live Match',
  };
  state.sessions.unshift(session);
  saveSessions();
  $('saveModal').classList.add('hidden');
  showSection('history');
  renderHistory();
  showToast('Match saved to history!');
}

/* ═══════════════════════════════════════════════════════════════
   TIMER
═══════════════════════════════════════════════════════════════ */
function formatTimer(secs) {
  return `${Math.floor(secs / 60).toString().padStart(2, '0')}:${(secs % 60).toString().padStart(2, '0')}`;
}
function updateTimerDisplay() {
  dom.timerDisplay.textContent = formatTimer(state.timerSeconds);
  dom.timerDisplay.classList.remove('warning', 'urgent');
  if      (state.timerSeconds <= 60)  dom.timerDisplay.classList.add('urgent');
  else if (state.timerSeconds <= 600) dom.timerDisplay.classList.add('warning');
}
function startTimer() {
  if (state.timerRunning) return;
  state.timerRunning = true;
  dom.timerStart.disabled = true;
  dom.timerPause.disabled = false;
  state.timerInterval = setInterval(() => {
    if (state.timerSeconds <= 0) { clearInterval(state.timerInterval); state.timerRunning = false; showToast('⏰ Time is up!'); return; }
    state.timerSeconds--;
    updateTimerDisplay();
  }, 1000);
}
function pauseTimer() {
  clearInterval(state.timerInterval);
  state.timerRunning = false;
  dom.timerStart.disabled = false;
  dom.timerPause.disabled = true;
}
function resetTimer() {
  pauseTimer();
  state.timerSeconds = 75 * 60;
  updateTimerDisplay();
}

/* ═══════════════════════════════════════════════════════════════
   HISTORY
═══════════════════════════════════════════════════════════════ */
function renderHistory() {
  renderTrendChart();
  const list = dom.historyList;
  list.innerHTML = '';
  if (!state.sessions.length) {
    list.innerHTML = `<div class="empty-state"><div class="empty-state__icon">📭</div><div class="empty-state__text">No sessions yet. Complete a match to see it here.</div></div>`;
    return;
  }
  state.sessions.forEach(sess => list.appendChild(buildHistoryCard(sess)));
}

function seriesBreakdown(sess) {
  const size      = sess.mode === 'finals24' ? 8 : 10;
  const isDecimal = sess.scoring === 'decimal';
  const shots     = (sess.shots || []).map(s => s === '10X' ? 10 : Number(s));
  const count     = Math.ceil(shots.length / size);
  const rows      = [];
  for (let i = 0; i < count; i++) {
    const raw = shots.slice(i * size, (i + 1) * size).reduce((a, b) => a + b, 0);
    // Sanitize floating-point regardless of how the value was stored
    rows.push(Math.round(raw * 10) / 10);
  }
  return rows;
}

function buildHistoryCard(sess) {
  const card = document.createElement('div');
  card.className = 'history-card';
  card.dataset.id = sess.id;

  const maxScore  = sess.mode === 'finals10' ? 109 : sess.mode === 'finals24' ? 261.6 : 600;
  const breakdown = seriesBreakdown(sess);
  const size      = sess.mode === 'finals24' ? 8 : 10;
  const seriesMax = size * 10;

  const isDecimalSess = sess.scoring === 'decimal';

  // Sanitize totalScore from any stale raw floating-point stored in localStorage
  const cleanTotal = Math.round(Number(sess.totalScore) * 10) / 10;
  const totalDisplay = isDecimalSess ? cleanTotal.toFixed(1) : String(Math.round(cleanTotal));

  const seriesChips = breakdown.map((v, i) => {
    const pct = v / seriesMax;
    const cls = pct >= 0.95 ? 'green' : pct >= 0.90 ? 'amber' : 'red';
    // Integer sessions: whole number. Decimal sessions: always 1 d.p.
    const display = isDecimalSess ? v.toFixed(1) : (Number.isInteger(v) ? v : (Math.round(v * 10) / 10).toFixed(1));
    return `<div class="series-chip series-chip--${cls}">
      <span class="series-chip__label">S${i + 1}</span>
      <span class="series-chip__val">${display}</span>
    </div>`;
  }).join('');

  const dateStr  = new Date(sess.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const isExpanded = state.expandedCards.has(sess.id);
  const shotLabel  = sess.shotCount && sess.shotCount < (sess.mode === 'finals24' ? 24 : sess.mode === 'finals10' ? 10 : 60)
    ? ` · ${sess.shotCount} shots` : '';

  card.innerHTML = `
    <div class="history-card__header" data-toggle="${sess.id}">
      <div class="history-card__score-block">
        <div class="history-card__score">${totalDisplay}</div>
        <div class="history-card__max">/ ${maxScore}${shotLabel}</div>
      </div>
      <div class="history-card__meta">
        <div class="history-card__mode">${sess.sessionType || sess.mode}${sess.isSample ? ' · Sample' : ''}</div>
        <div class="history-card__date">${dateStr}</div>
        <div class="history-card__inner">🎯 ${sess.inner10} inner 10X · ${sess.sighters || 0} sighters</div>
      </div>
      <div class="history-card__series">${seriesChips}</div>
      <div class="history-card__actions">
        <button class="btn btn--outline btn--sm" data-delete="${sess.id}">🗑</button>
      </div>
    </div>
    <div class="history-card__body ${isExpanded ? '' : 'hidden'}">
      ${sess.setup ? `<div class="history-card__notes-label">Setup</div><div class="history-card__notes-text">${escHtml(sess.setup)}</div>` : ''}
      ${sess.notes ? `<div class="history-card__notes-label">Notes</div><div class="history-card__notes-text">${escHtml(sess.notes)}</div>` : ''}
      ${!sess.setup && !sess.notes ? '<div class="history-card__notes-text" style="color:var(--text-3);margin-top:1rem;">No notes attached.</div>' : ''}
    </div>`;

  card.querySelector(`[data-toggle="${sess.id}"]`).addEventListener('click', e => {
    if (e.target.closest('[data-delete]')) return;
    const body = card.querySelector('.history-card__body');
    if (state.expandedCards.has(sess.id)) { state.expandedCards.delete(sess.id); body.classList.add('hidden'); }
    else                                   { state.expandedCards.add(sess.id);    body.classList.remove('hidden'); }
  });

  card.querySelector(`[data-delete="${sess.id}"]`).addEventListener('click', e => {
    e.stopPropagation();
    if (!confirm('Delete this session?')) return;
    state.sessions = state.sessions.filter(s => s.id !== sess.id);
    saveSessions();
    renderHistory();
    showToast('Session deleted');
  });

  return card;
}

/* ═══════════════════════════════════════════════════════════════
   ③ PROGRESS TREND CHART
   Plots Per-Shot Average (0.0–10.9) for every session type so
   60-shot Qualification (max 600), Finals-10 (max 109) and
   Finals-24 (max 261.6) all sit on the same 0–10.9 scale.
   Also draws Inner-10X count on a secondary scale.
═══════════════════════════════════════════════════════════════ */
function renderTrendChart() {
  const canvas = dom.trendCanvas;
  if (!canvas) return;

  // All sessions that have a totalScore and at least 1 shot, oldest first
  const data = [...state.sessions]
    .filter(s => s.totalScore != null && (s.shotCount || (s.shots && s.shots.length) || s.mode))
    .reverse();

  const W = canvas.clientWidth || 600;
  const H = 200;
  canvas.width  = W;
  canvas.height = H;

  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  if (data.length < 2) {
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text-3').trim() || '#5a5a7a';
    ctx.font      = '500 13px Inter, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Add at least 2 sessions to see the trend', W / 2, H / 2);
    return;
  }

  const pad = { top: 24, right: 20, bottom: 36, left: 46 };
  const cW  = W - pad.left - pad.right;
  const cH  = H - pad.top  - pad.bottom;

  /* ── Per-shot average for each session ──────────────────────
     shotCount stored directly; fall back to shots array length,
     then to mode default (60/10/24). */
  function sessionShotCount(s) {
    if (s.shotCount) return s.shotCount;
    if (s.shots && s.shots.length) return s.shots.length;
    return s.mode === 'finals10' ? 10 : s.mode === 'finals24' ? 24 : 60;
  }
  const avgs   = data.map(s => {
    const sc = Math.round(Number(s.totalScore) * 10) / 10;
    const n  = sessionShotCount(s);
    return Math.round((sc / n) * 100) / 100;   // 2 d.p. precision
  });
  const inners = data.map(s => s.inner10 ?? 0);

  // Average axis: fixed 0–10.9 so every mode is comparable
  const AVG_MIN = 0;
  const AVG_MAX = 10.9;
  const innerMax = Math.max(5, Math.ceil((Math.max(...inners) + 2) / 5) * 5);

  const sx      = i => pad.left + (i / (data.length - 1)) * cW;
  const syAvg   = v => pad.top  + cH - ((v - AVG_MIN) / (AVG_MAX - AVG_MIN)) * cH;
  const syInner = v => pad.top  + cH - (v / innerMax) * cH;

  // ── CSS colour helpers ────────────────────────────────────
  const cssVar = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const C_GRID  = state.theme === 'dark' ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)';
  const C_TEXT  = cssVar('--text-3') || '#5a5a7a';
  const C_AVG   = '#6c63ff';
  const C_INNER = '#f5c842';

  // ── Horizontal grid lines + Y-axis labels (avg scale) ────
  ctx.strokeStyle = C_GRID;
  ctx.lineWidth   = 1;
  // 6 gridlines: 0, 2, 4, 6, 8, 10 — round numbers on the avg scale
  [0, 2, 4, 6, 8, 10].forEach(tick => {
    const y = syAvg(tick);
    ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(pad.left + cW, y); ctx.stroke();
    ctx.fillStyle    = C_TEXT;
    ctx.font         = '500 10px Inter, sans-serif';
    ctx.textAlign    = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText(tick.toFixed(1), pad.left - 5, y);
  });

  // ── Y-axis title ─────────────────────────────────────────
  ctx.save();
  ctx.translate(10, pad.top + cH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle    = C_TEXT;
  ctx.font         = '500 9px Inter, sans-serif';
  ctx.textAlign    = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('avg / shot', 0, 0);
  ctx.restore();

  // ── X-axis date labels ────────────────────────────────────
  const maxLabels = Math.min(data.length, 8);
  const step = Math.max(1, Math.round(data.length / maxLabels));
  ctx.fillStyle    = C_TEXT;
  ctx.font         = '500 10px Inter, sans-serif';
  ctx.textAlign    = 'center'; ctx.textBaseline = 'top';
  data.forEach((s, i) => {
    if (i % step !== 0 && i !== data.length - 1) return;
    const label = new Date(s.date + 'T12:00:00')
      .toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    ctx.fillText(label, sx(i), H - pad.bottom + 6);
  });

  // ── Gradient fill under average line ─────────────────────
  const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + cH);
  grad.addColorStop(0, 'rgba(108,99,255,0.22)');
  grad.addColorStop(1, 'rgba(108,99,255,0)');
  ctx.beginPath();
  avgs.forEach((v, i) => { i === 0 ? ctx.moveTo(sx(i), syAvg(v)) : ctx.lineTo(sx(i), syAvg(v)); });
  ctx.lineTo(sx(data.length - 1), pad.top + cH);
  ctx.lineTo(sx(0), pad.top + cH);
  ctx.closePath();
  ctx.fillStyle = grad; ctx.fill();

  // ── Average line ─────────────────────────────────────────
  ctx.beginPath();
  ctx.strokeStyle = C_AVG; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
  avgs.forEach((v, i) => { i === 0 ? ctx.moveTo(sx(i), syAvg(v)) : ctx.lineTo(sx(i), syAvg(v)); });
  ctx.stroke();

  // ── Inner-10 line ─────────────────────────────────────────
  ctx.beginPath();
  ctx.strokeStyle = C_INNER; ctx.lineWidth = 1.8;
  ctx.setLineDash([5, 3]);
  inners.forEach((v, i) => { i === 0 ? ctx.moveTo(sx(i), syInner(v)) : ctx.lineTo(sx(i), syInner(v)); });
  ctx.stroke(); ctx.setLineDash([]);

  // ── Average dots ─────────────────────────────────────────
  avgs.forEach((v, i) => {
    ctx.beginPath();
    ctx.arc(sx(i), syAvg(v), i === state.trendHoverIdx ? 7 : 4, 0, Math.PI * 2);
    ctx.fillStyle   = C_AVG;
    ctx.strokeStyle = state.theme === 'dark' ? '#0a0a0f' : '#f4f4f8';
    ctx.lineWidth   = 2; ctx.fill(); ctx.stroke();
  });

  // ── Inner-10 dots ─────────────────────────────────────────
  inners.forEach((v, i) => {
    ctx.beginPath();
    ctx.arc(sx(i), syInner(v), i === state.trendHoverIdx ? 6 : 3, 0, Math.PI * 2);
    ctx.fillStyle   = C_INNER;
    ctx.strokeStyle = state.theme === 'dark' ? '#0a0a0f' : '#f4f4f8';
    ctx.lineWidth   = 1.5; ctx.fill(); ctx.stroke();
  });

  // ── Mode badges on dots (Q / F10 / F24) ─────────────────
  ctx.font = '600 8px Inter, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  data.forEach((s, i) => {
    if (i === state.trendHoverIdx) return;   // skip — hover highlights it
    const badge = s.mode === 'finals10' ? 'F10' : s.mode === 'finals24' ? 'F24' : 'Q';
    ctx.fillStyle = C_TEXT;
    ctx.fillText(badge, sx(i), syAvg(avgs[i]) - 6);
  });

  // Store for hover
  canvas._chartData   = data;
  canvas._chartAvgs   = avgs;
  canvas._chartInners = inners;
  canvas._chartPad    = pad;
  canvas._chartCW     = cW;
  canvas._syAvg       = syAvg;
  canvas._syInner     = syInner;
  canvas._sx          = sx;
}

function handleTrendHover(e) {
  const canvas = dom.trendCanvas;
  if (!canvas._chartData) return;
  const data   = canvas._chartData;
  const avgs   = canvas._chartAvgs   || [];
  const rect   = canvas.getBoundingClientRect();
  const mx     = (e.clientX - rect.left) * (canvas.width / rect.width);

  let closest = -1, minDist = Infinity;
  data.forEach((_, i) => {
    const dist = Math.abs(canvas._sx(i) - mx);
    if (dist < minDist) { minDist = dist; closest = i; }
  });

  if (minDist > 30) {
    dom.trendTooltip.classList.add('hidden');
    if (state.trendHoverIdx !== -1) { state.trendHoverIdx = -1; renderTrendChart(); }
    return;
  }

  if (state.trendHoverIdx !== closest) {
    state.trendHoverIdx = closest;
    renderTrendChart();
  }

  const s       = data[closest];
  const avg     = avgs[closest] ?? 0;
  const cleanTotal = Math.round(Number(s.totalScore) * 10) / 10;
  const totalDisplay = s.scoring === 'decimal' ? cleanTotal.toFixed(1) : Math.round(cleanTotal);
  const modeLabel    = s.mode === 'finals10' ? 'Finals 10' : s.mode === 'finals24' ? 'Finals 24' : 'Qual';
  const dateStr = new Date(s.date + 'T12:00:00')
    .toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

  dom.trendTooltip.innerHTML =
    `<strong>${dateStr}</strong> <span style="color:var(--text-3);font-weight:500">${modeLabel}</span><br>` +
    `Avg: <strong>${avg.toFixed(2)}</strong> · Total: <strong>${totalDisplay}</strong> · 10X: <strong>${s.inner10 ?? 0}</strong>`;

  const tipX = canvas._sx(closest) / (canvas.width / rect.width);
  const tipY = canvas._syAvg(avg)   / (canvas.height / rect.height);
  dom.trendTooltip.style.left = `${tipX}px`;
  dom.trendTooltip.style.top  = `${tipY}px`;
  dom.trendTooltip.classList.remove('hidden');
}

/* ═══════════════════════════════════════════════════════════════
   NOTES
═══════════════════════════════════════════════════════════════ */
function renderNotes() {
  const c = dom.notesListContainer;
  c.innerHTML = '';
  if (!state.notes.length) {
    c.innerHTML = `<div class="empty-state" style="padding:2rem 0"><div class="empty-state__icon">📝</div><div class="empty-state__text">No notes yet.</div></div>`;
    return;
  }
  [...state.notes].reverse().forEach(n => {
    const item = document.createElement('div');
    item.className = 'note-item';
    const dateStr = new Date(n.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    item.innerHTML = `
      <div class="note-item__header">
        <span class="note-item__type">${n.sessionType}</span>
        <span class="note-item__date">${dateStr}</span>
      </div>
      ${n.setup ? `<div class="note-item__setup">🔧 ${escHtml(n.setup)}</div>` : ''}
      ${n.tech  ? `<div class="note-item__tech">${escHtml(n.tech)}</div>` : ''}
      ${n.score ? `<span class="note-item__score">Score: ${n.score}</span>` : ''}`;
    c.appendChild(item);
  });
}

/* ═══════════════════════════════════════════════════════════════
   EXPORT / IMPORT
═══════════════════════════════════════════════════════════════ */
function exportJSON() {
  downloadFile(JSON.stringify({ sessions: state.sessions, notes: state.notes }, null, 2), 'precision10_data.json', 'application/json');
}
function exportCSV() {
  const rows = [['Date','Mode','Scoring','Score','Max','Inner10X','Sighters','ShotCount','SessionType','Setup','Notes']];
  state.sessions.forEach(s => {
    const max = s.mode === 'finals10' ? 109 : s.mode === 'finals24' ? 261.6 : 600;
    rows.push([s.date, s.mode, s.scoring || 'integer', s.totalScore, max, s.inner10, s.sighters || 0, s.shotCount || '', s.sessionType || '', csvEsc(s.setup || ''), csvEsc(s.notes || '')]);
  });
  downloadFile(rows.map(r => r.join(',')).join('\n'), 'precision10_sessions.csv', 'text/csv');
}
function csvEsc(str)  { return `"${String(str).replace(/"/g, '""')}"`; }
function downloadFile(content, filename, type) {
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([content], { type })),
    download: filename,
  });
  a.click();
  URL.revokeObjectURL(a.href);
  showToast(`Exported ${filename}`);
}
function importJSON(file) {
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const data = JSON.parse(e.target.result);
      if (data.sessions) { state.sessions = data.sessions; saveSessions(); }
      if (data.notes)    { state.notes    = data.notes;    saveNotes(); }
      renderHistory(); renderNotes();
      showToast('Data imported successfully!');
    } catch { showToast('Import failed: invalid JSON'); }
  };
  reader.readAsText(file);
}
function clearSampleData() {
  if (!confirm('Remove all sample sessions?')) return;
  state.sessions = state.sessions.filter(s => !s.isSample);
  saveSessions(); renderHistory();
  showToast('Sample data cleared');
}

/* ═══════════════════════════════════════════════════════════════
   DECIMAL PAD
═══════════════════════════════════════════════════════════════ */
function buildDecimalPad() {
  const row = $('decimalRow');
  row.innerHTML = '';
  const scores = [];
  for (let v = 10.9; v >= 0; v = +(v - 0.1).toFixed(1)) scores.push(v);
  scores.forEach(v => {
    const btn = document.createElement('button');
    btn.className = 'pad-btn pad-btn--decimal';
    btn.textContent = v.toFixed(1);
    btn.dataset.score = v;
    btn.addEventListener('click', () => addShot(v));
    row.appendChild(btn);
  });
}

/* ═══════════════════════════════════════════════════════════════
   THEME
═══════════════════════════════════════════════════════════════ */
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  dom.themeIcon.textContent = theme === 'dark' ? '☀️' : '🌙';
  localStorage.setItem(THEME_KEY, theme);
  // re-draw chart with new palette
  if (state.sessions.length) renderTrendChart();
}
function toggleTheme() {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  applyTheme(state.theme);
}

/* ═══════════════════════════════════════════════════════════════
   SECTION NAVIGATION
═══════════════════════════════════════════════════════════════ */
function showSection(name) {
  ['tracker', 'notes', 'history', 'dryfire'].forEach(s => {
    const el   = $(`section-${s}`);
    const link = document.querySelector(`[data-section="${s}"]`);
    if (!el || !link) return;
    if (s === name) {
      el.classList.remove('hidden');
      link.classList.add('active');
      requestAnimationFrame(() => el.classList.add('visible'));
    } else {
      el.classList.add('hidden');
      el.classList.remove('visible');
      link.classList.remove('active');
    }
  });
  if (name === 'history') renderHistory();
  if (name === 'notes')   renderNotes();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function animateSection(name) {
  requestAnimationFrame(() => $(`section-${name}`).classList.add('visible'));
}

/* ═══════════════════════════════════════════════════════════════
   TOAST
═══════════════════════════════════════════════════════════════ */
let toastTimer = null;
function showToast(msg) {
  dom.toast.textContent = msg;
  dom.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.remove('show'), 2800);
}

/* ═══════════════════════════════════════════════════════════════
   HELPERS
═══════════════════════════════════════════════════════════════ */
function escHtml(str) {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
}
function buildScorecard() { renderScorecard(); }

/* ═══════════════════════════════════════════════════════════════
   EVENTS
═══════════════════════════════════════════════════════════════ */
function bindEvents() {

  /* Nav */
  document.querySelectorAll('.nav__link').forEach(btn =>
    btn.addEventListener('click', () => showSection(btn.dataset.section)));

  /* Theme */
  $('themeToggle').addEventListener('click', toggleTheme);

  /* Mode */
  $('modeSegmented').addEventListener('click', e => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    document.querySelectorAll('#modeSegmented .seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.mode = btn.dataset.mode;
    state.shots = []; state.sighters = 0;
    buildScorecard(); renderAll(); drawTarget();
  });

  /* Scoring */
  $('scoringSegmented').addEventListener('click', e => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    document.querySelectorAll('#scoringSegmented .seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.scoring = btn.dataset.scoring;
    dom.integerPad.classList.toggle('hidden', state.scoring === 'decimal');
    dom.decimalPad.classList.toggle('hidden', state.scoring !== 'decimal');
  });

  /* Phase */
  $('phaseSegmented').addEventListener('click', e => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    document.querySelectorAll('#phaseSegmented .seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.phase = btn.dataset.phase;
    renderPadStatus();
    dom.sighterPill.style.opacity = state.phase === 'sighter' ? '1' : '0.5';
  });

  /* Entry mode toggle (keypad / target) */
  $('entryToggle').addEventListener('click', e => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    document.querySelectorAll('#entryToggle .seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.entryMode = btn.dataset.entry;
    const isPad = state.entryMode === 'pad';
    dom.integerPad.classList.toggle('hidden', !isPad || state.scoring === 'decimal');
    dom.decimalPad.classList.toggle('hidden', !isPad || state.scoring !== 'decimal');
    dom.targetPanel.classList.toggle('hidden', isPad);
    if (!isPad) drawTarget();
  });

  /* Reset match */
  $('resetMatch').addEventListener('click', () => {
    if (state.shots.length > 0 && !confirm('Reset current match?')) return;
    resetMatch();
  });

  /* Save partial */
  $('savePartialBtn').addEventListener('click', savePartialSession);

  /* Integer pad */
  dom.integerPad.addEventListener('click', e => {
    const btn = e.target.closest('.pad-btn');
    if (!btn) return;
    const sc = btn.dataset.score;
    if (sc === '10x') addShot(10, true);
    else addShot(Number(sc));
  });

  /* Undo */
  $('undoBtn').addEventListener('click', undoShot);

  /* Timer */
  dom.timerStart.addEventListener('click', startTimer);
  dom.timerPause.addEventListener('click', pauseTimer);
  dom.timerReset.addEventListener('click', resetTimer);

  /* Target clicks */
  dom.targetCanvas.addEventListener('click',      handleTargetClick);
  dom.targetCanvas.addEventListener('touchstart', e => { e.preventDefault(); handleTargetClick(e); }, { passive: false });

  /* Clear target marks */
  $('clearTargetBtn').addEventListener('click', () => {
    // Strip tx/ty from all shots but keep scores
    state.shots = state.shots.map(s => ({ score: s.score, isInner10: s.isInner10 }));
    drawTarget();
    showToast('Target marks cleared');
  });

  /* Match complete modal */
  $('saveMatchBtn').addEventListener('click', saveMatchToHistory);
  $('discardMatchBtn').addEventListener('click', () => { $('saveModal').classList.add('hidden'); resetMatch(); });
  $('saveModal').addEventListener('click', e => { if (e.target === $('saveModal')) $('saveModal').classList.add('hidden'); });

  /* Notes */
  $('notesForm').addEventListener('submit', e => {
    e.preventDefault();
    const note = {
      id:          `n_${Date.now()}`,
      date:        $('sessionDate').value || new Date().toISOString().slice(0, 10),
      sessionType: $('sessionType').value,
      setup:       $('setupNotes').value.trim(),
      tech:        $('techNotes').value.trim(),
      score:       $('noteScore').value,
    };
    state.notes.push(note);
    saveNotes();
    if (note.score) {
      state.sessions.unshift({
        id: `s_${Date.now()}`, isSample: false,
        date: note.date, mode: state.mode, scoring: state.scoring,
        totalScore: Number(note.score), inner10: 0, sighters: 0,
        shots: [], setup: note.setup, notes: note.tech, sessionType: note.sessionType,
      });
      saveSessions();
    }
    $('notesForm').reset();
    $('sessionDate').value = new Date().toISOString().slice(0, 10);
    renderNotes();
    showToast('Session note saved!');
  });

  /* History */
  $('exportJSON').addEventListener('click',   exportJSON);
  $('exportCSV').addEventListener('click',    exportCSV);
  $('clearSamples').addEventListener('click', clearSampleData);
  $('importFile').addEventListener('change',  e => { if (e.target.files[0]) importJSON(e.target.files[0]); e.target.value = ''; });

  /* Trend chart hover */
  dom.trendCanvas.addEventListener('mousemove',  handleTrendHover);
  dom.trendCanvas.addEventListener('mouseleave', () => {
    dom.trendTooltip.classList.add('hidden');
    state.trendHoverIdx = -1;
    renderTrendChart();
  });

  /* Keyboard shortcuts */
  document.addEventListener('keydown', e => {
    if (['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)) return;
    if (e.key === 'x' || e.key === 'X') { addShot(10, true); return; }
    const n = parseInt(e.key, 10);
    if (!isNaN(n) && n >= 0 && n <= 9) addShot(n);
    if (e.key === 'Backspace' || e.key === 'z') undoShot();
    if (e.key === ' ') { e.preventDefault(); state.timerRunning ? pauseTimer() : startTimer(); }
  });

  /* Nav scroll glow */
  window.addEventListener('scroll', () => {
    $('nav').style.boxShadow = window.scrollY > 20 ? 'var(--shadow)' : 'none';
  }, { passive: true });

  /* Re-draw trend chart on resize */
  window.addEventListener('resize', () => {
    if (!$('section-history').classList.contains('hidden')) renderTrendChart();
    drawTarget();
  }, { passive: true });

  /* Scanner */
  bindScanEvents();

  /* Click calculator */
  bindClickCalcEvents();

  /* Dry fire */
  bindDFEvents();
}

/* ── START ──────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', init);

/* ═══════════════════════════════════════════════════════════════
   NEW FEATURES — v4
   1. Inline Rear Sight Click Calculator
   2. Dry Fire tab
═══════════════════════════════════════════════════════════════ */

/* ── CLICK CALCULATOR ──────────────────────────────────────────
   Storage key and pistol preset data.
   offXmm > 0 → group is Right  → correct by moving sight Right
   offYmm > 0 → group is High   → correct by moving sight Down
─────────────────────────────────────────────────────────────── */
const PISTOL_KEY = 'p10_pistol_v1';

const PISTOL_PRESETS = {
  steyr:   { label: 'Steyr EVO 10 / LP10',       h: 1.2, v: 1.2 },
  morini:  { label: 'Morini CM 162EI / 200EI',    h: 1.0, v: 1.5 },
  pardini: { label: 'Pardini K12',                h: 1.8, v: 1.8 },
  walther: { label: 'Walther LP500',              h: 0.8, v: 0.8 },
  custom:  { label: 'Custom',                     h: 1.2, v: 1.2 },
};

function loadPistolPreset() {
  const saved = localStorage.getItem(PISTOL_KEY);
  if (!saved) return;
  try {
    const { key, customH, customV } = JSON.parse(saved);
    if (key && PISTOL_PRESETS[key]) {
      $('pistolPreset').value = key;
      if (key === 'custom') {
        if (customH) $('clickCustomH').value = customH;
        if (customV) $('clickCustomV').value = customV;
        $('clickCustomWrap').classList.remove('hidden');
      }
    }
  } catch { /* ignore corrupt data */ }
}

function savePistolPreset() {
  const key = $('pistolPreset').value;
  localStorage.setItem(PISTOL_KEY, JSON.stringify({
    key,
    customH: $('clickCustomH').value,
    customV: $('clickCustomV').value,
  }));
}

function getClickValues() {
  const key = $('pistolPreset').value;
  if (key === 'custom') {
    return {
      h: Math.max(0.1, parseFloat($('clickCustomH').value) || 1.2),
      v: Math.max(0.1, parseFloat($('clickCustomV').value) || 1.2),
    };
  }
  return PISTOL_PRESETS[key] || PISTOL_PRESETS.steyr;
}

/* Called from drawTarget() after MPI is computed */
function renderClickCalc(offXmm, offYmm) {
  const row = $('clickCalcRow');
  if (!row) return;

  const { h: horizClick, v: vertClick } = getClickValues();
  const hClicks = Math.round(Math.abs(offXmm) / horizClick);
  const vClicks = Math.round(Math.abs(offYmm) / vertClick);

  if (hClicks === 0 && vClicks === 0) {
    row.querySelector('.click-calc__result').textContent = 'Zeroed (0 clicks)';
    row.querySelector('.click-calc__result').className   = 'click-calc__result zeroed';
    return;
  }

  const hDir = offXmm > 0 ? 'Right' : 'Left';     // group right → sight right
  const vDir = offYmm > 0 ? 'Down'  : 'Up';        // group high  → sight down
  const parts = [];
  if (hClicks > 0) parts.push(`${hClicks} click${hClicks !== 1 ? 's' : ''} ${hDir}`);
  if (vClicks > 0) parts.push(`${vClicks} click${vClicks !== 1 ? 's' : ''} ${vDir}`);

  const el = row.querySelector('.click-calc__result');
  el.textContent = parts.join(' · ');
  el.className   = 'click-calc__result';
}

function bindClickCalcEvents() {
  $('pistolPreset').addEventListener('change', () => {
    const isCustom = $('pistolPreset').value === 'custom';
    $('clickCustomWrap').classList.toggle('hidden', !isCustom);
    savePistolPreset();
    drawTarget();   // re-render with updated click values
  });
  ['clickCustomH', 'clickCustomV'].forEach(id => {
    $(id).addEventListener('input', () => { savePistolPreset(); drawTarget(); });
  });
}

/* ── Patch drawTarget() to show/hide calc row and call renderClickCalc ──
   We extend the MPI branch of drawTarget by hooking into the
   existing dom.targetInfo update. The draw function already computes
   offXmm / offYmm — we pull them out into module-level vars. */
let _lastMPIX = null, _lastMPIY = null;

/* ── DRY FIRE ENGINE ───────────────────────────────────────────
   Storage key, state, AudioContext tones, phase sequencer.
─────────────────────────────────────────────────────────────── */
const DRYFIRE_KEY = 'p10_dryfire_v1';

const DF_PHASES = ['ready', 'aim', 'followthru', 'rest'];
const DF_PHASE_LABELS = {
  ready:        'READY',
  aim:          'LIFT & AIM',
  followthru:   'FOLLOW-THROUGH',
  rest:         'REST',
  sessionbreak: 'SESSION BREAK',
  complete:     'COMPLETE',
};

const dfState = {
  running:   false,
  paused:    false,
  phase:     'ready',
  secsLeft:  0,
  currentSet: 0,
  totalSets:  20,
  interval:   null,
  voiceOn:    false,
  muteOn:     false,
  sessions:   [],
  // Timing for log
  drillStartTime: null,
  completedSets:  0,
  totalHoldSecs:  0,
};

function loadDFSessions() {
  try {
    const raw = localStorage.getItem(DRYFIRE_KEY);
    if (raw) dfState.sessions = JSON.parse(raw);
  } catch { dfState.sessions = []; }
}
function saveDFSessions() {
  localStorage.setItem(DRYFIRE_KEY, JSON.stringify(dfState.sessions));
}

/* ── Web Audio beeps ─────────────────────────────────────────── */
let _audioCtx = null;
function getAudioCtx() {
  if (!_audioCtx) _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return _audioCtx;
}

function playBeep({ freq = 440, duration = 0.12, type = 'sine', volume = 1.0, delay = 0 } = {}) {
  if (dfState.muteOn) return;
  try {
    const ctx  = getAudioCtx();
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type      = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
    gain.gain.setValueAtTime(volume, ctx.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + duration);
    osc.start(ctx.currentTime + delay);
    osc.stop(ctx.currentTime + delay + duration + 0.05);
  } catch { /* AudioContext blocked — no-op */ }
}

// Play two oscillators simultaneously (dual-tone chime)
function playDualBeep({ freq1, freq2, type1 = 'triangle', type2 = 'square', duration = 0.18, volume = 1.0, delay = 0 } = {}) {
  if (dfState.muteOn) return;
  [{ freq: freq1, type: type1 }, { freq: freq2, type: type2 }].forEach(({ freq, type }) => {
    try {
      const ctx  = getAudioCtx();
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
      gain.gain.setValueAtTime(volume * 0.55, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + duration);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + duration + 0.05);
    } catch { /* no-op */ }
  });
}

const DF_CUES = {
  // Ready: single short beep
  ready: () => playBeep({ freq: 660, duration: 0.12, type: 'triangle', volume: 1.0 }),
  // Aim/Hold: crisp dual-tone chime 880 Hz + 1046 Hz
  aim: () => playDualBeep({ freq1: 880, freq2: 1046, duration: 0.20, volume: 1.0 }),
  // Follow-through: quick high tick
  followthru: () => playBeep({ freq: 1320, duration: 0.08, type: 'square', volume: 1.0 }),
  // Rest: 523 Hz triangle tone
  rest: () => playBeep({ freq: 523, duration: 0.28, type: 'triangle', volume: 1.0 }),
  // Session break: ascending 3-note chime
  sessionbreak: () => {
    [[0, 523], [0.22, 659], [0.44, 784]].forEach(([delay, freq]) =>
      playBeep({ freq, duration: 0.22, type: 'triangle', volume: 1.0, delay }));
  },
  // Complete: ascending 4-note chime
  complete: () => {
    [[0, 523], [0.18, 659], [0.36, 784], [0.54, 1047]].forEach(([delay, freq]) =>
      playBeep({ freq, duration: 0.22, type: 'triangle', volume: 1.0, delay }));
  },
};

function speakCue(text) {
  if (!dfState.voiceOn || dfState.muteOn) return;
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utt = new SpeechSynthesisUtterance(text);
  utt.rate   = 0.95;
  utt.volume = 1.0;
  window.speechSynthesis.speak(utt);
}

/* ── Drill configuration from inputs ────────────────────────── */
function getDFConfig() {
  return {
    prep:         Math.max(1, parseInt($('dfPrep').value)        || 15),
    aim:          Math.max(1, parseInt($('dfAim').value)         || 12),
    follow:       Math.max(0, parseInt($('dfFollow').value)      || 0),
    rest:         Math.max(1, parseInt($('dfRest').value)        || 60),
    sets:         Math.max(1, parseInt($('dfSets').value)        || 18),
    repsPerCycle: Math.max(1, parseInt($('dfRepsPerCycle').value) || 6),
    cycleBreak:   Math.max(0, parseInt($('dfCycleBreak').value)  || 180),
  };
}

function applyDFPreset(key) {
  const presets = {
    holding6x3: { prep: 15, aim: 12, follow: 0, rest: 60, sets: 18, repsPerCycle: 6, cycleBreak: 180 },
    trigger:    { prep:  5, aim: 12, follow: 3, rest: 15, sets: 20, repsPerCycle: 20, cycleBreak: 0 },
    endurance:  { prep:  5, aim: 45, follow: 5, rest: 15, sets: 10, repsPerCycle: 10, cycleBreak: 0 },
    finals:     { prep: 10, aim: 50, follow: 5, rest: 10, sets: 10, repsPerCycle: 10, cycleBreak: 0 },
  };
  const p = presets[key];
  if (!p) return;
  $('dfPrep').value         = p.prep;
  $('dfAim').value          = p.aim;
  $('dfFollow').value       = p.follow;
  $('dfRest').value         = p.rest;
  $('dfSets').value         = p.sets;
  $('dfRepsPerCycle').value = p.repsPerCycle;
  $('dfCycleBreak').value   = p.cycleBreak;
}

/* ── Ring progress SVG ───────────────────────────────────────── */
const RING_CIRCUMFERENCE = 2 * Math.PI * 52;   // 326.73

function updateDFRing(fraction, phase) {
  const ring = $('dfRingProgress');
  if (!ring) return;
  ring.style.strokeDashoffset = RING_CIRCUMFERENCE * (1 - Math.max(0, Math.min(1, fraction)));
  // Colour via parent class
  const card = $('dfPhaseRing');
  // Treat sessionbreak visually like rest (amber/warm colour)
  const ringPhase = phase === 'sessionbreak' ? 'rest' : phase;
  card.className = `df-phase-ring df-phase--${ringPhase}`;
}

/* ── Phase sequencer ─────────────────────────────────────────── */
function dfStartPhase(phase, durationSecs, setNum, totalSets) {
  dfState.phase    = phase;
  dfState.secsLeft = durationSecs;

  $('dfPhaseLabel').textContent = DF_PHASE_LABELS[phase] || phase.toUpperCase();
  $('dfPhaseSet').textContent   = phase === 'sessionbreak'
    ? `Cycle ${Math.floor((setNum - 1) / getDFConfig().repsPerCycle)} Complete`
    : `Set ${setNum} / ${totalSets}`;

  DF_CUES[phase]?.();

  const voiceMap = {
    ready:        'Ready',
    aim:          'Hold',
    followthru:   'Follow through',
    rest:         'Rest',
    sessionbreak: 'Session break, 3 minutes',
    complete:     'Practice complete',
  };
  const voiceText = voiceMap[phase];
  if (voiceText) speakCue(voiceText);

  updateDFRing(1, phase);
}

function dfTick() {
  if (!dfState.running || dfState.paused) return;
  const cfg = getDFConfig();

  dfState.secsLeft--;

  // SESSION BREAK: show MM:SS countdown
  if (dfState.phase === 'sessionbreak') {
    const mm = String(Math.floor(dfState.secsLeft / 60)).padStart(2, '0');
    const ss = String(dfState.secsLeft % 60).padStart(2, '0');
    $('dfPhaseSecs').textContent = `${mm}:${ss}`;
    updateDFRing(dfState.secsLeft / cfg.cycleBreak, 'sessionbreak');
    if (dfState.secsLeft > 0) return;
    // Break over — start next set
    dfState.currentSet++;
    dfStartPhase('ready', cfg.prep, dfState.currentSet, cfg.sets);
    return;
  }

  $('dfPhaseSecs').textContent = dfState.secsLeft;

  const phaseDur = {
    ready:      cfg.prep,
    aim:        cfg.aim,
    followthru: cfg.follow,
    rest:       cfg.rest,
  }[dfState.phase] || 1;
  updateDFRing(dfState.secsLeft / phaseDur, dfState.phase);

  if (dfState.secsLeft > 0) return;

  // ── Phase transition ────────────────────────────────────────
  if (dfState.phase === 'aim') {
    // Skip follow-through if set to 0
    if (cfg.follow === 0) {
      // Count the completed set now (follow-through skipped)
      dfState.completedSets++;
      dfState.totalHoldSecs += cfg.aim;
      // Check if drill is done
      if (dfState.completedSets >= cfg.sets) {
        dfDrillComplete();
        return;
      }
      // Check for cycle break BEFORE going to rest
      if (cfg.cycleBreak > 0 && dfState.completedSets % cfg.repsPerCycle === 0) {
        dfStartPhase('sessionbreak', cfg.cycleBreak, dfState.completedSets, cfg.sets);
      } else {
        dfStartPhase('rest', cfg.rest, dfState.currentSet, cfg.sets);
      }
    } else {
      dfStartPhase('followthru', cfg.follow, dfState.currentSet, cfg.sets);
    }
    return;
  }

  if (dfState.phase === 'followthru') {
    dfState.completedSets++;
    dfState.totalHoldSecs += cfg.aim;
    if (dfState.completedSets >= cfg.sets) {
      dfDrillComplete();
      return;
    }
    // Check for cycle break BEFORE going to rest
    if (cfg.cycleBreak > 0 && dfState.completedSets % cfg.repsPerCycle === 0) {
      dfStartPhase('sessionbreak', cfg.cycleBreak, dfState.completedSets, cfg.sets);
    } else {
      dfStartPhase('rest', cfg.rest, dfState.currentSet, cfg.sets);
    }
    return;
  }

  if (dfState.phase === 'rest') {
    dfState.currentSet++;
    dfStartPhase('ready', cfg.prep, dfState.currentSet, cfg.sets);
    return;
  }

  if (dfState.phase === 'ready') {
    dfStartPhase('aim', cfg.aim, dfState.currentSet, cfg.sets);
    return;
  }
}

function dfDrillComplete() {
  clearInterval(dfState.interval);
  dfState.running = false;
  dfState.phase   = 'complete';

  $('dfPhaseLabel').textContent = DF_PHASE_LABELS.complete;
  $('dfPhaseSecs').textContent  = '✓';
  $('dfPhaseSet').textContent   = `${dfState.completedSets} sets done`;
  $('dfStartBtn').disabled      = false;
  $('dfPauseBtn').disabled      = true;
  updateDFRing(1, 'complete');

  DF_CUES.complete();
  speakCue('Practice complete');

  // Log the session
  const cfg     = getDFConfig();
  const session = {
    id:          `df_${Date.now()}`,
    date:        new Date().toISOString().slice(0, 10),
    prep:        cfg.prep, aim: cfg.aim, follow: cfg.follow, rest: cfg.rest,
    repsPerCycle: cfg.repsPerCycle, cycleBreak: cfg.cycleBreak,
    totalSets:   cfg.sets,
    completed:   dfState.completedSets,
    totalHold:   dfState.totalHoldSecs,
    duration:    dfState.drillStartTime ? Math.round((Date.now() - dfState.drillStartTime) / 1000) : 0,
  };
  dfState.sessions.unshift(session);
  saveDFSessions();
  renderDFLog();
  showToast(`Drill complete — ${dfState.completedSets} sets logged`);
}

function dfStart() {
  if (dfState.running && !dfState.paused) return;
  if (dfState.paused) {
    // Resume
    dfState.paused  = false;
    dfState.running = true;
    $('dfStartBtn').disabled = true;
    $('dfPauseBtn').disabled = false;
    return;
  }
  // Fresh start
  const cfg = getDFConfig();
  dfState.running        = true;
  dfState.paused         = false;
  dfState.currentSet     = 1;
  dfState.completedSets  = 0;
  dfState.totalHoldSecs  = 0;
  dfState.drillStartTime = Date.now();
  dfState.totalSets      = cfg.sets;

  $('dfStartBtn').disabled = true;
  $('dfPauseBtn').disabled = false;
  $('dfPhaseSecs').textContent = cfg.prep;

  clearInterval(dfState.interval);
  dfStartPhase('ready', cfg.prep, 1, cfg.sets);
  dfState.interval = setInterval(dfTick, 1000);
}

function dfPause() {
  if (!dfState.running) return;
  dfState.paused  = !dfState.paused;
  $('dfPauseBtn').textContent  = dfState.paused ? '▶ Resume' : '⏸ Pause';
  $('dfStartBtn').disabled     = !dfState.paused;
}

function dfReset() {
  clearInterval(dfState.interval);
  dfState.running = false;
  dfState.paused  = false;
  dfState.phase   = 'ready';

  $('dfStartBtn').disabled     = false;
  $('dfPauseBtn').disabled     = true;
  $('dfPauseBtn').textContent  = '⏸ Pause';
  $('dfPhaseLabel').textContent = 'READY';
  $('dfPhaseSecs').textContent  = '—';
  $('dfPhaseSet').textContent   = 'Set — / —';
  updateDFRing(0, 'ready');
}

/* ── Render log ──────────────────────────────────────────────── */
function renderDFLog() {
  const list = $('dfLogList');
  if (!dfState.sessions.length) {
    list.innerHTML = `<div class="empty-state" style="padding:2rem 0">
      <div class="empty-state__icon">🔫</div>
      <div class="empty-state__text">No dry-fire sessions yet.</div></div>`;
    return;
  }
  list.innerHTML = dfState.sessions.map(s => {
    const dateStr = new Date(s.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    const mins    = Math.floor(s.duration / 60), secs = s.duration % 60;
    const dur     = s.duration ? `${mins}m ${secs}s` : '—';
    const holdMin = Math.floor(s.totalHold / 60), holdSec = s.totalHold % 60;
    const hold    = `${holdMin > 0 ? holdMin + 'm ' : ''}${holdSec}s hold`;
    return `<div class="df-log-item">
      <span class="df-log-item__date">${dateStr}</span>
      <span class="df-log-item__drill">${s.aim}s aim · ${s.rest}s rest</span>
      <div class="df-log-item__stats">
        <span class="df-log-stat">${s.completed}/${s.totalSets} sets</span>
        <span class="df-log-stat">${hold}</span>
        <span class="df-log-stat">${dur}</span>
      </div>
    </div>`;
  }).join('');
}

/* ── Bind dry-fire events ────────────────────────────────────── */
function bindDFEvents() {
  $('dfStartBtn').addEventListener('click', dfStart);
  $('dfPauseBtn').addEventListener('click', dfPause);
  $('dfResetBtn').addEventListener('click', dfReset);

  document.querySelectorAll('.df-preset-pill').forEach(btn =>
    btn.addEventListener('click', () => applyDFPreset(btn.dataset.preset)));

  $('dfVoiceBtn').addEventListener('click', () => {
    dfState.voiceOn = !dfState.voiceOn;
    $('dfVoiceBtn').classList.toggle('active', dfState.voiceOn);
  });
  $('dfMuteBtn').addEventListener('click', () => {
    dfState.muteOn = !dfState.muteOn;
    $('dfMuteBtn').classList.toggle('active', dfState.muteOn);
    $('dfMuteBtn').textContent = dfState.muteOn ? '🔇 Muted' : '🔔 Sound';
  });
  $('dfClearLogBtn').addEventListener('click', () => {
    if (!confirm('Clear all dry-fire sessions?')) return;
    dfState.sessions = [];
    saveDFSessions();
    renderDFLog();
    showToast('Dry-fire log cleared');
  });
}



/* ═══════════════════════════════════════════════════════════════
   SCAN TARGET — v3
   Client-side camera capture, pellet-hole CV, ISSF decimal
   scoring, interactive verification, series injection.
═══════════════════════════════════════════════════════════════ */

/* ── Scanner state (isolated from main match state) ─────────── */
const scan = {
  stream:      null,       // MediaStream
  facingMode:  'environment',
  detections:  [],         // [{ x, y, score, isInner10, removed }]  x,y in 0-1 fractions on 510px canvas
  imgBitmap:   null,       // captured ImageBitmap (510×510 normalised)
};

/* ── ISSF ring boundaries for decimal scoring (mm from centre)
   Identical to TARGET constants but duplicated for clarity.
   We use outward-gauge: effective radius = centre-to-hole-centre - pelletRadius.  */
const SCAN_RINGS = {
  pelletR: 2.25,
  cardMM:  170,
  // ringBoundaries[i] = outer radius in mm for score i (index 0..11)
  // index 11 = 10X inner boundary
  radii: [85, 77.75, 69.75, 61.75, 53.75, 45.75, 37.75, 29.75, 21.75, 13.75, 5.75, 2.5],
};

/* ── Decimal score from (dx,dy) in mm from card centre ──────── */
function scanDecimalScore(dxMM, dyMM) {
  const r    = Math.sqrt(dxMM * dxMM + dyMM * dyMM);
  const edge = Math.max(0, r - SCAN_RINGS.pelletR);  // inner edge of pellet

  if (edge <= SCAN_RINGS.radii[11]) return { score: 10.9, isInner10: true };

  for (let ring = 10; ring >= 1; ring--) {
    const outer = SCAN_RINGS.radii[ring];
    const inner = SCAN_RINGS.radii[ring + 1] ?? 0;
    if (edge <= outer) {
      const frac = 1 - (edge - inner) / (outer - inner);
      const dec  = Math.round(frac * 9) / 10;
      return { score: Math.min(10.9, +(ring - 1 + dec).toFixed(1)), isInner10: false };
    }
  }
  return { score: 0.0, isInner10: false };
}

/* ── Open / close modal ──────────────────────────────────────── */
function openScanModal() {
  $('scanModal').classList.remove('hidden');
  scanShowStep('view');
  startCamera();
}

function closeScanModal() {
  stopCamera();
  $('scanModal').classList.add('hidden');
  scan.detections = [];
  scan.imgBitmap  = null;
}

function scanShowStep(step) {
  $('scanStepView').classList.toggle('hidden', step !== 'view');
  $('scanStepVerify').classList.toggle('hidden', step !== 'verify');
}

/* ── Camera lifecycle ────────────────────────────────────────── */
async function startCamera() {
  stopCamera();
  const video     = $('scanVideo');
  const noCamera  = $('scanNoCamera');
  noCamera.classList.add('hidden');
  video.classList.remove('hidden');

  const constraints = {
    video: {
      facingMode: scan.facingMode,
      width:  { ideal: 1280 },
      height: { ideal: 1280 },
    },
    audio: false,
  };

  try {
    scan.stream = await navigator.mediaDevices.getUserMedia(constraints);
    video.srcObject = scan.stream;
  } catch (err) {
    video.classList.add('hidden');
    noCamera.classList.remove('hidden');
    // show upload as primary path
    showToast('Camera unavailable — upload a photo instead');
  }
}

function stopCamera() {
  if (scan.stream) {
    scan.stream.getTracks().forEach(t => t.stop());
    scan.stream = null;
  }
  const video = $('scanVideo');
  if (video) video.srcObject = null;
}

function flipCamera() {
  scan.facingMode = scan.facingMode === 'environment' ? 'user' : 'environment';
  startCamera();
}

/* ── Capture frame from live video ──────────────────────────── */
async function captureFrame() {
  const video = $('scanVideo');
  if (!video.srcObject && !video.videoWidth) return null;

  // Crop the centre square (the alignment frame = 80% of the view covers the card).
  // We normalise the full frame to 510×510 for analysis.
  const vw = video.videoWidth  || 640;
  const vh = video.videoHeight || 640;
  const side = Math.min(vw, vh);
  const ox   = (vw - side) / 2;
  const oy   = (vh - side) / 2;

  const tmp = document.createElement('canvas');
  tmp.width = tmp.height = 510;
  const tctx = tmp.getContext('2d');
  tctx.drawImage(video, ox, oy, side, side, 0, 0, 510, 510);
  return tmp;
}

/* ── Load an uploaded image into a 510×510 canvas ───────────── */
function loadUploadedImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const ox   = (img.width  - side) / 2;
      const oy   = (img.height - side) / 2;
      const tmp  = document.createElement('canvas');
      tmp.width  = tmp.height = 510;
      const tctx = tmp.getContext('2d');
      tctx.drawImage(img, ox, oy, side, side, 0, 0, 510, 510);
      URL.revokeObjectURL(img.src);
      resolve(tmp);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

/* ═══════════════════════════════════════════════════════════════
   COMPUTER VISION PIPELINE
   Input:  510×510 canvas, 3px ≡ 1mm
   Output: scan.detections[]

   The 510px canvas represents the full 170mm card.
   The alignment-frame SVG guides the user to fill the frame with
   the card, so pixel 0 ≡ left card edge, pixel 510 ≡ right edge.

   Scoring zones (px from centre at pixel 255,255):
     card half = 255px; pellet radius = 2.25×3 = 6.75px ≈ 7px
     ring radii in px = SCAN_RINGS.radii[i] × 3

   Detection strategy:
     Backlit holes (rings 7-10, black zone) → bright blobs
     Holes in white outer rings → dark blobs
   We run BOTH passes then merge, keeping blobs whose radius is
   within [3px, 14px] (1mm–4.7mm; pellet diam ≈ 13.5px).
═══════════════════════════════════════════════════════════════ */
const PX_PER_MM = 3;

function analyseCanvas(srcCanvas) {
  const W = 510, H = 510;
  const ctx  = srcCanvas.getContext('2d');
  const imgD = ctx.getImageData(0, 0, W, H);
  const data = imgD.data;

  /* ── 1. Grayscale luminance map ──────────────────────────── */
  const luma = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const p = i * 4;
    luma[i] = (data[p] * 77 + data[p+1] * 150 + data[p+2] * 29) >> 8;
  }

  /* ── 1b. Card validation — require black bullseye + cream outer ─
     Measure average luminance in two zones:
       inner  = aiming circle (r < 0.32 × half)   → must be dark  < 100
       outer  = cream card strip  (0.42–0.85 × half) → must be bright > 140
     Contrast (outer − inner) must exceed 55.
     If the check fails, return 0 detections with an explanatory flag. */
  {
    const half     = W / 2;      // 255
    const innerRsq = (0.32 * half) ** 2;
    const outerRlo = (0.42 * half) ** 2;
    const outerRhi = (0.85 * half) ** 2;
    let sumInner = 0, cntInner = 0, sumOuter = 0, cntOuter = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const dx = x - half, dy = y - half;
        const r2 = dx * dx + dy * dy;
        const l  = luma[y * W + x];
        if (r2 < innerRsq) { sumInner += l; cntInner++; }
        else if (r2 > outerRlo && r2 < outerRhi) { sumOuter += l; cntOuter++; }
      }
    }
    const avgInner = cntInner ? sumInner / cntInner : 128;
    const avgOuter = cntOuter ? sumOuter / cntOuter : 128;
    if (avgInner >= 100 || avgOuter <= 140 || (avgOuter - avgInner) <= 55) {
      // Not a target card — signal caller via special return value
      return { notATarget: true, detections: [] };
    }
  }

  /* ── 2. Auto-threshold (Otsu simplified) ─────────────────── */
  const hist = new Int32Array(256);
  for (let i = 0; i < luma.length; i++) hist[luma[i]]++;
  const total = luma.length;
  let sumB = 0, wB = 0, sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t];
  let maxVar = 0, threshold = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue;
    const wF = total - wB; if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const v  = wB * wF * (mB - mF) * (mB - mF);
    if (v > maxVar) { maxVar = v; threshold = t; }
  }

  /* ── 3. Restrict analysis region ─────────────────────────── */
  /* Only analyse the aiming circle region (rings 1-10) plus a margin,
     avoiding the alignment-frame SVG artefacts near the card border. */
  const cx = 255, cy = 255;
  const analysisRadiusPx = Math.round(SCAN_RINGS.radii[1] * PX_PER_MM);  // ring-1 outer = card edge

  /* ── 4a. Bright-blob mask (backlit holes in black zone) ───── */
  const brightMask = new Uint8Array(W * H);
  const brightT    = Math.min(threshold + 40, 230);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x - cx, dy = y - cy;
      if (dx*dx + dy*dy > analysisRadiusPx * analysisRadiusPx) continue;
      if (luma[y * W + x] > brightT) brightMask[y * W + x] = 1;
    }
  }

  /* ── 4b. Dark-blob mask (holes in white outer rings) ─────── */
  const darkMask = new Uint8Array(W * H);
  const darkT    = Math.max(threshold - 40, 30);
  /* Only look in white-ring region (outside ring-7 = aiming circle) */
  const aimingRingPx = Math.round(SCAN_RINGS.radii[7] * PX_PER_MM);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x - cx, dy = y - cy;
      const r2 = dx*dx + dy*dy;
      if (r2 <= aimingRingPx * aimingRingPx) continue;    // inside black zone — handled by bright
      if (r2 >  analysisRadiusPx * analysisRadiusPx) continue;
      if (luma[y * W + x] < darkT) darkMask[y * W + x] = 1;
    }
  }

  /* ── 5. Connected components (simple flood-fill) ─────────── */
  function findBlobs(mask) {
    const visited = new Uint8Array(W * H);
    const blobs   = [];
    const minR = 3, maxR = 14;  // px; pellet diam = 13.5px ≈ 4.5mm
    const minPx = Math.PI * minR * minR;
    const maxPx = Math.PI * maxR * maxR * 1.5;  // some tolerance

    for (let start = 0; start < W * H; start++) {
      if (!mask[start] || visited[start]) continue;
      // BFS
      const queue = [start];
      visited[start] = 1;
      const pixels = [];
      let head = 0;
      while (head < queue.length) {
        const idx = queue[head++];
        pixels.push(idx);
        const x = idx % W, y = (idx / W) | 0;
        const neighbours = [
          y > 0     ? idx - W : -1,
          y < H - 1 ? idx + W : -1,
          x > 0     ? idx - 1 : -1,
          x < W - 1 ? idx + 1 : -1,
        ];
        for (const n of neighbours) {
          if (n >= 0 && mask[n] && !visited[n]) {
            visited[n] = 1;
            queue.push(n);
          }
        }
      }
      if (pixels.length < minPx || pixels.length > maxPx) continue;
      // Centroid
      let sx = 0, sy = 0;
      for (const idx of pixels) { sx += idx % W; sy += (idx / W) | 0; }
      blobs.push({ bx: sx / pixels.length, by: sy / pixels.length, size: pixels.length });
    }
    return blobs;
  }

  const brightBlobs = findBlobs(brightMask);
  const darkBlobs   = findBlobs(darkMask);

  /* ── 6. Merge & deduplicate (min distance 10px ≈ 3.3mm) ──── */
  const allBlobs = [...brightBlobs, ...darkBlobs];
  const merged   = [];
  const used     = new Set();
  for (let i = 0; i < allBlobs.length; i++) {
    if (used.has(i)) continue;
    used.add(i);
    let bx = allBlobs[i].bx, by = allBlobs[i].by, n = 1;
    for (let j = i + 1; j < allBlobs.length; j++) {
      if (used.has(j)) continue;
      const ddx = allBlobs[j].bx - bx, ddy = allBlobs[j].by - by;
      if (ddx*ddx + ddy*ddy < 10*10) {
        bx = (bx * n + allBlobs[j].bx) / (n + 1);
        by = (by * n + allBlobs[j].by) / (n + 1);
        n++;
        used.add(j);
      }
    }
    merged.push({ bx, by });
  }

  /* ── 7. Score each blob ──────────────────────────────────── */
  const detections = [];
  for (const { bx, by } of merged) {
    const dxMM = (bx - cx) / PX_PER_MM;
    const dyMM = (by - cy) / PX_PER_MM;
    const { score, isInner10 } = scanDecimalScore(dxMM, dyMM);
    // Discard anything off the card or scored 0
    if (score <= 0) continue;
    detections.push({
      x:         bx / W,  // 0-1 fraction
      y:         by / H,
      score,
      isInner10,
      removed:   false,
    });
  }

  // Sort highest-score first
  detections.sort((a, b) => b.score - a.score);
  return detections;
}

/* ═══════════════════════════════════════════════════════════════
   VERIFICATION CANVAS
   Draws the captured image + numbered shot markers.
   User can tap to toggle removal or add new holes.
═══════════════════════════════════════════════════════════════ */
function renderVerifyCanvas() {
  const vc  = $('scanVerifyCanvas');
  if (!vc || !scan.imgBitmap) return;

  // ── Retina / HiDPI scaling ──────────────────────────────────
  const dpr     = Math.max(window.devicePixelRatio || 1, 2);
  const cssSize = vc.offsetWidth || 510;
  vc.width  = cssSize * dpr;
  vc.height = cssSize * dpr;
  const SIZE = cssSize;   // logical coordinate space

  const ctx = vc.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Draw captured image (imgBitmap is a 510×510 canvas — scale to cssSize)
  ctx.drawImage(scan.imgBitmap, 0, 0, SIZE, SIZE);

  // Dim overlay so markers stand out
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Draw ring guide overlays (subtle)
  ctx.save();
  const guideCx = SIZE / 2, guideCy = SIZE / 2;
  [7, 10].forEach(ring => {
    const r = SCAN_RINGS.radii[ring] * PX_PER_MM;
    ctx.beginPath(); ctx.arc(guideCx, guideCy, r, 0, Math.PI * 2);
    ctx.strokeStyle = ring === 7 ? 'rgba(255,220,80,0.4)' : 'rgba(108,99,255,0.4)';
    ctx.lineWidth = 1; ctx.stroke();
  });
  ctx.restore();

  // Draw each detection marker
  scan.detections.forEach((d, i) => {
    if (d.removed) return;
    const px = d.x * SIZE;
    const py = d.y * SIZE;
    const pelletPx = SCAN_RINGS.pelletR * PX_PER_MM;

    // Hole circle
    ctx.beginPath(); ctx.arc(px, py, pelletPx + 3, 0, Math.PI * 2);
    ctx.strokeStyle = d.isInner10 ? '#f5c842' :
                      d.score >= 9 ? '#6c63ff' :
                      d.score >= 7 ? '#60a5fa' : '#f87171';
    ctx.lineWidth = 2.5; ctx.stroke();

    // Filled centre dot
    ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2);
    ctx.fillStyle = ctx.strokeStyle; ctx.fill();

    // Number label
    ctx.fillStyle = '#fff';
    ctx.font = '700 11px Inter, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const label = d.score.toFixed(1);
    // badge background
    const tw = ctx.measureText(label).width + 6;
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.beginPath();
    ctx.roundRect(px - tw/2, py - pelletPx - 18, tw, 14, 3);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(label, px, py - pelletPx - 11);
  });

  renderShotChips();
  updateAddCount();
}

function renderShotChips() {
  const list = $('scanShotsList');
  list.innerHTML = '';
  const active = scan.detections.filter(d => !d.removed);
  if (!active.length) {
    list.innerHTML = `<span style="color:var(--text-3);font-size:0.8rem;">No shots detected</span>`;
    return;
  }
  scan.detections.forEach((d, i) => {
    const chip = document.createElement('span');
    chip.className = `scan-shot-chip${d.removed ? ' removed' : ''}`;
    chip.textContent = d.removed ? `✕ ${d.score.toFixed(1)}` : `#${i+1} ${d.score.toFixed(1)}`;
    chip.dataset.idx = i;
    chip.addEventListener('click', () => {
      scan.detections[i].removed = !scan.detections[i].removed;
      renderVerifyCanvas();
    });
    list.appendChild(chip);
  });
}

function updateAddCount() {
  const n = scan.detections.filter(d => !d.removed).length;
  $('scanAddCount').textContent = n;
  $('scanAddShotsBtn').disabled = n === 0;
}

/* Handle tap on verify canvas: toggle nearest or add new ──── */
function handleVerifyCanvasClick(e) {
  const vc   = $('scanVerifyCanvas');
  const rect = vc.getBoundingClientRect();
  const SIZE = 510;
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches ? e.touches[0].clientY : e.clientY;
  const px  = ((clientX - rect.left) / rect.width)  * SIZE;
  const py  = ((clientY - rect.top)  / rect.height) * SIZE;
  const fx  = px / SIZE;
  const fy  = py / SIZE;

  const pelletPx = SCAN_RINGS.pelletR * PX_PER_MM;
  const hitRadius = (pelletPx + 6) * (SIZE / rect.width);  // scale hit area to display size

  // Find nearest detection within tap radius
  let nearest = -1, nearestDist = Infinity;
  scan.detections.forEach((d, i) => {
    const ddx = d.x * SIZE - px, ddy = d.y * SIZE - py;
    const dist = Math.sqrt(ddx*ddx + ddy*ddy);
    if (dist < hitRadius && dist < nearestDist) {
      nearestDist = dist; nearest = i;
    }
  });

  if (nearest >= 0) {
    // Toggle removal
    scan.detections[nearest].removed = !scan.detections[nearest].removed;
  } else {
    // Add a new manual detection at this position
    const dxMM = (fx - 0.5) * SCAN_RINGS.cardMM;
    const dyMM = (fy - 0.5) * SCAN_RINGS.cardMM;
    const { score, isInner10 } = scanDecimalScore(dxMM, dyMM);
    if (score > 0) {
      scan.detections.push({ x: fx, y: fy, score, isInner10, removed: false });
    }
  }
  renderVerifyCanvas();
}

/* ── Inject confirmed shots into active match series ─────────── */
function addScannedShotsToMatch() {
  const confirmed = scan.detections.filter(d => !d.removed);
  if (!confirmed.length) { showToast('No shots to add'); return; }

  const { shots: totalAllowed } = cfg();
  let added = 0;
  for (const d of confirmed) {
    if (totalShots() >= totalAllowed) break;
    // Choose scoring mode: if integer match, round to nearest integer
    let scoreVal  = d.score;
    let isInner10 = d.isInner10;
    if (state.scoring === 'integer') {
      const rounded = Math.round(d.score);
      scoreVal  = rounded;
      isInner10 = rounded === 10 && d.score >= 10.5;  // 10.5+ rounds to 10X proxy
    }
    state.shots.push({
      score:     isInner10 ? 10 : scoreVal,
      isInner10,
      tx: d.x,
      ty: d.y,
    });
    added++;
  }

  renderAll();
  drawTarget();
  if (totalShots() >= cfg().shots) onMatchComplete();

  closeScanModal();
  showToast(`${added} shot${added !== 1 ? 's' : ''} added from scan`);
}

/* ── Run the full pipeline: capture → analyse → show verify ──── */
async function runCapture(srcCanvas) {
  if (!srcCanvas) { showToast('Nothing to capture'); return; }

  // Store a copy as the verification background image
  scan.imgBitmap = srcCanvas;

  // Run CV
  const result = analyseCanvas(srcCanvas);

  // Check for card validation failure
  if (result && result.notATarget) {
    scan.detections = [];
    $('scanVerifyHint').textContent =
      'No 10m target card detected — align the cream card in the square and black bullseye in the circle (or tap to mark manually).';
    scanShowStep('verify');
    requestAnimationFrame(() => renderVerifyCanvas());
    return;
  }

  scan.detections = result;   // plain array on success

  // Update verify hint
  const n = scan.detections.length;
  $('scanVerifyHint').textContent = n > 0
    ? `${n} hole${n !== 1 ? 's' : ''} detected — tap to add/remove · then confirm`
    : 'No holes detected — tap on the card to add shots manually';

  scanShowStep('verify');
  // Small delay so canvas is in DOM before drawing
  requestAnimationFrame(() => renderVerifyCanvas());
}

/* ── Bind scanner events ──────────────────────────────────────── */
function bindScanEvents() {
  $('scanTargetBtn').addEventListener('click', openScanModal);
  $('scanModalClose').addEventListener('click', closeScanModal);
  $('scanModal').addEventListener('click', e => {
    if (e.target === $('scanModal')) closeScanModal();
  });
  // Escape key closes the modal and stops camera
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('scanModal').classList.contains('hidden')) {
      closeScanModal();
    }
  });
  $('scanFlipBtn').addEventListener('click', flipCamera);

  $('scanCaptureBtn').addEventListener('click', async () => {
    const canvas = await captureFrame();
    await runCapture(canvas);
  });

  $('scanUploadInput').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = '';
    try {
      const canvas = await loadUploadedImage(file);
      await runCapture(canvas);
    } catch { showToast('Could not load image'); }
  });

  $('scanRetakeBtn').addEventListener('click', () => {
    scan.detections = [];
    scan.imgBitmap  = null;
    scanShowStep('view');
    startCamera();
  });

  $('scanAddShotsBtn').addEventListener('click', addScannedShotsToMatch);

  // Verify canvas: click + touch
  $('scanVerifyCanvas').addEventListener('click',      handleVerifyCanvasClick);
  $('scanVerifyCanvas').addEventListener('touchstart', e => {
    e.preventDefault(); handleVerifyCanvasClick(e);
  }, { passive: false });
}
