const { getDb, closeDb, runInTransaction } = require('../config/db');
const { initializeDatabase } = require('./init');
const { getLocalDateStr, addDays, isScheduleActiveOnDate } = require('../utils/dateTime');
const { roundQty } = require('../utils/numbers');
const medicinesRepo = require('../repositories/medicines.repo');
const schedulesRepo = require('../repositories/schedules.repo');
const logsRepo = require('../repositories/logs.repo');
const stockTxRepo = require('../repositories/stockTransactions.repo');

function seedDemoData({ reset = false } = {}, db = getDb()) {
  initializeDatabase(db);

  if (!reset && medicinesRepo.countAll(db) > 0) {
    return { seeded: false, reason: 'Database already contains data.' };
  }

  return runInTransaction((txDb) => {
    if (reset) {
      txDb.exec('DELETE FROM stock_transactions;');
      txDb.exec('DELETE FROM dose_logs;');
      txDb.exec('DELETE FROM schedules;');
      txDb.exec('DELETE FROM medicines;');
    }

    const today = getLocalDateStr();
    const start14 = addDays(today, -14);

    // 1. Healthy twice-daily tablet
    const metformin = medicinesRepo.create(
      {
        name: 'Metformin',
        generic_name: 'Metformin Hydrochloride',
        dosage_amount: 500,
        dosage_unit: 'mg',
        form: 'tablet',
        category: 'Endocrinology',
        instructions: 'Take with morning and evening meals',
        stock_quantity: 42,
        stock_unit: 'tablets',
        low_stock_threshold: 10,
        expiry_date: addDays(today, 240),
        batch_number: 'MET-2608',
        status: 'active',
        color_tag: '#10B981'
      },
      txDb
    );

    // 2. Daily vitamin capsule
    const vitaminD = medicinesRepo.create(
      {
        name: 'Vitamin D3',
        generic_name: 'Cholecalciferol',
        dosage_amount: 2000,
        dosage_unit: 'IU',
        form: 'capsule',
        category: 'Supplements',
        instructions: 'Take after breakfast for best absorption',
        stock_quantity: 28,
        stock_unit: 'capsules',
        low_stock_threshold: 7,
        expiry_date: addDays(today, 365),
        batch_number: 'VD3-9912',
        status: 'active',
        color_tag: '#0EA5E9'
      },
      txDb
    );

    // 3. Low-stock liquid syrup (ml unit deduction!)
    const amoxicillin = medicinesRepo.create(
      {
        name: 'Amoxicillin Oral Suspension',
        generic_name: 'Amoxicillin Trihydrate',
        dosage_amount: 250,
        dosage_unit: 'mg',
        form: 'syrup',
        category: 'Antibiotic',
        instructions: 'Shake well before measuring 5 ml dose',
        stock_quantity: 15,
        stock_unit: 'ml',
        low_stock_threshold: 25,
        expiry_date: addDays(today, 95),
        batch_number: 'AMX-4410',
        status: 'active',
        color_tag: '#F59E0B'
      },
      txDb
    );

    // 4. Expiring soon tablet
    const atorvastatin = medicinesRepo.create(
      {
        name: 'Atorvastatin',
        generic_name: 'Atorvastatin Calcium',
        dosage_amount: 10,
        dosage_unit: 'mg',
        form: 'tablet',
        category: 'Cardiology',
        instructions: 'Take once nightly at bedtime',
        stock_quantity: 18,
        stock_unit: 'tablets',
        low_stock_threshold: 6,
        expiry_date: addDays(today, 12),
        batch_number: 'ATV-1182',
        status: 'active',
        color_tag: '#6366F1'
      },
      txDb
    );

    // 5. Expired allergy tablet (specific days)
    const cetirizine = medicinesRepo.create(
      {
        name: 'Cetirizine',
        generic_name: 'Cetirizine Hydrochloride',
        dosage_amount: 10,
        dosage_unit: 'mg',
        form: 'tablet',
        category: 'Allergy',
        instructions: 'Take in the evening on Mon, Wed, Fri',
        stock_quantity: 6,
        stock_unit: 'tablets',
        low_stock_threshold: 5,
        expiry_date: addDays(today, -5),
        batch_number: 'CTZ-0402',
        status: 'active',
        color_tag: '#EC4899'
      },
      txDb
    );

    // 6. Archived medicine with preserved intake history
    const ibuprofen = medicinesRepo.create(
      {
        name: 'Ibuprofen',
        generic_name: 'Ibuprofen USP',
        dosage_amount: 400,
        dosage_unit: 'mg',
        form: 'tablet',
        category: 'Pain Relief',
        instructions: 'Completed short-term post-dental course',
        stock_quantity: 12,
        stock_unit: 'tablets',
        low_stock_threshold: 5,
        expiry_date: addDays(today, 180),
        batch_number: 'IBU-7730',
        status: 'archived',
        color_tag: '#64748B'
      },
      txDb
    );

    const allMeds = [metformin, vitaminD, amoxicillin, atorvastatin, cetirizine, ibuprofen];

    // Record initial stock transactions
    for (const med of allMeds) {
      stockTxRepo.create(
        {
          medicine_id: med.id,
          transaction_type: 'initial',
          quantity_change: med.stock_quantity,
          quantity_after: med.stock_quantity,
          note: 'Initial inventory baseline',
          created_at: `${start14}T07:00:00.000Z`
        },
        txDb
      );
    }

    // Add one refill transaction for Metformin 5 days ago
    stockTxRepo.create(
      {
        medicine_id: metformin.id,
        transaction_type: 'refill',
        quantity_change: 30,
        quantity_after: 54,
        note: 'Monthly pharmacy refill',
        created_at: `${addDays(today, -5)}T11:30:00.000Z`
      },
      txDb
    );

    const schedules = [
      schedulesRepo.create(
        {
          medicine_id: metformin.id,
          dose_per_intake: 1,
          scheduled_time: '08:00',
          frequency_type: 'daily',
          start_date: start14,
          reminder_enabled: 1,
          snooze_minutes: 10,
          is_active: 1
        },
        txDb
      ),
      schedulesRepo.create(
        {
          medicine_id: metformin.id,
          dose_per_intake: 1,
          scheduled_time: '20:00',
          frequency_type: 'daily',
          start_date: start14,
          reminder_enabled: 1,
          snooze_minutes: 10,
          is_active: 1
        },
        txDb
      ),
      schedulesRepo.create(
        {
          medicine_id: vitaminD.id,
          dose_per_intake: 1,
          scheduled_time: '09:00',
          frequency_type: 'daily',
          start_date: start14,
          reminder_enabled: 1,
          snooze_minutes: 15,
          is_active: 1
        },
        txDb
      ),
      schedulesRepo.create(
        {
          medicine_id: amoxicillin.id,
          dose_per_intake: 5,
          scheduled_time: '08:30',
          frequency_type: 'daily',
          start_date: addDays(today, -7),
          reminder_enabled: 1,
          snooze_minutes: 10,
          is_active: 1
        },
        txDb
      ),
      schedulesRepo.create(
        {
          medicine_id: amoxicillin.id,
          dose_per_intake: 5,
          scheduled_time: '14:30',
          frequency_type: 'daily',
          start_date: addDays(today, -7),
          reminder_enabled: 1,
          snooze_minutes: 10,
          is_active: 1
        },
        txDb
      ),
      schedulesRepo.create(
        {
          medicine_id: amoxicillin.id,
          dose_per_intake: 5,
          scheduled_time: '21:30',
          frequency_type: 'daily',
          start_date: addDays(today, -7),
          reminder_enabled: 1,
          snooze_minutes: 10,
          is_active: 1
        },
        txDb
      ),
      schedulesRepo.create(
        {
          medicine_id: atorvastatin.id,
          dose_per_intake: 1,
          scheduled_time: '22:30',
          frequency_type: 'daily',
          start_date: start14,
          reminder_enabled: 1,
          snooze_minutes: 10,
          is_active: 1
        },
        txDb
      ),
      schedulesRepo.create(
        {
          medicine_id: cetirizine.id,
          dose_per_intake: 1,
          scheduled_time: '19:00',
          frequency_type: 'specific_days',
          days_of_week: JSON.stringify([1, 3, 5]),
          start_date: start14,
          reminder_enabled: 1,
          snooze_minutes: 10,
          is_active: 1
        },
        txDb
      ),
      // Inactive schedule belonging to archived Ibuprofen (kept for historical context)
      schedulesRepo.create(
        {
          medicine_id: ibuprofen.id,
          dose_per_intake: 1,
          scheduled_time: '13:00',
          frequency_type: 'daily',
          start_date: start14,
          end_date: addDays(today, -5),
          reminder_enabled: 0,
          snooze_minutes: 10,
          is_active: 0
        },
        txDb
      )
    ];

    const medMap = new Map(allMeds.map((m) => [m.id, m]));

    // Populate 14 days of realistic historical logs (-14..-1)
    let logCounter = 0;
    for (let offset = -14; offset <= -1; offset += 1) {
      const dateStr = addDays(today, offset);
      for (const sched of schedules) {
        const med = medMap.get(sched.medicine_id);
        const shouldRun =
          sched.medicine_id === ibuprofen.id
            ? dateStr >= start14 && dateStr <= addDays(today, -5)
            : isScheduleActiveOnDate(sched, dateStr);

        if (!shouldRun) continue;

        logCounter += 1;
        let status = 'taken';
        let notes = null;
        if (logCounter % 11 === 0) {
          status = 'skipped';
          notes = 'Fasting blood test / skipped per routine';
        } else if (logCounter % 17 === 0) {
          status = 'missed';
          notes = 'Auto-marked missed after grace window';
        }

        const takenAt = status === 'taken' ? `${dateStr}T${sched.scheduled_time}:00.000Z` : null;
        const deducted = status === 'taken' ? roundQty(sched.dose_per_intake) : 0;

        logsRepo.create(
          {
            medicine_id: med.id,
            schedule_id: sched.id,
            medicine_name_snapshot: med.name,
            dosage_snapshot: `${med.dosage_amount} ${med.dosage_unit}`,
            stock_unit_snapshot: med.stock_unit,
            scheduled_date: dateStr,
            scheduled_time: sched.scheduled_time,
            status,
            taken_at: takenAt,
            quantity_deducted: deducted,
            notes
          },
          txDb
        );
      }
    }

    return { seeded: true, medicinesCreated: allMeds.length, logsCreated: logCounter };
  }, db);
}

if (require.main === module) {
  try {
    const forceReset = process.argv.includes('--reset');
    const result = seedDemoData({ reset: forceReset });
    console.log('Seed result:', result);
  } finally {
    closeDb();
  }
}

module.exports = { seedDemoData };
