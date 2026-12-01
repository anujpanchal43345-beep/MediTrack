const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { setupTestEnv } = require('../helpers/testDb');
const { getLocalDateStr, addDays } = require('../../src/utils/dateTime');
const medicinesService = require('../../src/services/medicines.service');
const alertsService = require('../../src/services/alerts.service');

describe('Alerts & Expiry Classification', () => {
  it('classifies expired, expiring soon, and low stock items accurately', () => {
    const env = setupTestEnv();
    try {
      const today = getLocalDateStr();

      medicinesService.createMedicine(
        {
          name: 'Expired Drops',
          dosage_amount: 5,
          dosage_unit: 'ml',
          form: 'drops',
          stock_quantity: 20,
          stock_unit: 'ml',
          low_stock_threshold: 5,
          expiry_date: addDays(today, -3)
        },
        env.db
      );

      medicinesService.createMedicine(
        {
          name: 'Expiring Syrup',
          dosage_amount: 100,
          dosage_unit: 'mg',
          form: 'syrup',
          stock_quantity: 10,
          stock_unit: 'ml',
          low_stock_threshold: 15,
          expiry_date: addDays(today, 10)
        },
        env.db
      );

      medicinesService.createMedicine(
        {
          name: 'Healthy Tabs',
          dosage_amount: 500,
          dosage_unit: 'mg',
          form: 'tablet',
          stock_quantity: 50,
          stock_unit: 'tablets',
          low_stock_threshold: 10,
          expiry_date: addDays(today, 200)
        },
        env.db
      );

      const alerts = alertsService.getAlerts(env.db);
      assert.equal(alerts.summary.expired_count, 1);
      assert.equal(alerts.summary.expiring_soon_count, 1);
      assert.equal(alerts.summary.low_stock_count, 1);
      assert.equal(alerts.expired[0].name, 'Expired Drops');
      assert.equal(alerts.expiring_soon[0].name, 'Expiring Syrup');
      assert.equal(alerts.low_stock[0].name, 'Expiring Syrup');
    } finally {
      env.teardown();
    }
  });
});
