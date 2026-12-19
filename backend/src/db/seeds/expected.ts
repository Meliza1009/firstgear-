// Independent fixture totals for the Monday rehearsal, before any user actions.
// Rupee amounts are kept in paise. No calls into the report or invoice calculators.
export const rehearsalTime = '2026-12-21T06:10:00+05:30';

const monday = {
  income: {
    bySource: { course_fee: 0, extra_lesson: 38_136, licence_service: 0, refresher: 0 },
    gstPaise: 6_864, governmentFeesPaise: 0,
  },
  collected: { cash: 0, card: 45_000, upi: 0 },
  outstandingPaise: 2_505_000,
  firstTryPassRate: { passed: 0, attempts: 0 },
  enquiryConversion: { enrolled: 0, enquiries: 0 },
  totalFuelPaise: 160_000, totalServicePaise: 0, breakdowns: 0,
  instructorMinutes: 0, instructorPayPaise: 0,
};

export const expected = {
  today: monday,
  week: monday,
  month: {
    // Nine Car Learner, two Car + Licence and two scooter bills plus the
    // ₹450 extra lesson, ₹590 assistance and three ₹700 refresher sessions.
    income: {
      bySource: { course_fee: 8_093_219, extra_lesson: 38_136, licence_service: 50_000, refresher: 177_966 },
      gstPaise: 1_504_679, governmentFeesPaise: 35_000,
    },
    collected: { cash: 2_450_000, card: 2_444_000, upi: 2_875_000 },
    outstandingPaise: 2_505_000,
    firstTryPassRate: { passed: 1, attempts: 3 },
    enquiryConversion: { enrolled: 13, enquiries: 18 },
    totalFuelPaise: 3_853_000, totalServicePaise: 1_448_000, breakdowns: 4,
    // 38 completed car lessons (including the trial) and one scooter lesson.
    instructorMinutes: 1740, instructorPayPaise: 870_000,
  },
};
