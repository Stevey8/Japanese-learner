require('dotenv').config();
const express = require('express');
const path = require('path');
const os = require('os');
const db = require('./db');
const { generatePlan, localDate } = require('./planner');
const { startScheduler } = require('./scheduler');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function getLocalIP() {
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const iface of ifaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) return iface.address;
    }
  }
  return 'localhost';
}

function getSessionWithTasks(date) {
  const session = db.prepare('SELECT * FROM sessions WHERE date = ?').get(date);
  if (!session) return null;
  const tasks = db.prepare(
    'SELECT * FROM tasks WHERE session_id = ? ORDER BY track DESC, id'
  ).all(session.id);
  return { ...session, tasks };
}

app.get('/api/today', (req, res) => {
  res.json(getSessionWithTasks(localDate()));
});

app.post('/api/generate-plan', async (req, res) => {
  try {
    await generatePlan(db);
    res.json(getSessionWithTasks(localDate()));
  } catch (err) {
    console.error('Plan generation failed:', err);
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/tasks/:id', (req, res) => {
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id);
  if (!task) return res.status(404).json({ error: 'Not found' });
  const newChecked = task.checked ? 0 : 1;
  db.prepare('UPDATE tasks SET checked = ? WHERE id = ?').run(newChecked, task.id);
  res.json({ id: task.id, checked: !!newChecked });
});

app.post('/api/sessions/:id/complete', (req, res) => {
  db.prepare('UPDATE sessions SET completed = 1, duration = 30 WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

app.get('/api/progress', (req, res) => {
  const sessions = db.prepare('SELECT * FROM sessions ORDER BY date DESC').all();
  const completed = sessions.filter(s => s.completed);

  // Streak: count consecutive completed days going back from today
  let streak = 0;
  const today = localDate();
  const completedDates = new Set(completed.map(s => s.date));
  const cursor = new Date();
  for (let i = 0; i < 365; i++) {
    const d = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
    if (completedDates.has(d)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else if (d === today) {
      cursor.setDate(cursor.getDate() - 1); // today not done yet, check yesterday
    } else {
      break;
    }
  }

  // 21-day calendar
  const calendar = [];
  for (let i = 20; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const s = sessions.find(s => s.date === dateStr);
    calendar.push({ date: dateStr, completed: !!(s && s.completed), hasSession: !!s });
  }

  const speakingDone = db.prepare("SELECT COUNT(*) as n FROM tasks WHERE track='speaking' AND checked=1").get().n;
  const readingDone = db.prepare("SELECT COUNT(*) as n FROM tasks WHERE track='reading' AND checked=1").get().n;

  res.json({
    total_sessions: completed.length,
    streak,
    total_minutes: completed.reduce((sum, s) => sum + (s.duration || 30), 0),
    calendar,
    speaking_tasks_done: speakingDone,
    reading_tasks_done: readingDone
  });
});

app.get('/api/vocab', (req, res) => {
  res.json(db.prepare('SELECT * FROM vocab ORDER BY session_date DESC, jp').all());
});

app.get('/api/flags', (req, res) => {
  res.json(db.prepare('SELECT * FROM progress_flags').all());
});

app.post('/api/flags', (req, res) => {
  const { area, status } = req.body;
  if (!area) return res.status(400).json({ error: 'area required' });
  db.prepare('INSERT OR REPLACE INTO progress_flags (area, status) VALUES (?, ?)').run(area, status || 'weak');
  res.json({ success: true });
});

app.delete('/api/flags/:area', (req, res) => {
  db.prepare('DELETE FROM progress_flags WHERE area = ?').run(decodeURIComponent(req.params.area));
  res.json({ success: true });
});

const localIP = getLocalIP();
app.listen(PORT, '0.0.0.0', () => {
  console.log('Japanese Tracker running:');
  console.log(`  Local:   http://localhost:${PORT}`);
  console.log(`  Network: http://${localIP}:${PORT}`);
});

startScheduler(db);
