const Anthropic = require('@anthropic-ai/sdk');

const SYSTEM_PROMPT = `You are a Japanese tutor generating a daily 30-minute study session plan. The user's primary goal is speaking. Reading/script recognition is secondary.

You will receive the user's full study history as JSON. Generate today's plan adapted to their progress. If they are a beginner (fewer than 5 sessions), start with absolute basics: greetings, self-introduction, hiragana rows 1-2. As sessions increase, build on prior material and introduce new concepts progressively. If weak areas are flagged, weave them into the plan.

Respond ONLY with valid JSON, no markdown, no explanation:
{
  "speaking": [
    { "task": "task description", "detail": "romanization or extra context" },
    { "task": "...", "detail": "..." },
    { "task": "...", "detail": "..." }
  ],
  "reading": [
    { "task": "...", "detail": "..." },
    { "task": "...", "detail": "..." }
  ],
  "focus_note": "one sentence on what to prioritize today based on history",
  "vocab": [
    { "jp": "japanese word", "ro": "romanization", "en": "english meaning" }
  ]
}

Always include 3 speaking tasks, 2 reading tasks, and 3-5 vocab items relevant to today's tasks.`;

function localDate() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function generatePlan(db) {
  const today = localDate();
  const client = new Anthropic();

  const sessions = db.prepare(`
    SELECT s.id, s.date, s.completed, s.focus_note,
           json_group_array(json_object(
             'text', t.text, 'detail', t.detail, 'track', t.track, 'checked', t.checked
           )) as tasks
    FROM sessions s
    LEFT JOIN tasks t ON t.session_id = s.id
    WHERE s.date != ?
    GROUP BY s.id
    ORDER BY s.date DESC
    LIMIT 30
  `).all(today);

  const flags = db.prepare('SELECT area, status FROM progress_flags').all();

  const history = {
    session_count: sessions.length,
    past_sessions: sessions.map(s => ({
      date: s.date,
      completed: !!s.completed,
      focus_note: s.focus_note,
      tasks: JSON.parse(s.tasks || '[]').filter(t => t.text)
    })),
    weak_areas: flags
  };

  const stream = await client.messages.stream({
    model: 'claude-opus-4-8',
    max_tokens: 2048,
    thinking: { type: 'adaptive' },
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: JSON.stringify(history) }]
  });

  const message = await stream.finalMessage();
  let text = message.content.find(b => b.type === 'text')?.text?.trim() || '';
  // Strip markdown code fence if present
  text = text.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');

  const plan = JSON.parse(text);

  // Replace existing session for today
  const existing = db.prepare('SELECT id FROM sessions WHERE date = ?').get(today);
  if (existing) {
    db.prepare('DELETE FROM tasks WHERE session_id = ?').run(existing.id);
    db.prepare('DELETE FROM sessions WHERE id = ?').run(existing.id);
  }

  const sessionResult = db.prepare(
    'INSERT INTO sessions (date, focus_note) VALUES (?, ?)'
  ).run(today, plan.focus_note);
  const sessionId = sessionResult.lastInsertRowid;

  const insertTask = db.prepare(
    'INSERT INTO tasks (session_id, text, detail, track) VALUES (?, ?, ?, ?)'
  );
  for (const t of (plan.speaking || [])) {
    insertTask.run(sessionId, t.task, t.detail || '', 'speaking');
  }
  for (const t of (plan.reading || [])) {
    insertTask.run(sessionId, t.task, t.detail || '', 'reading');
  }

  const insertVocab = db.prepare(
    'INSERT OR IGNORE INTO vocab (jp, ro, en, session_date) VALUES (?, ?, ?, ?)'
  );
  for (const v of (plan.vocab || [])) {
    if (v.jp) insertVocab.run(v.jp, v.ro || '', v.en || '', today);
  }

  return { sessionId };
}

module.exports = { generatePlan, localDate };
