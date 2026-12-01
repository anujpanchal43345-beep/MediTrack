const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { setupTestEnv } = require('../helpers/testDb');
const { getLocalDateStr } = require('../../src/utils/dateTime');

describe('Medicines REST API', () => {
  let env;

  beforeEach(() => {
    env = setupTestEnv();
  });

  afterEach(() => {
    env.teardown();
  });

  it('rejects invalid payloads with 400 validation errors', async () => {
    const res = await request(env.app).post('/api/v1/medicines').send({
      name: 'X',
      dosage_amount: -5,
      dosage_unit: 'mg',
      form: 'tablet',
      stock_quantity: -1,
      stock_unit: 'tablets'
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });

  it('creates, updates, archives while preserving history, and blocks hard delete with history', async () => {
    const today = getLocalDateStr();
    const createRes = await request(env.app)
      .post('/api/v1/medicines')
      .send({
        name: 'Metformin',
        dosage_amount: 500,
        dosage_unit: 'mg',
        form: 'tablet',
        stock_quantity: 20,
        stock_unit: 'tablets',
        low_stock_threshold: 5,
        schedules: [
          {
            scheduled_time: '08:00',
            dose_per_intake: 1,
            frequency_type: 'daily',
            start_date: today
          }
        ]
      });

    assert.equal(createRes.status, 201);
    const medId = createRes.body.data.id;
    const schedId = createRes.body.data.schedules[0].id;

    // Take one dose so history exists
    const takeRes = await request(env.app).post('/api/v1/logs/take').send({
      schedule_id: schedId,
      scheduled_date: today
    });
    assert.equal(takeRes.status, 200);

    // Archive medicine
    const archiveRes = await request(env.app)
      .patch(`/api/v1/medicines/${medId}/status`)
      .send({ status: 'archived' });
    assert.equal(archiveRes.status, 200);
    assert.equal(archiveRes.body.data.status, 'archived');

    // History still preserved!
    const histRes = await request(env.app).get('/api/v1/logs');
    assert.equal(histRes.status, 200);
    assert.equal(histRes.body.data.items.length, 1);
    assert.equal(histRes.body.data.items[0].medicine_name_snapshot, 'Metformin');

    // Hard delete blocked because history exists
    const delRes = await request(env.app).delete(`/api/v1/medicines/${medId}`);
    assert.equal(delRes.status, 409);
    assert.equal(delRes.body.error.code, 'MEDICINE_HAS_HISTORY');
  });
});
