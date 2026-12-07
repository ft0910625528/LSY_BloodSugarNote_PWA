/* ═══════════════════════════════
   app.js — 血糖記錄本 App 邏輯 v2
═══════════════════════════════ */

// ── 常數 ──
const MEAL_LABELS = {
  breakfast: '🌅 早餐', lunch: '☀️ 午餐',
  dinner: '🌙 晚餐', bedtime: '😴 睡前', other: '其他'
};
const MEAL_ORDER = ['breakfast', 'lunch', 'dinner', 'bedtime', 'other'];

// ── State ──
let currentView = 'today';
let profile = {};
let recordsDays = 7;
let statsPeriod = 'week';
let insDosageVal = 4;
let medTab = 'insulin';
let recordsTypeFilter    = 'all';   // all / bs / med
let recordsMealFilter    = 'all';
let recordsMealTypeFilter = 'all';
let statsMealFilter      = 'all';
let statsMealTypeFilter  = 'all';
let editingBSId = null;
let editingMedId = null;
let editingMedType = null;
let statsChartType = 'line';
let _appInitialized = false;

// ── Helpers ──
function todayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDate(ds) {
  const d = new Date(ds + 'T00:00:00');
  return `${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日`;
}

function formatFullDate() {
  const d = new Date();
  const days = ['日','一','二','三','四','五','六'];
  return `${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日（星期${days[d.getDay()]}）`;
}

function bsColor(val, isBefore) {
  if (val < 70) return '#FF9500';
  if (isBefore) {
    return val <= 99 ? '#34C759' : val <= 125 ? '#FF9500' : '#FF3B30';
  }
  return val <= 139 ? '#34C759' : val <= 199 ? '#FF9500' : '#FF3B30';
}

function bsLabel(val, isBefore) {
  if (val < 70) return '偏低';
  if (isBefore) {
    return val <= 99 ? '正常' : val <= 125 ? '偏高' : '過高';
  }
  return val <= 139 ? '正常' : val <= 199 ? '偏高' : '過高';
}

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

let _toastTimer;
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.style.display = 'block';
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => t.style.display = 'none', 2000);
}

function $(id) { return document.getElementById(id); }

function nowTimeStr() {
  const d = new Date();
  return String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');
}

// ── Chip helpers ──
function setChip(groupId, val) {
  document.querySelectorAll(`#${groupId} .chip`).forEach(c => {
    c.classList.toggle('active', c.dataset.val === val);
  });
}

function getChip(groupId) {
  const a = document.querySelector(`#${groupId} .chip.active`);
  return a ? a.dataset.val : null;
}

function initChipGroup(groupId) {
  document.querySelectorAll(`#${groupId} .chip`).forEach(c => {
    c.addEventListener('click', () => {
      document.querySelectorAll(`#${groupId} .chip`).forEach(x => x.classList.remove('active'));
      c.classList.add('active');
    });
  });
}

// ── Navigation ──
function switchTab(view) {
  if (currentView === view) return;
  currentView = view;
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  $('view-' + view).classList.add('active');
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelector(`.tab-btn[data-view="${view}"]`).classList.add('active');
  const titles = { today:'今日記錄', records:'記錄明細', stats:'統計分析', visits:'就診管理', profile:'個人設定' };
  $('nav-title').textContent = titles[view] || view;
  loadView(view);
}

function loadView(view) {
  if (view === 'today') loadToday();
  else if (view === 'records') loadRecords();
  else if (view === 'stats') loadStats();
  else if (view === 'visits') loadVisits();
  else if (view === 'profile') loadProfile();
}

// ══════════════════════════════
// TODAY VIEW
// ══════════════════════════════
async function loadToday() {
  const today = todayStr();
  $('today-date').textContent = formatFullDate();

  const [bsRecs, insRecs] = await Promise.all([
    DB.getAll('blood_sugar', 'date', IDBKeyRange.only(today)),
    DB.getAll('insulin', 'date', IDBKeyRange.only(today)),
  ]);

  const list  = $('today-list');
  const empty = $('today-empty');
  const avgW  = $('today-avg-wrap');

  if (!bsRecs.length && !insRecs.length) {
    list.innerHTML = '';
    empty.style.display = 'block';
    avgW.style.display  = 'none';
    return;
  }

  empty.style.display = 'none';

  if (bsRecs.length) {
    const avg = bsRecs.reduce((s, r) => s + r.value, 0) / bsRecs.length;
    $('today-avg-value').textContent = Math.round(avg * 10) / 10;
    avgW.style.display = 'block';
  } else {
    avgW.style.display = 'none';
  }

  let html = '';
  for (const meal of MEAL_ORDER) {
    const recs = bsRecs.filter(r => r.meal_time === meal);
    if (!recs.length) continue;
    html += `<div class="meal-group">
      <div class="meal-group-title">${MEAL_LABELS[meal] || meal}</div>`;
    for (const r of recs) {
      const col = bsColor(r.value, r.meal_type === 'before');
      const lbl = bsLabel(r.value, r.meal_type === 'before');
      html += `<div class="record-card">
        <div class="record-bar" style="background:${col}"></div>
        <div class="record-content">
          <div class="record-type">${r.meal_type === 'before' ? '飯前' : '飯後'}${r.time ? '  ·  ' + r.time : ''}</div>
          <div class="record-value" style="color:${col}">${r.value}<span class="record-unit"> mg/dL</span></div>
          ${r.notes ? `<div class="record-notes">${r.notes}</div>` : ''}
        </div>
        <div class="record-actions">
          <span class="status-pill" style="background:${col}">${lbl}</span>
          <button class="record-edit-btn" onclick="editBS('${r.id}')">✏️</button>
          <button class="record-delete-btn" onclick="deleteBSRecord('${r.id}')">🗑</button>
        </div>
      </div>`;
    }
    html += '</div>';
  }

  if (insRecs.length) {
    html += `<div class="meal-group"><div class="meal-group-title">💉 今日胰島素</div>`;
    for (const r of insRecs) {
      html += `<div class="insulin-card">
        <span class="insulin-icon">💉</span>
        <div style="flex:1;min-width:0">
          <div class="insulin-name">${r.name}${r.category ? '　<span style="font-size:12px;color:#FF9500;font-weight:normal">'+r.category+'</span>' : ''}</div>
          <div class="insulin-dose">${r.dosage} U${r.time ? '  ·  ' + r.time : ''}${r.meal_time ? '  ·  ' + (MEAL_LABELS[r.meal_time]||r.meal_time) : ''}</div>
        </div>
        <div class="record-actions-sm">
          <button class="record-edit-btn" onclick="editMed('insulin','${r.id}')">✏️</button>
          <button class="record-delete-btn" onclick="deleteMedRecord('insulin','${r.id}')">🗑</button>
        </div>
      </div>`;
    }
    html += '</div>';
  }

  list.innerHTML = html;
}

