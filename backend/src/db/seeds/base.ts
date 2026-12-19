export const settings = [
  { key: 'opening_time', value: '06:00', isSample: false, description: 'School opening time in Pune.' },
  { key: 'closing_time', value: '20:00', isSample: false, description: 'School closing time in Pune.' },
  { key: 'late_cancel_hours', value: 3, isSample: false, description: 'Hours before a lesson when a learner cancellation counts.' },
  { key: 'extra_lesson_price_paise', value: 45000, isSample: false, description: 'Price of an extra lesson in paise.' },
  { key: 'morning_shift', value: { start: '06:00', end: '13:00' }, isSample: true, description: 'Morning instructor shift in Pune.' },
  { key: 'evening_shift', value: { start: '13:00', end: '20:00' }, isSample: true, description: 'Evening instructor shift in Pune.' },
  { key: 'slot_step_minutes', value: 15, isSample: true, description: 'Minutes between offered booking starts.' },
  { key: 'pickup_gap_minutes', value: 15, isSample: true, description: 'Travel gap before and after a pick-up lesson.' },
  { key: 'gst_rate_bp', value: 1800, isSample: false, description: 'GST rate in basis points.' },
  { key: 'prices_include_gst', value: true, isSample: false, description: 'Course prices already include GST.' },
  { key: 'quiz_question_count', value: 10, isSample: true, description: 'Questions per practice test.' },
  { key: 'quiz_ready_percent', value: 80, isSample: true, description: 'Practice test readiness threshold.' },
  { key: 'vehicle_reminder_days', value: 14, isSample: true, description: 'Days ahead for vehicle paper reminders.' },
  { key: 'licence_reminder_days', value: 30, isSample: true, description: 'Days ahead for learner licence reminders.' },
  { key: 'test_block_minutes', value: 120, isSample: true, description: 'Minutes a school car is reserved for a driving test.' },
  { key: 'week_starts_on', value: 'Monday', isSample: true, description: 'First day of a report week in Pune.' },
] as const;

export const courses = [
  {
    code: 'two_wheeler', name: 'Two-Wheeler', vehicleType: 'scooter', pricePaise: 350000,
    pricedPerLesson: false, lessonsIncluded: 10, lessonMinutes: 30, simulatorSessions: 0,
    includesPickup: false, includesTheoryClasses: false, includesRoadSignsClass: true,
    includesLicenceHelp: false, forLicenceHolders: false,
  },
  {
    code: 'car_learner', name: 'Car Learner', vehicleType: 'car', pricePaise: 750000,
    pricedPerLesson: false, lessonsIncluded: 20, lessonMinutes: 45, simulatorSessions: 4,
    includesPickup: true, includesTheoryClasses: true, includesRoadSignsClass: false,
    includesLicenceHelp: false, forLicenceHolders: false,
  },
  {
    code: 'car_licence', name: 'Car + Licence', vehicleType: 'car', pricePaise: 1050000,
    pricedPerLesson: false, lessonsIncluded: 20, lessonMinutes: 45, simulatorSessions: 4,
    includesPickup: true, includesTheoryClasses: true, includesRoadSignsClass: false,
    includesLicenceHelp: true, forLicenceHolders: false,
  },
  {
    code: 'refresher', name: 'Refresher', vehicleType: null, pricePaise: 70000,
    pricedPerLesson: true, lessonsIncluded: null, lessonMinutes: 60, simulatorSessions: 0,
    includesPickup: false, includesTheoryClasses: false, includesRoadSignsClass: false,
    includesLicenceHelp: false, forLicenceHolders: true,
  },
] as const;

export const skills = [
  { vehicleType: 'car', name: 'Steering', sortOrder: 1 },
  { vehicleType: 'car', name: 'Reverse parking', sortOrder: 2 },
  { vehicleType: 'car', name: 'Hill start', sortOrder: 3 },
  { vehicleType: 'scooter', name: 'Balance', sortOrder: 1 },
  { vehicleType: 'scooter', name: 'Braking', sortOrder: 2 },
  { vehicleType: 'scooter', name: 'Turning', sortOrder: 3 },
] as const;
