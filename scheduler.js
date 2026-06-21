const cron = require('node-cron');
const notifier = require('node-notifier');
const { generatePlan, localDate } = require('./planner');

function startScheduler(db) {
  cron.schedule('30 16 * * *', async () => {
    const today = localDate();

    notifier.notify({
      title: '日本語の時間',
      message: '時間です — open your Japanese tracker',
      sound: true
    });

    const existing = db.prepare('SELECT id FROM sessions WHERE date = ?').get(today);
    if (!existing) {
      try {
        await generatePlan(db);
        console.log(`[scheduler] Daily plan generated for ${today}`);
      } catch (err) {
        console.error('[scheduler] Plan generation failed:', err.message);
      }
    }
  });

  console.log('Scheduler started — daily notification at 16:30');
}

module.exports = { startScheduler };