async function deleteBSRecord(id) {
  if (!confirm('確定要刪除此筆記錄？')) return;
  await DB.remove('blood_sugar', id);
  if (currentView === 'today') loadToday();
  if (currentView === 'records') loadRecords();
  showToast('已刪除');
}

async function deleteMedRecord(type, id) {
  if (!confirm('確定要刪除此筆用藥記錄？')) return;
  const store = type === 'insulin' ? 'insulin' : 'medications';
  await DB.remove(store, id);
  if (currentView === 'today') loadToday();
  if (currentView === 'records') loadRecords();
  showToast('已刪除');
}

// ══════════════════════════════
// FILTER ONCLICK HANDLERS
// ══════════════════════════════
function onRecordTypeClick(btn) {
  document.querySelectorAll('#record-type-filter .filter-chip').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  recordsTypeFilter = btn.dataset.rtype;
  document.getElementById('meal-type-filter-row').style.display = recordsTypeFilter === 'med' ? 'none' : '';
  loadRecords();
}
function onMealFilterClick(btn) {
  document.querySelectorAll('#meal-filter .filter-chip').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  recordsMealFilter = btn.dataset.meal;
  loadRecords();
}
function onMealTypeFilterClick(btn) {
  document.querySelectorAll('#meal-type-filter .filter-chip').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  recordsMealTypeFilter = btn.dataset.type;
  loadRecords();
}
function onStatsMealFilterClick(btn) {
  document.querySelectorAll('#stats-meal-filter .filter-chip').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  statsMealFilter = btn.dataset.meal;
  loadStats();
}
function onStatsMealTypeFilterClick(btn) {
  document.querySelectorAll('#stats-meal-type-filter .filter-chip').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  statsMealTypeFilter = btn.dataset.type;
  loadStats();
}

// ══════════════════════════════
// RECORDS VIEW
// ══════════════════════════════
async function loadRecords() {
  const endDate = todayStr();
  const startDate = recordsDays > 0 ? daysAgo(recordsDays) : ($('range-start').value || daysAgo(30));
  const endQ = recordsDays > 0 ? endDate : ($('range-end').value || endDate);

  const [bsRecs, insRecs, medRecs] = await Promise.all([
    DB.getAll('blood_sugar', 'date', IDBKeyRange.bound(startDate, endQ)),
    DB.getAll('insulin', 'date', IDBKeyRange.bound(startDate, endQ)),
    DB.getAll('medications', 'date', IDBKeyRange.bound(startDate, endQ)),
  ]);

  const rtf = recordsTypeFilter;
  const mf  = recordsMealFilter;
  const mtf = recordsMealTypeFilter;

  const filteredBS = (rtf === 'med') ? [] : bsRecs
    .filter(r => mf  === 'all' || r.meal_time === mf)
    .filter(r => mtf === 'all' || r.meal_type === mtf);
  const filteredIns = (rtf === 'bs') ? [] :
    insRecs.filter(r => mf === 'all' || r.meal_time === mf);
  const filteredMed = (rtf === 'bs' || mf !== 'all') ? [] : medRecs;

  // Stats
  const statsEl = $('records-stats');
  if (filteredBS.length) {
    const vals = filteredBS.map(r => r.value);
    const avg = vals.reduce((s,v) => s+v, 0) / vals.length;
    const mn = Math.min(...vals);
    const mx = Math.max(...vals);
    statsEl.innerHTML = `
      <div class="stat-card"><div class="stat-card-value" style="color:${bsColor(avg)}">${Math.round(avg*10)/10}</div><div class="stat-card-label">平均值</div></div>
      <div class="stat-card"><div class="stat-card-value" style="color:${bsColor(mn)}">${mn}</div><div class="stat-card-label">最低值</div></div>
      <div class="stat-card"><div class="stat-card-value" style="color:${bsColor(mx)}">${mx}</div><div class="stat-card-label">最高值</div></div>`;
  } else {
    statsEl.innerHTML = '';
  }

  const allRecs = [
    ...filteredBS.map(r => ({...r, _type:'bs'})),
    ...filteredIns.map(r => ({...r, _type:'insulin'})),
    ...filteredMed.map(r => ({...r, _type:'oral'})),
  ];

  // 依日期+時間升冪排列
  allRecs.sort((a, b) => {
    const da = (a.date||'') + 'T' + (a.time||'00:00');
    const db = (b.date||'') + 'T' + (b.time||'00:00');
    return da.localeCompare(db);
  });

  const listEl = $('records-list');
  if (!allRecs.length) {
    listEl.innerHTML = `<div class="empty-state"><div class="empty-icon">📋</div><div class="empty-text">此期間無記錄</div></div>`;
    return;
  }

  const groups = {};
  for (const r of allRecs) { (groups[r.date] = groups[r.date] || []).push(r); }

  listEl.innerHTML = Object.keys(groups).sort().map(date => `
    <div class="date-group">
      <div class="date-group-title">${formatDate(date)}</div>
      ${groups[date].map(renderRecordCard).join('')}
    </div>
  `).join('');
}

function renderRecordCard(r) {
  if (r._type === 'bs') {
    const col = bsColor(r.value, r.meal_type === 'before');
    return `<div class="record-card">
      <div class="record-bar" style="background:${col}"></div>
      <div class="record-content">
        <div class="record-type">${MEAL_LABELS[r.meal_time]||''} · ${r.meal_type==='before'?'飯前':'飯後'}${r.time?'  ·  '+r.time:''}</div>
        <div class="record-value" style="color:${col}">${r.value}<span class="record-unit"> mg/dL</span></div>
        ${r.notes?`<div class="record-notes">${r.notes}</div>`:''}
      </div>
      <div class="record-actions">
        <span class="status-pill" style="background:${col}">${bsLabel(r.value,r.meal_type==='before')}</span>
        <button class="record-edit-btn" onclick="editBS('${r.id}')">✏️</button>
        <button class="record-delete-btn" onclick="deleteBSRecord('${r.id}')">🗑</button>
      </div>
    </div>`;
  }
  if (r._type === 'insulin') {
    return `<div class="record-card">
      <div class="record-bar" style="background:#9C27B0"></div>
      <div class="record-content">
        <div class="record-type">💉 胰島素${r.time?'  ·  '+r.time:''}</div>
        <div class="record-value" style="color:#9C27B0;font-size:16px">${r.name}${r.category?` <span style="font-size:12px;color:#FF9500">${r.category}</span>`:''}</div>
        <div class="record-notes">${r.dosage} U${r.meal_time?' · '+(MEAL_LABELS[r.meal_time]||r.meal_time):''}</div>
      </div>
      <div class="record-actions">
        <button class="record-edit-btn" onclick="editMed('insulin','${r.id}')">✏️</button>
        <button class="record-delete-btn" onclick="deleteMedRecord('insulin','${r.id}')">🗑</button>
      </div>
    </div>`;
  }
  if (r._type === 'oral') {
    return `<div class="record-card">
      <div class="record-bar" style="background:#FF6B35"></div>
      <div class="record-content">
        <div class="record-type">💊 口服藥${r.time?'  ·  '+r.time:''}</div>
        <div class="record-value" style="color:#FF6B35;font-size:16px">${r.name}</div>
        ${r.dosage?`<div class="record-notes">${r.dosage}</div>`:''}
      </div>
      <div class="record-actions">
        <button class="record-edit-btn" onclick="editMed('oral','${r.id}')">✏️</button>
        <button class="record-delete-btn" onclick="deleteMedRecord('oral','${r.id}')">🗑</button>
      </div>
    </div>`;
  }
  return '';
}

