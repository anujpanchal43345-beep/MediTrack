const { reconcileMissedDoses } = require('./schedules.service');

let timerHandle = null;

function startMissedDoseJob({ intervalMs = 5 * 60 * 1000 } = {}) {
  try {
    reconcileMissedDoses({ lookbackDays: 7 });
  } catch (err) {
    console.error('[MissedDoseJob] Initial reconciliation failed:', err.message);
  }

  timerHandle = setInterval(() => {
    try {
      reconcileMissedDoses({ lookbackDays: 2 });
    } catch (err) {
      console.error('[MissedDoseJob] Periodic reconciliation failed:', err.message);
    }
  }, intervalMs);

  if (typeof timerHandle.unref === 'function') {
    timerHandle.unref();
  }
  return timerHandle;
}

function stopMissedDoseJob() {
  if (timerHandle) {
    clearInterval(timerHandle);
    timerHandle = null;
  }
}

module.exports = { startMissedDoseJob, stopMissedDoseJob };
