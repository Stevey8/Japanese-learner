'use strict';

// --- API ---

const API = {
  json: (url, opts) => fetch(url, opts).then(r => {
    if (!r.ok) return r.json().then(e => Promise.reject(e));
    return r.json();
  }),
  getToday: () => API.json('/api/today'),
  generatePlan: () => API.json('/api/generate-plan', { method: 'POST' }),
  toggleTask: id => API.json(`/api/tasks/${id}`, { method: 'PATCH' }),
  completeSession: id => API.json(`/api/sessions/${id}/complete`, { method: 'POST' }),
  getProgress: () => API.json('/api/progress'),
  getVocab: () => API.json('/api/vocab'),
};

// --- STATE ---

let state = {
  session: null,
  generating: false,
};

// --- TODAY ---

function localDateStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function loadToday() {
  state.session = await API.getToday();
  renderToday();
}

function renderToday() {
  const el = document.getElementById('today-content');
  const session = state.session;

  if (state.generating) {
    el.innerHTML = `
      <div class="spinner-wrap">
        <div class="spinner"></div>
        <p class="spinner-msg">Claude is generating your plan…<br>This takes about 30 seconds.</p>
      </div>`;
    return;
  }

  if (!session) {
    el.innerHTML = `
      <div class="empty-state">
        <p class="empty-state__msg">No plan yet for today.</p>
        <button class="btn btn--primary" id="btn-generate-inner">Generate Today's Plan</button>
      </div>`;
    document.getElementById('btn-generate-inner')?.addEventListener('click', handleGenerate);
    return;
  }

  const speaking = session.tasks.filter(t => t.track === 'speaking');
  const reading = session.tasks.filter(t => t.track === 'reading');
  const allChecked = session.tasks.every(t => t.checked);

  let html = '';

  if (session.focus_note) {
    html += `<p class="focus-note">🎯 ${esc(session.focus_note)}</p>`;
  }

  if (session.completed) {
    html += `<div class="complete-banner">✓ Session complete — 素晴らしい！</div>`;
  }

  html += renderTrackBlock('speaking', '20 min', speaking);
  html += renderTrackBlock('reading', '10 min', reading);

  if (!session.completed) {
    html += `
      <div class="action-row">
        <button class="btn btn--primary" id="btn-complete"${allChecked ? '' : ''}>
          ✓ Mark Session Complete
        </button>
      </div>`;
  }

  el.innerHTML = html;

  // Task toggle listeners
  el.querySelectorAll('.task-item').forEach(item => {
    item.addEventListener('click', async () => {
      if (session.completed) return;
      const id = item.dataset.id;
      const result = await API.toggleTask(id);
      const task = session.tasks.find(t => t.id == id);
      if (task) task.checked = result.checked ? 1 : 0;
      renderToday();
    });
  });

  document.getElementById('btn-complete')?.addEventListener('click', async () => {
    await API.completeSession(session.id);
    session.completed = 1;
    renderToday();
  });
}

function renderTrackBlock(track, time, tasks) {
  const label = track === 'speaking' ? 'Speaking' : 'Reading';
  let html = `
    <div class="card track--${track}">
      <div class="track-header">
        <span class="track-label">${label}</span>
        <span class="track-time">${time}</span>
      </div>`;
  for (const t of tasks) {
    html += `
      <div class="task-item${t.checked ? ' checked' : ''}" data-id="${t.id}">
        <div class="task-check"></div>
        <div class="task-body">
          <div class="task-text">${esc(t.text)}</div>
          ${t.detail ? `<div class="task-detail">${esc(t.detail)}</div>` : ''}
        </div>
      </div>`;
  }
  html += `</div>`;
  return html;
}

async function handleGenerate() {
  state.generating = true;
  renderToday();
  document.getElementById('btn-refresh').disabled = true;
  try {
    state.session = await API.generatePlan();
  } catch (err) {
    alert('Plan generation failed: ' + (err.error || err.message || 'Unknown error'));
  } finally {
    state.generating = false;
    document.getElementById('btn-refresh').disabled = false;
    renderToday();
  }
}