// ══════════════════════════════
// STATS VIEW
// ══════════════════════════════
async function loadStats() {
  const endDate = todayStr();
  const days = statsPeriod === 'week' ? 6 : statsPeriod === 'month' ? 29 : 89;
  const startDate = daysAgo(days);
  const all = await DB.getAll('blood_sugar', 'date', IDBKeyRange.bound(startDate, endDate));
  const records = all
    .filter(r => statsMealFilter   === 'all' || r.meal_time === statsMealFilter)
    .filter(r => statsMealTypeFilter === 'all' || r.meal_type === statsMealTypeFilter);
  drawChart(records);
  renderMealStats(records);
  renderAISuggestion(records);
}

function drawChart(records) {
  if (statsChartType === 'bar') drawBarChart(records);
  else if (statsChartType === 'trend') drawTrendChart(records);
  else drawLineChart(records);
}

function _setupCanvas() {
  const canvas = $('chart-trend');
  const DPR = window.devicePixelRatio || 1;
  const W = canvas.parentElement.clientWidth - 32;
  const H = 180;
  canvas.width  = W * DPR;
  canvas.height = H * DPR;
  canvas.style.width  = W + 'px';
  canvas.style.height = H + 'px';
  const ctx = canvas.getContext('2d');
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  return { ctx, W, H };
}

function _buildPts(records) {
  const byDate = {};
  for (const r of records) { (byDate[r.date] = byDate[r.date]||[]).push(r.value); }
  return Object.keys(byDate).sort().map(d => ({
    date: d,
    avg: byDate[d].reduce((s,v)=>s+v,0)/byDate[d].length,
  }));
}

function _noDataMsg(ctx, W, H) {
  ctx.fillStyle = '#999'; ctx.font = '14px -apple-system';
  ctx.textAlign = 'center'; ctx.fillText('此期間無資料', W/2, H/2);
}

function _drawGridAndZone(ctx, W, pad, cW, minV, maxV, yS) {
  ctx.strokeStyle = '#E5E5EA'; ctx.lineWidth = 1;
  [70, 140, 180, 250].forEach(v => {
    if (v < minV || v > maxV) return;
    const y = yS(v);
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W-pad.r, y); ctx.stroke();
    ctx.fillStyle = '#AAA'; ctx.font = '10px -apple-system'; ctx.textAlign = 'right';
    ctx.fillText(v, pad.l - 4, y + 3);
  });
  const tz1 = Math.min(maxV, 140), tz0 = Math.max(minV, 70);
  if (tz1 > tz0) {
    ctx.fillStyle = 'rgba(52,199,89,0.1)';
    ctx.fillRect(pad.l, yS(tz1), cW, yS(tz0)-yS(tz1));
  }
}

function _drawXLabels(ctx, pts, H, xS) {
  ctx.fillStyle='#999'; ctx.font='10px -apple-system'; ctx.textAlign='center';
  const step = Math.max(1, Math.ceil(pts.length/6));
  pts.forEach((p,i) => {
    if (i%step===0 || i===pts.length-1) {
      const d=new Date(p.date+'T00:00:00');
      ctx.fillText(`${d.getMonth()+1}/${d.getDate()}`, xS(i), H-6);
    }
  });
}

function drawLineChart(records) {
  const { ctx, W, H } = _setupCanvas();
  if (!records.length) { _noDataMsg(ctx, W, H); return; }

  const pts = _buildPts(records);
  const pad = { l:36, r:12, t:14, b:28 };
  const cW = W - pad.l - pad.r;
  const cH = H - pad.t - pad.b;
  const avgs = pts.map(p=>p.avg);
  const minV = Math.max(0, Math.min(...avgs) - 20);
  const maxV = Math.max(...avgs) + 30;

  const xS = i => pad.l + (pts.length < 2 ? cW/2 : i/(pts.length-1)*cW);
  const yS = v => pad.t + cH - ((v-minV)/(maxV-minV))*cH;

  _drawGridAndZone(ctx, W, pad, cW, minV, maxV, yS);

  if (pts.length > 1) {
    ctx.beginPath(); ctx.strokeStyle = '#2196F3'; ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    pts.forEach((p,i) => i ? ctx.lineTo(xS(i),yS(p.avg)) : ctx.moveTo(xS(i),yS(p.avg)));
    ctx.stroke();
  }

  pts.forEach((p,i) => {
    const x=xS(i), y=yS(p.avg);
    ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI*2);
    ctx.fillStyle = bsColor(p.avg); ctx.fill();
    ctx.strokeStyle = 'white'; ctx.lineWidth = 1.5; ctx.stroke();
  });

  _drawXLabels(ctx, pts, H, xS);
}

function drawBarChart(records) {
  const { ctx, W, H } = _setupCanvas();
  if (!records.length) { _noDataMsg(ctx, W, H); return; }

  const pts = _buildPts(records);
  const pad = { l:36, r:12, t:20, b:28 };
  const cW = W - pad.l - pad.r;
  const cH = H - pad.t - pad.b;
  const minV = 0;
  const maxV = Math.max(...pts.map(p=>p.avg), 200) + 20;

  const xS = i => pad.l + (pts.length < 2 ? cW/2 : i/(pts.length-1)*cW);
  const yS = v => pad.t + cH - ((v-minV)/(maxV-minV))*cH;
  const barW = Math.max(4, Math.min(28, cW / (pts.length||1) * 0.6));

  _drawGridAndZone(ctx, W, pad, cW, minV, maxV, yS);

  pts.forEach((p, i) => {
    const x = xS(i);
    const col = bsColor(p.avg);
    const top = yS(p.avg);
    const bot = yS(minV);
    ctx.fillStyle = col + 'CC';
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(x - barW/2, top, barW, bot - top, [3,3,0,0]);
    } else {
      ctx.rect(x - barW/2, top, barW, bot - top);
    }
    ctx.fill();
    ctx.fillStyle = col;
    ctx.font = '9px -apple-system'; ctx.textAlign = 'center';
    ctx.fillText(Math.round(p.avg), x, top - 3);
  });

  _drawXLabels(ctx, pts, H, xS);
}

