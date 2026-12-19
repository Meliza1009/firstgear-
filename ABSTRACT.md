# Clutch: one platform for a driving school, from first call to licence

**Problem statement:** Driving School Management System (FirstGear Driving School, Pune)

**Team:** _add your team name and members_

## The problem

FirstGear Driving School in Pune trains about 120 new learners a month with 10 instructors, 12 dual-control cars and 6 scooters. By our estimate that's 60–70 lessons a day, so instructors' days are nearly full. Everything runs on WhatsApp, phone calls, a whiteboard timetable and plastic folders. As a result:

- enquiries get forgotten
- the timetable is redone by phone every morning
- one sick instructor or broken car upsets the whole day
- a learner's progress leaves with their instructor
- RTO dates and licence expiries get missed
- the owner can't tell what the school earns, what each car costs, or who still owes money

## Why we chose it

- **It's a pain we know.** Most of us learned to drive at a school like this. Lessons were fixed over WhatsApp, a new instructor didn't know what we had practised, and we chased our own RTO dates. The people hurt most are nervous learners and the parents paying for the course.
- **Its impact can be measured.** Every problem in the brief turns into a number the owner can track:
  - enquiries that become learners
  - lessons lost to clashes and no-shows
  - licences that expire
  - cost to run each car
  - money still owed
  - first-try pass rate

  If those numbers get better, the system is working.

## Our solution

Clutch replaces WhatsApp, the whiteboard and the folders with one system. The owner, office staff, instructors, learners and parents each get their own view, and learners, parents and instructors use it on their phones.

1. **Enquiry to enrollment**
   - Every call, walk-in and WhatsApp enquiry is recorded with a follow-up date.
   - Nervous beginners can book a trial lesson first.
   - A trial turns into an enrollment without re-entering details. Documents are uploaded once and the form is signed on the phone.
2. **Clash-free scheduling**
   - Learners see free slots and book or move their own lessons: car 45 min, scooter 30 min, 6 AM–8 PM.
   - Booking respects instructor shifts, home pick-ups and requests for a woman instructor.
   - No instructor or car is ever booked twice, even when everyone books at 7 AM.
   - Courses count down on their own, cancellations within 3 hours still count, and extra lessons are billed automatically.
   - If an instructor is sick or a car breaks down, their lessons move to a free instructor or car, or the learner picks a new slot, and everyone is told.
3. **Progress**
   - After each lesson the instructor rates skills like reverse parking and hill start on their phone, even on a weak signal.
   - Any instructor and the parent see the same progress.
   - Learners take road-sign practice tests, and the school sees who is ready for each test.
4. **Licence tracker**
   - Shows where every learner stands, from documents collected to licence issued.
   - Enforces the 30-day wait and warns before the learner's licence runs out at 6 months.
   - Books the test in the car the learner practised in.
   - A fail brings extra lessons and a new test date. A pass brings a review request and an offer of the next course.
5. **Fleet**
   - Each vehicle's papers, services, fuel and repairs are in one place, with reminders before anything falls due.
   - Breakdowns alert the right person immediately.
   - Every fine is traced to whoever was driving at that moment.
   - The owner sees which cars keep breaking down.
6. **Money and reports**
   - GST bills show government licence fees separately from the school's fee.
   - Learners can pay in parts by cash, card or UPI, and the school sees who owes what.
   - Instructors are paid for the hours they taught.
   - A live owner dashboard covers today, this week and this month: income per course, cost per car, first-try pass rate and enquiry conversion. It can be shared.

## What we'll show in 24 hours

A working system on a real database loaded with a realistic month of FirstGear data. We'll run the brief's scenes end to end: the 7 AM rush, "Car 7 won't start!" and the owner's month-end review. Live WhatsApp messages and an online payment gateway come in a later phase. The design already leaves room for them, so adding them won't mean rebuilding.

## Short version (about 120 words)

Clutch runs FirstGear Driving School from a learner's first call to the day they get their licence. It replaces WhatsApp, the whiteboard timetable and paper folders with one system and five views: owner, office, instructor, learner and parent. Every enquiry gets a follow-up. Lessons are booked with no clashes and move on their own when an instructor is sick or a car breaks down. Progress is shared with parents, and licence deadlines can't slip. Every vehicle cost and fine is tracked. GST bills, part payments and a live dashboard show the owner income, cost per car, pass rate and enquiry conversion. We chose it because we've lived this pain, and its impact shows up in numbers the owner already cares about.
