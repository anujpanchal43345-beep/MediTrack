const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { setupTestEnv } = require('../helpers/testDb');
const { seedDemoData } = require('../../src/db/seed');

describe('Dashboard, Analytics, Settings & Demo Seed API', () => {
  let env;

  beforeEach(() => {
    env = setupTestEnv();
    seedDemoData({ reset: true }, env.db);
  });

  afterEach(() => {
    env.teardown();
  });

  it('serves dashboard summary, analytics charts data, settings & JSON backup', async () => {
    const dash = await request(env.app).get('/api/v1/dashboard/summary');
    assert.equal(dash.status, 200);
    assert.equal(dash.body.data.kpis.active_medicines, 5);
    assert.ok(dash.body.data.alerts.expired.length >= 1);
    assert.ok(dash.body.data.alerts.low_stock.length >= 1);

    const analytics = await request(env.app).get('/api/v1/analytics?range=30d');
    assert.equal(analytics.status, 200);
    assert.equal(analytics.body.data.trend.length, 30);
    assert.equal(analytics.body.data.by_time_of_day.length, 4);
    assert.ok(analytics.body.data.by_medicine.some((m) => m.name.includes('(Archived)')));

    const putSettings = await request(env.app).put('/api/v1/settings').send({
      theme: 'dark',
      expiry_warning_days: 45
    });
    assert.equal(putSettings.status, 200);
    assert.equal(putSettings.body.data.theme, 'dark');
    assert.equal(putSettings.body.data.expiry_warning_days, 45);

    const backup = await request(env.app).get('/api/v1/settings/backup');
    assert.equal(backup.status, 200);
    const parsed = JSON.parse(backup.text);
    assert.equal(parsed.app, 'MediTrack');
    assert.equal(parsed.medicines.length, 6);
  });
});