function drawTrendChart(records) {
  const { ctx, W, H } = _setupCanvas();
  if (!records.length) { _noDataMsg(ctx, W, H); return; }

  const pts = _buildPts(records);
  const pad = { l:36, r:12, t:14, b:28 };
  const cW = W - pad.l - pad.r;
  const cH = H - pad.t - pad.b;
  const avgs = pts.map(p=>p.avg);
  const minV = Math.max(0, Math.min(...avgs) - 20);
  const maxV = Math.max(...avgs) + 30;

  const xS = i => pad.l + (pts.length < 2 ? cW/2 : i/(pts.length-1)*cW);
  const yS = v => pad.t + cH - ((v-minV)/(maxV-minV))*cH;

  _drawGridAndZone(ctx, W, pad, cW, minV, maxV, yS);

  // 原始折線（淡色）
  if (pts.length > 1) {
    ctx.beginPath(); ctx.strokeStyle = 'rgba(33,150,243,0.3)'; ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.setLineDash([3,3]);
    pts.forEach((p,i) => i ? ctx.lineTo(xS(i),yS(p.avg)) : ctx.moveTo(xS(i),yS(p.avg)));
    ctx.stroke(); ctx.setLineDash([]);
  }

  // 移動平均趨勢線（window=3）
  const wn = Math.min(3, pts.length);
  const maPts = pts.map((p, i) => {
    const start = Math.max(0, i - Math.floor(wn/2));
    const end = Math.min(pts.length, start + wn);
    const slice = pts.slice(start, end);
    return { date: p.date, avg: slice.reduce((s,x)=>s+x.avg,0)/slice.length };
  });

  if (maPts.length > 1) {
    ctx.beginPath(); ctx.strokeStyle = '#FF9500'; ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    maPts.forEach((p,i) => i ? ctx.lineTo(xS(i),yS(p.avg)) : ctx.moveTo(xS(i),yS(p.avg)));
    ctx.stroke();
  }

  maPts.forEach((p,i) => {
    const x=xS(i), y=yS(p.avg);
    ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI*2);
    ctx.fillStyle = '#FF9500'; ctx.fill();
    ctx.strokeStyle = 'white'; ctx.lineWidth = 1.5; ctx.stroke();
  });

  _drawXLabels(ctx, pts, H, xS);
}

function renderMealStats(records) {
  const meals = { breakfast:[], lunch:[], dinner:[], bedtime:[] };
  for (const r of records) { if (meals[r.meal_time]) meals[r.meal_time].push(r.value); }

  const rows = Object.entries(meals)
    .filter(([,v]) => v.length)
    .map(([meal, vals]) => ({
      meal,
      avg: vals.reduce((s,v)=>s+v,0)/vals.length,
      min: Math.min(...vals), max: Math.max(...vals), count: vals.length
    }));

  const el = $('meal-stats-table');
  if (!rows.length) { el.innerHTML = '<div style="color:#999;text-align:center;padding:16px">無資料</div>'; return; }

  el.innerHTML = `<table class="stats-table">
    <thead><tr><th>餐別</th><th>平均</th><th>最低</th><th>最高</th><th>次數</th></tr></thead>
    <tbody>${rows.map(r=>`
      <tr>
        <td>${MEAL_LABELS[r.meal]||r.meal}</td>
        <td style="color:${bsColor(r.avg)};font-weight:600">${Math.round(r.avg)}</td>
        <td style="color:${bsColor(r.min)}">${r.min}</td>
        <td style="color:${bsColor(r.max)}">${r.max}</td>
        <td style="color:#999">${r.count}</td>
      </tr>`).join('')}
    </tbody></table>`;
}

function renderAISuggestion(records) {
  const el = $('ai-suggestion');
  if (records.length < 3) { el.style.display = 'none'; return; }

  const vals = records.map(r=>r.value);
  const avg = vals.reduce((s,v)=>s+v,0)/vals.length;
  const highPct = Math.round(vals.filter(v=>v>180).length/vals.length*100);
  const lowPct  = Math.round(vals.filter(v=>v<70).length/vals.length*100);

  const tips = [];
  if (avg > 180)      tips.push('近期平均血糖偏高，建議與醫師討論是否調整用藥或飲食計畫。');
  else if (avg > 140) tips.push('平均血糖略高，建議注意飲食，減少精緻澱粉及含糖飲料。');
  else                tips.push('血糖控制良好，請維持目前的飲食與運動習慣！');

  if (highPct > 30) tips.push(`本期間 ${highPct}% 的記錄超過 180 mg/dL，建議增加測量頻率。`);
  if (lowPct > 10)  tips.push(`本期間 ${lowPct}% 的記錄低於 70 mg/dL，請隨身攜帶糖果備用。`);

  el.style.display = 'block';
  $('ai-text').innerHTML = tips.map(t=>`• ${t}`).join('<br>');
}

// ══════════════════════════════
// VISITS VIEW
// ══════════════════════════════
async function loadVisits() {
  const visits = await DB.getAll('doctor_visits');
  visits.sort((a,b) => b.visit_date.localeCompare(a.visit_date));

  const today = todayStr();
  const upcoming = visits.filter(v=>v.next_date && v.next_date >= today)
    .sort((a,b)=>a.next_date.localeCompare(b.next_date));

  const banner = $('next-visit-banner');
  if (upcoming.length) {
    const v = upcoming[0];
    const days = Math.round((new Date(v.next_date)-new Date())/86400000);
    banner.style.display = 'block';
    banner.innerHTML = `<strong>📅 下次回診提醒</strong>
      ${formatDate(v.next_date)}${v.doctor ? ' · ' + v.doctor + ' 醫師' : ''}
      ${days===0?'（今天！）':days===1?'（明天）':`（還有 ${days} 天）`}`;
  } else {
    banner.style.display = 'none';
  }

  const listEl  = $('visits-list');
  const emptyEl = $('visits-empty');

  if (!visits.length) {
    listEl.innerHTML = '';
    emptyEl.style.display = 'block';
    return;
  }
  emptyEl.style.display = 'none';

  listEl.innerHTML = visits.map(v => `
    <div class="visit-card">
      <div class="visit-card-header">
        🏥 ${formatDate(v.visit_date)}${v.doctor?' · '+v.doctor+' 醫師':''}
        <button class="visit-delete-btn" onclick="deleteVisit('${v.id}')">🗑</button>
      </div>
      ${(v.hba1c||v.weight||v.bp_sys) ? `<div class="visit-metrics">
        ${v.hba1c?`<div class="visit-metric"><div class="visit-metric-label">HbA1c</div><div class="visit-metric-val">${v.hba1c}%</div></div>`:''}
        ${v.weight?`<div class="visit-metric"><div class="visit-metric-label">體重</div><div class="visit-metric-val">${v.weight} kg</div></div>`:''}
        ${v.bp_sys?`<div class="visit-metric"><div class="visit-metric-label">血壓</div><div class="visit-metric-val">${v.bp_sys}/${v.bp_dia}</div></div>`:''}
      </div>` : ''}
      ${v.notes?`<div class="visit-notes-text">📝 ${v.notes}</div>`:''}
      ${v.next_date?`<div class="visit-next">📅 下次回診：${formatDate(v.next_date)}</div>`:''}
    </div>`).join('');
}

