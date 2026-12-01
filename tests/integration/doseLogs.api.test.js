const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { setupTestEnv } = require('../helpers/testDb');
const { getLocalDateStr } = require('../../src/utils/dateTime');

describe('Dose Logging, Stock Deduction & CSV Export API', () => {
  let env;

  beforeEach(() => {
    env = setupTestEnv();
  });

  afterEach(() => {
    env.teardown();
  });

  it('deducts stock in stock_unit atomically, prevents duplicate takes, and handles insufficient stock', async () => {
    const today = getLocalDateStr();
    const medRes = await request(env.app)
      .post('/api/v1/medicines')
      .send({
        name: 'Amoxicillin Syrup',
        dosage_amount: 250,
        dosage_unit: 'mg',
        form: 'syrup',
        stock_quantity: 12,
        stock_unit: 'ml',
        low_stock_threshold: 10,
        schedules: [
          { scheduled_time: '09:00', dose_per_intake: 5, frequency_type: 'daily', start_date: today },
          { scheduled_time: '21:00', dose_per_intake: 5, frequency_type: 'daily', start_date: today }
        ]
      });
    assert.equal(medRes.status, 201);
    const medId = medRes.body.data.id;
    const [s1, s2] = medRes.body.data.schedules;

    // 1st take: 12 ml -> 7 ml
    const t1 = await request(env.app).post('/api/v1/logs/take').send({
      schedule_id: s1.id,
      scheduled_date: today
    });
    assert.equal(t1.status, 200);
    assert.equal(t1.body.data.medicine.stock_quantity, 7);
    assert.equal(t1.body.data.log.quantity_deducted, 5);

    // Duplicate take same slot -> 409 ALREADY_TAKEN
    const dup = await request(env.app).post('/api/v1/logs/take').send({
      schedule_id: s1.id,
      scheduled_date: today
    });
    assert.equal(dup.status, 409);
    assert.equal(dup.body.error.code, 'ALREADY_TAKEN');

    // 2nd take: 7 ml -> 2 ml
    const t2 = await request(env.app).post('/api/v1/logs/take').send({
      schedule_id: s2.id,
      scheduled_date: today
    });
    assert.equal(t2.status, 200);
    assert.equal(t2.body.data.medicine.stock_quantity, 2);

    // Ad-hoc requiring 5 ml when only 2 ml left -> 409 INSUFFICIENT_STOCK
    const insufficient = await request(env.app).post('/api/v1/logs/adhoc').send({
      medicine_id: medId,
      quantity: 5,
      notes: '=SUM(A1:A2)' // Formula injection test for CSV export
    });
    assert.equal(insufficient.status, 409);
    assert.equal(insufficient.body.error.code, 'INSUFFICIENT_STOCK');

    // With allow_partial_clamp -> logs & clamps to 0
    const clamped = await request(env.app).post('/api/v1/logs/adhoc').send({
      medicine_id: medId,
      quantity: 5,
      notes: '=SUM(A1:A2)',
      allow_partial_clamp: true
    });
    assert.equal(clamped.status, 201);
    assert.equal(clamped.body.data.medicine.stock_quantity, 0);

    // CSV export neutralizes leading '=' formula
    const csvRes = await request(env.app).get('/api/v1/logs/export');
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers['content-type'], /text\/csv/);
    assert.ok(csvRes.text.includes("'=SUM(A1:A2)"));
  });

  it('supports restock, snooze, and skip endpoints', async () => {
    const today = getLocalDateStr();
    const medRes = await request(env.app)
      .post('/api/v1/medicines')
      .send({
        name: 'Vitamin C',
        dosage_amount: 500,
        dosage_unit: 'mg',
        form: 'tablet',
        stock_quantity: 5,
        stock_unit: 'tablets',
        low_stock_threshold: 5,
        schedules: [{ scheduled_time: '10:00', dose_per_intake: 1, frequency_type: 'daily', start_date: today }]
      });
    const medId = medRes.body.data.id;
    const schedId = medRes.body.data.schedules[0].id;

    const snoozeRes = await request(env.app).post('/api/v1/logs/snooze').send({
      schedule_id: schedId,
      scheduled_date: today,
      snooze_minutes: 15
    });
    assert.equal(snoozeRes.status, 200);
    assert.equal(snoozeRes.body.data.log.status, 'snoozed');

    const skipRes = await request(env.app).post('/api/v1/logs/skip').send({
      schedule_id: schedId,
      scheduled_date: today,
      notes: 'Took later'
    });
    assert.equal(skipRes.status, 200);
    assert.equal(skipRes.body.data.log.status, 'skipped');

    const restockRes = await request(env.app).post(`/api/v1/medicines/${medId}/restock`).send({
      quantity: 25,
      note: 'Refill pack'
    });
    assert.equal(restockRes.status, 200);
    assert.equal(restockRes.body.data.medicine.stock_quantity, 30);
  });
});
