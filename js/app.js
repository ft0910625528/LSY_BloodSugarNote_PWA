/* ═══════════════════════════════
   app.js — 血糖記錄本 App 邏輯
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
  return d.toISOString().slice(0, 10);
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
        <span class="status-pill" style="background:${col}">${lbl}</span>
        <button class="record-delete" onclick="deleteBS(${r.id})">🗑</button>
      </div>`;
    }
    html += '</div>';
  }

  if (insRecs.length) {
    html += `<div class="meal-group"><div class="meal-group-title">💉 今日胰島素</div>`;
    for (const r of insRecs) {
      html += `<div class="insulin-card">
        <span class="insulin-icon">💉</span>
        <div>
          <div class="insulin-name">${r.name}${r.category ? '　<span style="font-size:12px;color:#FF9500;font-weight:normal">'+r.category+'</span>' : ''}</div>
          <div class="insulin-dose">${r.dosage} U${r.time ? '  ·  ' + r.time : ''}${r.meal_time ? '  ·  ' + (MEAL_LABELS[r.meal_time]||r.meal_time) : ''}</div>
        </div>
      </div>`;
    }
    html += '</div>';
  }

  list.innerHTML = html;
}

async function deleteBS(id) {
  if (!confirm('確定要刪除此筆記錄？')) return;
  await DB.remove('blood_sugar', id);
  loadToday();
  showToast('已刪除');
}

// ══════════════════════════════
// RECORDS VIEW
// ══════════════════════════════
async function loadRecords() {
  const endDate   = todayStr();
  const startDate = recordsDays > 0 ? daysAgo(recordsDays) : ($('range-start').value || daysAgo(30));
  const endQ      = recordsDays > 0 ? endDate : ($('range-end').value || endDate);

  const records = await DB.getAll('blood_sugar', 'date', IDBKeyRange.bound(startDate, endQ));
  records.sort((a, b) => b.date.localeCompare(a.date));

  const statsEl = $('records-stats');
  if (records.length) {
    const vals = records.map(r => r.value);
    const avg  = vals.reduce((s,v) => s+v, 0) / vals.length;
    const mn   = Math.min(...vals);
    const mx   = Math.max(...vals);
    statsEl.innerHTML = `
      <div class="stat-card"><div class="stat-card-value" style="color:${bsColor(avg)}">${Math.round(avg*10)/10}</div><div class="stat-card-label">平均值</div></div>
      <div class="stat-card"><div class="stat-card-value" style="color:${bsColor(mn)}">${mn}</div><div class="stat-card-label">最低值</div></div>
      <div class="stat-card"><div class="stat-card-value" style="color:${bsColor(mx)}">${mx}</div><div class="stat-card-label">最高值</div></div>`;
  } else {
    statsEl.innerHTML = '';
  }

  const listEl = $('records-list');
  if (!records.length) {
    listEl.innerHTML = `<div class="empty-state"><div class="empty-icon">📋</div><div class="empty-text">此期間無記錄</div></div>`;
    return;
  }

  const groups = {};
  for (const r of records) { (groups[r.date] = groups[r.date] || []).push(r); }

  listEl.innerHTML = Object.keys(groups).sort().reverse().map(date => {
    const recs = groups[date];
    return `<div class="date-group">
      <div class="date-group-title">${formatDate(date)}</div>
      ${recs.map(r => {
        const col = bsColor(r.value, r.meal_type === 'before');
        return `<div class="record-card">
          <div class="record-bar" style="background:${col}"></div>
          <div class="record-content">
            <div class="record-type">${MEAL_LABELS[r.meal_time]||''} · ${r.meal_type==='before'?'飯前':'飯後'}${r.time?'  ·  '+r.time:''}</div>
            <div class="record-value" style="color:${col}">${r.value}<span class="record-unit"> mg/dL</span></div>
            ${r.notes?`<div class="record-notes">${r.notes}</div>`:''}
          </div>
          <span class="status-pill" style="background:${col}">${bsLabel(r.value,r.meal_type==='before')}</span>
        </div>`;
      }).join('')}
    </div>`;
  }).join('');
}

// ══════════════════════════════
// STATS VIEW
// ══════════════════════════════
async function loadStats() {
  const endDate = todayStr();
  const days    = statsPeriod === 'week' ? 6 : statsPeriod === 'month' ? 29 : 89;
  const startDate = daysAgo(days);

  const records = await DB.getAll('blood_sugar', 'date', IDBKeyRange.bound(startDate, endDate));

  drawTrendChart(records);
  renderMealStats(records);
  renderAISuggestion(records);
}

function drawTrendChart(records) {
  const canvas = $('chart-trend');
  const DPR = window.devicePixelRatio || 1;
  const W = canvas.parentElement.clientWidth - 32;
  const H = 180;
  canvas.width  = W * DPR;
  canvas.height = H * DPR;
  canvas.style.width  = W + 'px';
  canvas.style.height = H + 'px';

  const ctx = canvas.getContext('2d');
  ctx.scale(DPR, DPR);
  ctx.clearRect(0, 0, W, H);

  if (!records.length) {
    ctx.fillStyle = '#999'; ctx.font = '14px -apple-system';
    ctx.textAlign = 'center'; ctx.fillText('此期間無資料', W/2, H/2);
    return;
  }

  const byDate = {};
  for (const r of records) { (byDate[r.date] = byDate[r.date]||[]).push(r.value); }
  const pts = Object.keys(byDate).sort().map(d => ({
    date: d, avg: byDate[d].reduce((s,v)=>s+v,0)/byDate[d].length
  }));

  const pad = { l:36, r:12, t:14, b:28 };
  const cW = W - pad.l - pad.r;
  const cH = H - pad.t - pad.b;
  const avgs = pts.map(p=>p.avg);
  const minV = Math.max(0, Math.min(...avgs) - 20);
  const maxV = Math.max(...avgs) + 30;

  const xS = i => pad.l + (pts.length < 2 ? cW/2 : i/(pts.length-1)*cW);
  const yS = v => pad.t + cH - ((v-minV)/(maxV-minV))*cH;

  // Grid
  ctx.strokeStyle = '#E5E5EA'; ctx.lineWidth = 1;
  [70, 140, 180, 250].forEach(v => {
    if (v < minV || v > maxV) return;
    const y = yS(v);
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W-pad.r, y); ctx.stroke();
    ctx.fillStyle = '#AAA'; ctx.font = `10px -apple-system`; ctx.textAlign = 'right';
    ctx.fillText(v, pad.l - 4, y + 3);
  });

  // Target zone
  const tz1 = Math.min(maxV, 140), tz0 = Math.max(minV, 70);
  if (tz1 > tz0) {
    ctx.fillStyle = 'rgba(52,199,89,0.1)';
    ctx.fillRect(pad.l, yS(tz1), cW, yS(tz0)-yS(tz1));
  }

  // Line
  if (pts.length > 1) {
    ctx.beginPath(); ctx.strokeStyle = '#2196F3'; ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    pts.forEach((p,i) => i ? ctx.lineTo(xS(i),yS(p.avg)) : ctx.moveTo(xS(i),yS(p.avg)));
    ctx.stroke();
  }

  // Dots
  pts.forEach((p,i) => {
    const x=xS(i), y=yS(p.avg);
    ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI*2);
    ctx.fillStyle = bsColor(p.avg); ctx.fill();
    ctx.strokeStyle = 'white'; ctx.lineWidth = 1.5; ctx.stroke();
  });

  // X labels
  ctx.fillStyle='#999'; ctx.font='10px -apple-system'; ctx.textAlign='center';
  const step = Math.max(1, Math.ceil(pts.length/6));
  pts.forEach((p,i) => {
    if (i%step===0 || i===pts.length-1) {
      const d=new Date(p.date+'T00:00:00');
      ctx.fillText(`${d.getMonth()+1}/${d.getDate()}`, xS(i), H-6);
    }
  });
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
  const avg  = vals.reduce((s,v)=>s+v,0)/vals.length;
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
        <button class="visit-delete-btn" onclick="deleteVisit(${v.id})">🗑</button>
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
  const v = id => { const el = $(id); if (el) el.value = p[el.id.replace('p-','').replace(/-/g,'_')] || ''; };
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
  showToast('設定已儲存 ✓');
}

// ══════════════════════════════
// ADD BLOOD SUGAR MODAL
// ══════════════════════════════
function nowTimeStr() {
  const d = new Date();
  return String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');
}

function openAddBS() {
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

function closeAddBS() { $('modal-add-bs').style.display = 'none'; }

async function saveBS() {
  const val = +$('bs-value').value;
  if (!val || val < 10 || val > 600) { showToast('請輸入有效血糖值 (10–600)'); return; }

  await DB.save('blood_sugar', {
    date:      $('bs-date').value,
    time:      $('bs-time').value,
    meal_time: getChip('bs-meal-time'),
    meal_type: getChip('bs-meal-type'),
    value:     val,
    notes:     $('bs-notes').value.trim(),
  });
  closeAddBS();
  showToast('記錄已儲存 ✓');
  if (currentView === 'today')   loadToday();
  if (currentView === 'records') loadRecords();
}

// ══════════════════════════════
// ADD MEDICATION MODAL
// ══════════════════════════════
function openAddMed() {
  const t = nowTimeStr();
  $('ins-date').value  = todayStr();
  $('ins-time').value  = t;
  $('oral-date').value = todayStr();
  $('oral-time').value = t;
  insDosageVal = 4;
  $('ins-dosage').textContent  = insDosageVal;
  $('ins-name-custom').value   = '';
  $('oral-name').value         = '';
  $('oral-dosage').value       = '';
  setChip('ins-name-chips', 'RYZODEG(諾胰得)');
  setChip('ins-category', '預混');
  setChip('ins-meal-time', 'breakfast');
  setChip('oral-timing', 'morning');
  switchMedTab('insulin');
  $('modal-add-med').style.display = 'flex';
}

function closeAddMed() { $('modal-add-med').style.display = 'none'; }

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
    await DB.save('insulin', {
      date:      $('ins-date').value,
      time:      $('ins-time').value,
      name,
      category:  getChip('ins-category'),
      dosage:    insDosageVal,
      unit:      'U',
      meal_time: getChip('ins-meal-time'),
    });
  } else {
    const name   = $('oral-name').value.trim();
    const dosage = $('oral-dosage').value.trim();
    if (!name) { showToast('請輸入藥物名稱'); return; }
    await DB.save('medications', {
      date:   $('oral-date').value,
      time:   $('oral-time').value,
      name, dosage,
      timing: getChip('oral-timing'),
    });
  }
  closeAddMed();
  showToast('用藥記錄已儲存 ✓');
  if (currentView === 'today') loadToday();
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
// INIT
// ══════════════════════════════
async function init() {
  await DB.open();
  profile = await DB.get('profile', 'main') || {};

  // Tab nav
  document.querySelectorAll('.tab-btn').forEach(btn =>
    btn.addEventListener('click', () => switchTab(btn.dataset.view))
  );

  // FABs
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

  // Stats period buttons
  document.querySelectorAll('#view-stats .range-btn').forEach(btn => {
    btn.addEventListener('click', function() {
      document.querySelectorAll('#view-stats .range-btn').forEach(b=>b.classList.remove('active'));
      this.classList.add('active');
      statsPeriod = this.dataset.period;
      loadStats();
    });
  });

  // Profile form
  $('profile-form').addEventListener('submit', saveProfile);

  // Close modal on backdrop click
  ['modal-add-bs','modal-add-med','modal-add-visit'].forEach(id => {
    $(id).addEventListener('click', e => {
      if (e.target.id === id) $(id).style.display = 'none';
    });
  });

  // Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(()=>{});
  }

  loadToday();
}

document.addEventListener('DOMContentLoaded', init);