async function deleteVisit(id) {
  if (!confirm('確定要刪除此筆就診記錄？')) return;
  await DB.remove('doctor_visits', id);
  loadVisits();
  showToast('已刪除');
}

// ══════════════════════════════
// PROFILE VIEW
// ══════════════════════════════
async function loadProfile() {
  const p = await DB.get('profile', 'main') || {};
  profile = p;
  $('p-name').value     = p.name     || '';
  $('p-birthday').value = p.birthday || '';
  $('p-gender').value   = p.gender   || '';
  $('p-diabetes').value = p.diabetes || '';
  $('p-doctor').value   = p.doctor   || '';
  $('p-hospital').value = p.hospital || '';
  $('p-target-before-min').value = p.target_before_min ?? 70;
  $('p-target-before-max').value = p.target_before_max ?? 99;
  $('p-target-after-min').value  = p.target_after_min  ?? 70;
  $('p-target-after-max').value  = p.target_after_max  ?? 139;
}

async function saveProfile(e) {
  e.preventDefault();
  const v = id => $(id).value;
  const p = {
    id: 'main',
    name:              v('p-name'),
    birthday:          v('p-birthday'),
    gender:            v('p-gender'),
    diabetes:          v('p-diabetes'),
    doctor:            v('p-doctor'),
    hospital:          v('p-hospital'),
    target_before_min: +v('p-target-before-min') || 70,
    target_before_max: +v('p-target-before-max') || 99,
    target_after_min:  +v('p-target-after-min')  || 70,
    target_after_max:  +v('p-target-after-max')  || 139,
  };
  await DB.save('profile', p);
  profile = p;
  const navUser = document.getElementById('nav-user');
  if (navUser && p.name) navUser.textContent = p.name;
  showToast('設定已儲存 ✓');
}

// ══════════════════════════════
// ADD / EDIT BLOOD SUGAR MODAL
// ══════════════════════════════
function openAddBS() {
  editingBSId = null;
  $('modal-add-bs-title').textContent = '新增血糖記錄';
  $('bs-date').value = todayStr();
  $('bs-time').value = nowTimeStr();
  setChip('bs-meal-time', 'breakfast');
  setChip('bs-meal-type', 'before');
  $('bs-value').value = '';
  $('bs-notes').value = '';
  $('bs-status-badge').style.display = 'none';
  $('modal-add-bs').style.display = 'flex';
  setTimeout(() => $('bs-value').focus(), 300);
}

async function editBS(id) {
  const r = await DB.get('blood_sugar', id);
  if (!r) return;
  editingBSId = id;
  $('modal-add-bs-title').textContent = '修改血糖記錄';
  $('bs-date').value = r.date;
  $('bs-time').value = r.time || '';
  setChip('bs-meal-time', r.meal_time);
  setChip('bs-meal-type', r.meal_type);
  $('bs-value').value = r.value;
  $('bs-notes').value = r.notes || '';
  const badge = $('bs-status-badge');
  badge.style.display = 'inline-block';
  badge.textContent   = bsLabel(r.value, r.meal_type === 'before');
  badge.style.background = bsColor(r.value, r.meal_type === 'before');
  $('modal-add-bs').style.display = 'flex';
}

function closeAddBS() {
  $('modal-add-bs').style.display = 'none';
  editingBSId = null;
}

async function saveBS() {
  const val = +$('bs-value').value;
  if (!val || val < 10 || val > 600) { showToast('請輸入有效血糖值 (10–600)'); return; }

  const record = {
    date:      $('bs-date').value,
    time:      $('bs-time').value,
    meal_time: getChip('bs-meal-time'),
    meal_type: getChip('bs-meal-type'),
    value:     val,
    notes:     $('bs-notes').value.trim(),
  };
  if (editingBSId !== null) record.id = editingBSId;

  await DB.save('blood_sugar', record);
  closeAddBS();
  showToast(editingBSId !== null ? '記錄已更新 ✓' : '記錄已儲存 ✓');
  if (currentView === 'today')   loadToday();
  if (currentView === 'records') loadRecords();
}

// ══════════════════════════════
// ADD / EDIT MEDICATION MODAL
// ══════════════════════════════
function openAddMed() {
  editingMedId   = null;
  editingMedType = null;
  $('modal-add-med-title').textContent = '新增用藥記錄';
  const t = nowTimeStr();
  $('ins-date').value  = todayStr();
  $('ins-time').value  = t;
  $('oral-date').value = todayStr();
  $('oral-time').value = t;
  insDosageVal = 4;
  $('ins-dosage').textContent = insDosageVal;
  $('ins-name-custom').value  = '';
  $('oral-name').value        = '';
  $('oral-dosage').value      = '';
  setChip('ins-name-chips', 'RYZODEG(諾胰得)');
  setChip('ins-category', '預混');
  setChip('ins-meal-time', 'breakfast');
  setChip('oral-timing', 'morning');
  switchMedTab('insulin');
  $('modal-add-med').style.display = 'flex';
}