// --- PROGRESS ---

async function loadProgress() {
  const data = await API.getProgress();
  renderProgress(data);
}

function renderProgress(data) {
  const el = document.getElementById('progress-content');
  const today = localDateStr();

  const statsHtml = `
    <div class="stats-row">
      <div class="stat-card">
        <div class="stat-card__num">${data.total_sessions}</div>
        <div class="stat-card__lbl">Sessions</div>
      </div>
      <div class="stat-card">
        <div class="stat-card__num">${data.streak}</div>
        <div class="stat-card__lbl">Day Streak</div>
      </div>
      <div class="stat-card">
        <div class="stat-card__num">${data.total_minutes}</div>
        <div class="stat-card__lbl">Minutes</div>
      </div>
    </div>`;

  const calHtml = `
    <div class="section-title">Last 21 Days</div>
    <div class="calendar-grid">
      ${data.calendar.map(d => `
        <div class="cal-dot${d.completed ? ' completed' : d.hasSession ? ' has-session' : ''}${d.date === today ? ' today' : ''}"
             title="${d.date}"></div>
      `).join('')}
    </div>`;

  const speakingGoal = 100;
  const readingGoal = 50;
  const sPct = Math.min(100, Math.round((data.speaking_tasks_done / speakingGoal) * 100));
  const rPct = Math.min(100, Math.round((data.reading_tasks_done / readingGoal) * 100));

  const milestonesHtml = `
    <div class="section-title">Milestones</div>
    <div class="milestone milestone--speaking">
      <div class="milestone__header">
        <span class="milestone__label">Speaking Tasks</span>
        <span class="milestone__count">${data.speaking_tasks_done} / ${speakingGoal}</span>
      </div>
      <div class="milestone__bar">
        <div class="milestone__fill" style="width:${sPct}%"></div>
      </div>
    </div>
    <div class="milestone milestone--reading">
      <div class="milestone__header">
        <span class="milestone__label">Reading Tasks</span>
        <span class="milestone__count">${data.reading_tasks_done} / ${readingGoal}</span>
      </div>
      <div class="milestone__bar">
        <div class="milestone__fill" style="width:${rPct}%"></div>
      </div>
    </div>`;

  el.innerHTML = statsHtml + calHtml + milestonesHtml;
}

// --- VOCAB ---

async function loadVocab() {
  const vocab = await API.getVocab();
  renderVocab(vocab);
}

function renderVocab(vocab) {
  const el = document.getElementById('vocab-content');
  if (!vocab.length) {
    el.innerHTML = `<div class="vocab-empty">No vocab yet — generate a session plan to start building your list.</div>`;
    return;
  }
  el.innerHTML = `
    <div class="vocab-grid">
      ${vocab.map(v => `
        <div class="vocab-card" data-id="${v.id}">
          <div class="vocab-jp">${esc(v.jp)}</div>
          <div class="vocab-ro">${esc(v.ro || '')}</div>
          <div class="vocab-en">${esc(v.en || '')}</div>
          <div class="vocab-hint">tap to reveal</div>
        </div>
      `).join('')}
    </div>`;

  el.querySelectorAll('.vocab-card').forEach(card => {
    card.addEventListener('click', () => {
      card.classList.toggle('revealed');
      const hint = card.querySelector('.vocab-hint');
      if (hint) hint.style.display = card.classList.contains('revealed') ? 'none' : '';
    });
  });
}

// --- TABS ---

function switchTab(name) {
  document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));
  document.getElementById(`tab-${name}`).classList.add('active');
  document.querySelector(`.tab-btn[data-tab="${name}"]`).classList.add('active');

  if (name === 'progress') loadProgress();
  if (name === 'vocab') loadVocab();
}

// --- UTILITIES ---

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// --- INIT ---

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

document.getElementById('btn-refresh').addEventListener('click', () => {
  if (!state.generating) handleGenerate();
});

loadToday();
