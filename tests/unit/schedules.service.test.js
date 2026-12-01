const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { isScheduleActiveOnDate, getTimeBucket, addDays } = require('../../src/utils/dateTime');
const { setupTestEnv } = require('../helpers/testDb');
const medicinesService = require('../../src/services/medicines.service');
const schedulesService = require('../../src/services/schedules.service');

describe('Schedule Recurrence & Daily Projection', () => {
  it('handles daily, specific_days, and interval_days recurrence accurately', () => {
    const start = '2026-11-02'; // Monday (day 1)

    const daily = { is_active: 1, frequency_type: 'daily', start_date: start, end_date: '2026-11-05' };
    assert.equal(isScheduleActiveOnDate(daily, '2026-11-01'), false);
    assert.equal(isScheduleActiveOnDate(daily, '2026-11-02'), true);
    assert.equal(isScheduleActiveOnDate(daily, '2026-11-05'), true);
    assert.equal(isScheduleActiveOnDate(daily, '2026-11-06'), false);

    const specific = {
      is_active: 1,
      frequency_type: 'specific_days',
      days_of_week: '[1,3,5]',
      start_date: start,
      end_date: null
    };
    assert.equal(isScheduleActiveOnDate(specific, '2026-11-02'), true);  // Mon
    assert.equal(isScheduleActiveOnDate(specific, '2026-11-03'), false); // Tue
    assert.equal(isScheduleActiveOnDate(specific, '2026-11-04'), true);  // Wed

    const interval = {
      is_active: 1,
      frequency_type: 'interval_days',
      interval_days: 3,
      start_date: start,
      end_date: null
    };
    assert.equal(isScheduleActiveOnDate(interval, '2026-11-02'), true);
    assert.equal(isScheduleActiveOnDate(interval, '2026-11-03'), false);
    assert.equal(isScheduleActiveOnDate(interval, '2026-11-05'), true);
  });

  it('buckets times of day cleanly', () => {
    assert.equal(getTimeBucket('08:00'), 'morning');
    assert.equal(getTimeBucket('14:30'), 'afternoon');
    assert.equal(getTimeBucket('19:00'), 'evening');
    assert.equal(getTimeBucket('22:30'), 'night');
    assert.equal(getTimeBucket('01:15'), 'night');
  });

  it('excludes paused and archived medicines from future daily schedules', () => {
    const env = setupTestEnv();
    try {
      const tomorrow = addDays('2026-11-30', 1);
      const med = medicinesService.createMedicine(
        {
          name: 'Lisinopril',
          dosage_amount: 10,
          dosage_unit: 'mg',
          form: 'tablet',
          stock_quantity: 30,
          stock_unit: 'tablets',
          low_stock_threshold: 5,
          schedules: [
            {
              scheduled_time: '08:00',
              dose_per_intake: 1,
              frequency_type: 'daily',
              start_date: '2026-11-01'
            }
          ]
        },
        env.db
      );

      let daily = schedulesService.getDailySchedule(tomorrow, env.db);
      assert.equal(daily.slots.length, 1);

      medicinesService.updateMedicineStatus(med.id, 'paused', env.db);
      daily = schedulesService.getDailySchedule(tomorrow, env.db);
      assert.equal(daily.slots.length, 0);

      medicinesService.updateMedicineStatus(med.id, 'archived', env.db);
      daily = schedulesService.getDailySchedule(tomorrow, env.db);
      assert.equal(daily.slots.length, 0);
    } finally {
      env.teardown();
    }
  });
});
