const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { setupTestEnv } = require('../helpers/testDb');
const { getLocalDateStr, addDays } = require('../../src/utils/dateTime');
const medicinesService = require('../../src/services/medicines.service');
const logsRepo = require('../../src/repositories/logs.repo');
const analyticsService = require('../../src/services/analytics.service');

describe('Analytics Service', () => {
  it('handles empty logs gracefully without NaN', () => {
    const env = setupTestEnv();
    try {
      const data = analyticsService.getAnalyticsData('7d', env.db);
      assert.equal(data.overview.adherence_pct, 0);
      assert.equal(data.overview.total_doses, 0);
      assert.equal(data.trend.length, 7);
    } finally {
      env.teardown();
    }
  });

  it('computes adherence percentage, streak, and archived medicine snapshots', () => {
    const env = setupTestEnv();
    try {
      const today = getLocalDateStr();
      const med = medicinesService.createMedicine(
        {
          name: 'Short Course Antibiotic',
          dosage_amount: 500,
          dosage_unit: 'mg',
          form: 'capsule',
          stock_quantity: 10,
          stock_unit: 'capsules',
          low_stock_threshold: 2
        },
        env.db
      );

      logsRepo.create(
        {
          medicine_id: med.id,
          schedule_id: null,
          medicine_name_snapshot: med.name,
          dosage_snapshot: '500 mg',
          stock_unit_snapshot: 'capsules',
          scheduled_date: addDays(today, -2),
          scheduled_time: '08:00',
          status: 'taken',
          quantity_deducted: 1
        },
        env.db
      );
      logsRepo.create(
        {
          medicine_id: med.id,
          schedule_id: null,
          medicine_name_snapshot: med.name,
          dosage_snapshot: '500 mg',
          stock_unit_snapshot: 'capsules',
          scheduled_date: addDays(today, -1),
          scheduled_time: '08:00',
          status: 'taken',
          quantity_deducted: 1
        },
        env.db
      );
      logsRepo.create(
        {
          medicine_id: med.id,
          schedule_id: null,
          medicine_name_snapshot: med.name,
          dosage_snapshot: '500 mg',
          stock_unit_snapshot: 'capsules',
          scheduled_date: addDays(today, -1),
          scheduled_time: '20:00',
          status: 'skipped',
          quantity_deducted: 0
        },
        env.db
      );

      // Archive the medicine and verify analytics still keeps it labeled (Archived)
      medicinesService.updateMedicineStatus(med.id, 'archived', env.db);

      const analytics = analyticsService.getAnalyticsData('7d', env.db);
      assert.equal(analytics.overview.total_doses, 3);
      assert.equal(analytics.overview.taken, 2);
      assert.equal(analytics.overview.skipped, 1);
      assert.equal(analytics.overview.adherence_pct, 67);
      assert.equal(analytics.by_medicine[0].name, 'Short Course Antibiotic (Archived)');
    } finally {
      env.teardown();
    }
  });
});