async function editMed(type, id) {
  const store = type === 'insulin' ? 'insulin' : 'medications';
  const r = await DB.get(store, id);
  if (!r) return;
  editingMedId   = id;
  editingMedType = type;
  $('modal-add-med-title').textContent = '修改用藥記錄';

  if (type === 'insulin') {
    $('ins-date').value = r.date;
    $('ins-time').value = r.time || '';
    const chipMatch = document.querySelector(`#ins-name-chips .chip[data-val="${r.name}"]`);
    if (chipMatch) {
      setChip('ins-name-chips', r.name);
      $('ins-name-custom').value = '';
    } else {
      document.querySelectorAll('#ins-name-chips .chip').forEach(c => c.classList.remove('active'));
      $('ins-name-custom').value = r.name;
    }
    setChip('ins-category', r.category || '');
    insDosageVal = r.dosage || 4;
    $('ins-dosage').textContent = insDosageVal;
    setChip('ins-meal-time', r.meal_time || 'breakfast');
    switchMedTab('insulin');
  } else {
    $('oral-date').value  = r.date;
    $('oral-time').value  = r.time || '';
    $('oral-name').value  = r.name || '';
    $('oral-dosage').value = r.dosage || '';
    setChip('oral-timing', r.timing || 'morning');
    switchMedTab('oral');
  }
  $('modal-add-med').style.display = 'flex';
}

function closeAddMed() {
  $('modal-add-med').style.display = 'none';
  editingMedId   = null;
  editingMedType = null;
}

function switchMedTab(tab) {
  medTab = tab;
  document.querySelectorAll('.tab-pill').forEach(b => b.classList.toggle('active', b.dataset.tab===tab));
  $('med-panel-insulin').style.display = tab==='insulin' ? 'block' : 'none';
  $('med-panel-oral').style.display    = tab==='oral'    ? 'block' : 'none';
}

async function saveMed() {
  if (medTab === 'insulin') {
    const name = $('ins-name-custom').value.trim() || getChip('ins-name-chips');
    if (!name) { showToast('請選擇或輸入施打藥劑名稱'); return; }
    if (insDosageVal <= 0) { showToast('請輸入單位數量'); return; }
    const record = {
      date:      $('ins-date').value,
      time:      $('ins-time').value,
      name,
      category:  getChip('ins-category'),
      dosage:    insDosageVal,
      unit:      'U',
      meal_time: getChip('ins-meal-time'),
    };
    if (editingMedId !== null && editingMedType === 'insulin') record.id = editingMedId;
    await DB.save('insulin', record);
  } else {
    const name   = $('oral-name').value.trim();
    const dosage = $('oral-dosage').value.trim();
    if (!name) { showToast('請輸入藥物名稱'); return; }
    const record = {
      date:   $('oral-date').value,
      time:   $('oral-time').value,
      name, dosage,
      timing: getChip('oral-timing'),
    };
    if (editingMedId !== null && editingMedType === 'oral') record.id = editingMedId;
    await DB.save('medications', record);
  }
  closeAddMed();
  showToast(editingMedId !== null ? '用藥記錄已更新 ✓' : '用藥記錄已儲存 ✓');
  if (currentView === 'today')   loadToday();
  if (currentView === 'records') loadRecords();
}

// ══════════════════════════════
// ADD VISIT MODAL
// ══════════════════════════════
function openAddVisit() {
  $('visit-date').value     = todayStr();
  $('visit-doctor').value   = profile.doctor   || '';
  $('visit-hospital').value = profile.hospital || '';
  ['visit-hba1c','visit-weight','visit-bp-sys','visit-bp-dia','visit-next-date'].forEach(id=>$(id).value='');
  $('visit-notes').value = '';
  $('modal-add-visit').style.display = 'flex';
}

function closeAddVisit() { $('modal-add-visit').style.display = 'none'; }

async function saveVisit() {
  const date = $('visit-date').value;
  if (!date) { showToast('請輸入就診日期'); return; }

  await DB.save('doctor_visits', {
    visit_date: date,
    hospital:   $('visit-hospital').value.trim(),
    doctor:     $('visit-doctor').value.trim(),
    hba1c:      +$('visit-hba1c').value  || null,
    weight:     +$('visit-weight').value || null,
    bp_sys:     +$('visit-bp-sys').value || null,
    bp_dia:     +$('visit-bp-dia').value || null,
    next_date:  $('visit-next-date').value,
    notes:      $('visit-notes').value.trim(),
  });
  closeAddVisit();
  showToast('就診記錄已儲存 ✓');
  if (currentView === 'visits') loadVisits();
}

// ══════════════════════════════
// PDF 匯出
// ══════════════════════════════
async function exportPDF() {
  // Open window synchronously (before await) — iOS Safari blocks window.open() after async calls
  // Leave blank until data is ready; writing placeholder then calling document.open() later causes blank on iOS
  const printWin = window.open('', '_blank');

  const endDate = todayStr();
  const startDate = recordsDays > 0 ? daysAgo(recordsDays) : ($('range-start').value || daysAgo(30));
  const endQ = recordsDays > 0 ? endDate : ($('range-end').value || endDate);

  const [bsRecs, insRecs, medRecs] = await Promise.all([
    DB.getAll('blood_sugar', 'date', IDBKeyRange.bound(startDate, endQ)),
    DB.getAll('insulin', 'date', IDBKeyRange.bound(startDate, endQ)),
    DB.getAll('medications', 'date', IDBKeyRange.bound(startDate, endQ)),
  ]);

  const allRecs = [
    ...bsRecs.map(r => ({...r, _type:'bs'})),
    ...insRecs.map(r => ({...r, _type:'insulin'})),
    ...medRecs.map(r => ({...r, _type:'oral'})),
  ].sort((a, b) => {
    const da = (a.date||'') + 'T' + (a.time||'00:00');
    const db = (b.date||'') + 'T' + (b.time||'00:00');
    return da.localeCompare(db);
  });

  const groups = {};
  for (const r of allRecs) { (groups[r.date] = groups[r.date]||[]).push(r); }

  const pName = profile.name ? `  ${profile.name}` : '';
  let body = `<h1>🩸 血糖記錄本${pName}</h1>
<div class="sub">報表期間：${formatDate(startDate)} ～ ${formatDate(endQ)}　共 ${bsRecs.length} 筆血糖 · ${insRecs.length} 筆胰島素 · ${medRecs.length} 筆口服藥</div>`;

  if (bsRecs.length) {
    const vals = bsRecs.map(r=>r.value);
    const avg = vals.reduce((s,v)=>s+v,0)/vals.length;
    body += `<div class="summary">平均血糖：<b>${Math.round(avg*10)/10} mg/dL</b>　最低：${Math.min(...vals)} mg/dL　最高：${Math.max(...vals)} mg/dL</div>`;
  }

  for (const date of Object.keys(groups).sort()) {
    body += `<div class="date-title">${formatDate(date)}</div>
<table><thead><tr><th>類型</th><th>時間</th><th>內容</th><th>備註</th></tr></thead><tbody>`;
    for (const r of groups[date]) {
      if (r._type === 'bs') {
        const col = bsColor(r.value, r.meal_type==='before');
        const cls = col==='#FF3B30'?'hi':col==='#34C759'?'ok':'warn';
        body += `<tr><td class="bs">🩸 血糖</td><td>${r.time||'—'}</td><td class="${cls}"><b>${r.value} mg/dL</b> ${r.meal_type==='before'?'飯前':'飯後'} ${MEAL_LABELS[r.meal_time]||''}</td><td>${r.notes||''}</td></tr>`;
      } else if (r._type === 'insulin') {
        body += `<tr><td class="ins">💉 胰島素</td><td>${r.time||'—'}</td><td>${r.name} ${r.category||''} <b>${r.dosage} U</b> ${MEAL_LABELS[r.meal_time]||''}</td><td></td></tr>`;
      } else if (r._type === 'oral') {
        body += `<tr><td class="oral">💊 口服藥</td><td>${r.time||'—'}</td><td>${r.name} ${r.dosage||''}</td><td></td></tr>`;
      }
    }
    body += `</tbody></table>`;
  }

  if (!bsRecs.length && !insRecs.length && !medRecs.length) {
    body += `<p style="color:#999;text-align:center;padding:40px 0">此期間無記錄</p>`;
  }

  const html = `<!DOCTYPE html>
<html lang="zh-TW">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>血糖記錄本 ${formatDate(startDate)}～${formatDate(endQ)}</title>
<style>
  body { font-family: -apple-system,'PingFang TC','Microsoft JhengHei',sans-serif; padding: 20px; color: #333; font-size: 14px; max-width: 900px; margin: 0 auto; }
  h1 { font-size: 20px; color: #2196F3; margin-bottom: 4px; }
  .sub { color: #999; font-size: 12px; margin-bottom: 14px; }
  .summary { padding: 8px 12px; background: #E3F2FD; border-radius: 6px; font-size: 13px; margin-bottom: 14px; }
  .date-title { font-weight: 700; font-size: 14px; margin: 14px 0 5px; padding-bottom: 3px; border-bottom: 2px solid #E5E5EA; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 6px; }
  th, td { text-align: left; padding: 5px 8px; border-bottom: 1px solid #F2F2F7; font-size: 12px; }
  th { font-weight: 600; color: #666; background: #F9F9F9; }
  .bs   { color: #2196F3; }
  .ins  { color: #9C27B0; }
  .oral { color: #FF6B35; }
  .ok   { color: #34C759; }
  .warn { color: #FF9500; }
  .hi   { color: #FF3B30; }
  .print-btn { display: block; margin: 0 auto 20px; padding: 10px 24px; background: #2196F3; color: white; border: none; border-radius: 8px; font-size: 15px; cursor: pointer; }
  @media print { .print-btn { display: none; } }
</style>
</head>
<body>
<button class="print-btn" onclick="window.print()">🖨️ 列印 / 儲存為 PDF</button>
${body}
</body>
</html>`;

  if (printWin) {
    // Single write — no document.open() which resets the document and breaks iOS Safari
    printWin.document.write(html);
    printWin.document.close();
  } else {
    // Fallback for browsers that blocked the popup: download as HTML file
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `血糖記錄_${startDate}_${endQ}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}

// ══════════════════════════════
// 統計分析 PDF 匯出
// ══════════════════════════════
function exportStatsPDF() {
  // Fully synchronous — data is already rendered in DOM, no await needed
  const printWin = window.open('', '_blank');

  const periodBtn  = document.querySelector('#view-stats .range-btn.active');
  const periodLabel = periodBtn ? periodBtn.textContent.trim() : '';

  const mealBtn   = document.querySelector('#stats-meal-filter .filter-chip.active');
  const mealLabel = mealBtn ? mealBtn.textContent.trim() : '全部';

  const typeBtn   = document.querySelector('#stats-meal-type-filter .filter-chip.active');
  const typeLabel = typeBtn ? typeBtn.textContent.trim() : '飯前+後';

  const chartImg     = $('chart-trend').toDataURL('image/png');
  const mealStatsHTML = $('meal-stats-table').innerHTML;

  const aiEl  = $('ai-suggestion');
  const aiHTML = aiEl && aiEl.style.display !== 'none'
    ? `<div class="ai-box"><div class="ai-box-title">🤖 分析建議</div>${$('ai-text').innerHTML}</div>`
    : '';

  const pName = profile.name ? `  ${profile.name}` : '';

  const html = `<!DOCTYPE html>
<html lang="zh-TW">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>血糖統計分析 ${periodLabel}</title>
<style>
  body { font-family: -apple-system,'PingFang TC','Microsoft JhengHei',sans-serif; padding: 20px; color: #333; font-size: 14px; max-width: 900px; margin: 0 auto; }
  h1 { font-size: 20px; color: #2196F3; margin-bottom: 4px; }
  .sub { color: #999; font-size: 12px; margin-bottom: 14px; }
  .section-title { font-weight: 700; font-size: 14px; margin: 16px 0 8px; padding-bottom: 4px; border-bottom: 2px solid #E5E5EA; }
  .chart-img { width: 100%; max-width: 640px; display: block; margin: 0 auto 8px; border-radius: 8px; }
  .legend { display: flex; gap: 16px; font-size: 12px; color: #666; margin-bottom: 12px; flex-wrap: wrap; }
  .legend-dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 4px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 6px; }
  th, td { text-align: left; padding: 6px 10px; border-bottom: 1px solid #F2F2F7; font-size: 13px; }
  th { font-weight: 600; color: #666; background: #F9F9F9; }
  .ai-box { background: #FFF8E1; border-left: 4px solid #FFC107; border-radius: 6px; padding: 12px 14px; font-size: 13px; line-height: 1.6; margin-top: 16px; }
  .ai-box-title { font-weight: 700; margin-bottom: 6px; }
  .print-btn { display: block; margin: 0 auto 20px; padding: 10px 24px; background: #2196F3; color: white; border: none; border-radius: 8px; font-size: 15px; cursor: pointer; }
  @media print { .print-btn { display: none; } }
</style>
</head>
<body>
<button class="print-btn" onclick="window.print()">🖨️ 列印 / 儲存為 PDF</button>
<h1>📊 血糖統計分析${pName}</h1>
<div class="sub">期間：${periodLabel}　篩選：${mealLabel} · ${typeLabel}</div>

<div class="section-title">血糖趨勢圖</div>
<img class="chart-img" src="${chartImg}" alt="血糖趨勢圖">
<div class="legend">
  <span><span class="legend-dot" style="background:#34C759"></span>正常（70–139）</span>
  <span><span class="legend-dot" style="background:#FF9500"></span>偏高（140–179）</span>
  <span><span class="legend-dot" style="background:#FF3B30"></span>過高（≥180）</span>
</div>

<div class="section-title">各餐平均值</div>
${mealStatsHTML}

${aiHTML}
</body>
</html>`;

  if (printWin) {
    printWin.document.write(html);
    printWin.document.close();
  } else {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `血糖統計_${periodLabel}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}

// ══════════════════════════════
// INIT
// ══════════════════════════════
async function init() {
  await DB.open();
  profile = await DB.get('profile', 'main') || {};

  if (_appInitialized) { loadToday(); return; }
  _appInitialized = true;

  document.querySelectorAll('.tab-btn').forEach(btn =>
    btn.addEventListener('click', () => switchTab(btn.dataset.view))
  );

  $('btn-add-bs').addEventListener('click', openAddBS);
  $('btn-add-med').addEventListener('click', openAddMed);
  $('btn-add-visit').addEventListener('click', openAddVisit);

  // Blood sugar modal
  $('btn-bs-cancel').addEventListener('click', closeAddBS);
  $('btn-bs-save').addEventListener('click', saveBS);
  $('bs-value').addEventListener('input', e => {
    const val = +e.target.value;
    const badge = $('bs-status-badge');
    if (val >= 10) {
      const isBefore = getChip('bs-meal-type') === 'before';
      badge.style.display = 'inline-block';
      badge.textContent   = bsLabel(val, isBefore);
      badge.style.background = bsColor(val, isBefore);
    } else {
      badge.style.display = 'none';
    }
  });
  initChipGroup('bs-meal-time');
  initChipGroup('bs-meal-type');

  // Medication modal
  $('btn-med-cancel').addEventListener('click', closeAddMed);
  $('btn-med-save').addEventListener('click', saveMed);
  document.querySelectorAll('.tab-pill').forEach(p =>
    p.addEventListener('click', () => switchMedTab(p.dataset.tab))
  );
  $('ins-minus').addEventListener('click', () => {
    if (insDosageVal > 0) { insDosageVal--; $('ins-dosage').textContent = insDosageVal; }
  });
  $('ins-plus').addEventListener('click', () => {
    insDosageVal++;
    $('ins-dosage').textContent = insDosageVal;
  });
  initChipGroup('ins-name-chips');
  initChipGroup('ins-category');
  initChipGroup('ins-meal-time');
  initChipGroup('oral-timing');

  // Visit modal
  $('btn-visit-cancel').addEventListener('click', closeAddVisit);
  $('btn-visit-save').addEventListener('click', saveVisit);

  // Records range buttons
  document.querySelectorAll('#view-records .range-btn').forEach(btn => {
    btn.addEventListener('click', function() {
      document.querySelectorAll('#view-records .range-btn').forEach(b=>b.classList.remove('active'));
      this.classList.add('active');
      recordsDays = +this.dataset.days;
      $('custom-range').style.display = recordsDays===0 ? 'flex' : 'none';
      if (recordsDays > 0) loadRecords();
    });
  });
  $('btn-range-search').addEventListener('click', loadRecords);

  // 篩選按鈕改用 onclick 直接綁定（見各按鈕的 onclick 屬性）

  // Stats period buttons
  document.querySelectorAll('#view-stats .range-btn').forEach(btn => {
    btn.addEventListener('click', function() {
      document.querySelectorAll('#view-stats .range-btn').forEach(b=>b.classList.remove('active'));
      this.classList.add('active');
      statsPeriod = this.dataset.period;
      loadStats();
    });
  });

  // 圖表類型
  document.querySelectorAll('.chart-type-btn').forEach(btn => {
    btn.addEventListener('click', function() {
      document.querySelectorAll('.chart-type-btn').forEach(b => b.classList.remove('active'));
      this.classList.add('active');
      statsChartType = this.dataset.chart;
      loadStats();
    });
  });

  $('profile-form').addEventListener('submit', saveProfile);

  ['modal-add-bs','modal-add-med','modal-add-visit'].forEach(id => {
    $(id).addEventListener('click', e => {
      if (e.target.id === id) $(id).style.display = 'none';
    });
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(()=>{});
  }

  loadToday();
}

// ══════════════════════════════
// 資料匯出 / 匯入
// ══════════════════════════════
async function exportData() {
  const [bloodSugar, insulin, medications, doctorVisits, profileData] = await Promise.all([
    DB.getAll('blood_sugar'),
    DB.getAll('insulin'),
    DB.getAll('medications'),
    DB.getAll('doctor_visits'),
    DB.get('profile', 'main'),
  ]);

  const data = {
    _version: 1,
    _exported: new Date().toISOString(),
    profile:       profileData || null,
    blood_sugar:   bloodSugar,
    insulin:       insulin,
    medications:   medications,
    doctor_visits: doctorVisits,
  };

  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  const dateStr = todayStr().replace(/-/g, '');
  a.href     = url;
  a.download = `血糖記錄_${dateStr}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('資料匯出完成 ✓');
}

async function importData(input) {
  const file = input.files[0];
  if (!file) return;
  input.value = '';

  const text = await file.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    showToast('⚠️ 檔案格式錯誤，請選擇正確的 JSON 檔案');
    return;
  }

  if (!data._version || !data.blood_sugar) {
    showToast('⚠️ 不是有效的血糖記錄備份檔');
    return;
  }

  const bsCount  = data.blood_sugar?.length  || 0;
  const insCount = data.insulin?.length       || 0;
  const medCount = data.medications?.length   || 0;
  const visCount = data.doctor_visits?.length || 0;

  if (!confirm(`確定要匯入以下資料嗎？\n\n血糖記錄：${bsCount} 筆\n胰島素：${insCount} 筆\n口服藥：${medCount} 筆\n就診記錄：${visCount} 筆\n\n（將與現有資料合併，不會刪除已有記錄）`)) return;

  let imported = 0;

  // 匯入時去掉舊 id，讓 IndexedDB 自動產生新 id（避免衝突）
  const saveAll = async (store, records) => {
    for (const r of (records || [])) {
      const rec = {...r};
      delete rec.id;
      delete rec.created;
      delete rec.updated;
      await DB.save(store, rec);
      imported++;
    }
  };

  await saveAll('blood_sugar',   data.blood_sugar);
  await saveAll('insulin',       data.insulin);
  await saveAll('medications',   data.medications);
  await saveAll('doctor_visits', data.doctor_visits);

  if (data.profile) {
    await DB.save('profile', data.profile);
    profile = data.profile;
  }

  showToast(`匯入完成：${imported} 筆記錄 ✓`);
  loadView(currentView);
}

/* init() 由 auth.js 在登入後呼叫 */
