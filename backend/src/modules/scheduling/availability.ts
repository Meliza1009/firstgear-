import { istDate } from '../../lib/time.js';

export type VehicleType = 'car' | 'scooter';

export interface Hours {
  open: number;
  close: number;
  step: number;
  morningStart: number;
  morningEnd: number;
  eveningStart: number;
  eveningEnd: number;
}

export const defaultHours: Hours = {
  open: 6 * 60, close: 20 * 60, step: 15,
  morningStart: 6 * 60, morningEnd: 13 * 60,
  eveningStart: 13 * 60, eveningEnd: 20 * 60,
};

// A block can come from a reservation, an absence or vehicle unavailability.
// A breakdown has no end until the office restores the vehicle.
export interface Block {
  startsAt: Date;
  endsAt: Date | null;
  reservation?: boolean;
}

interface Resource {
  id: number;
  isActive: boolean;
  blocks: Block[];
}

export interface Instructor extends Resource {
  worksMorning: boolean;
  worksEvening: boolean;
  isWoman: boolean;
}

export interface Vehicle extends Resource {
  insuranceExpiresOn?: string | null;
  vehicleType: VehicleType;
}

export interface SlotData {
  instructors: Instructor[];
  vehicles: Vehicle[];
  hours: Hours;
  learnerBlocks?: Block[];
}

export interface Period { startsAt: Date; endsAt: Date }

// The learner and shift use teaching minutes. Only the car and instructor reservations
// include the travel gap, which can extend before opening or after closing.
export function resourceHold({ startsAt, endsAt }: Period, gapMinutes: number): Period {
  const ms = gapMinutes * minuteMs;
  return { startsAt: new Date(startsAt.getTime() - ms), endsAt: new Date(endsAt.getTime() + ms) };
}

function free(resource: Resource, lesson: Period, hold: Period) {
  return resource.isActive && !resource.blocks.some(block => {
    const { startsAt, endsAt } = block.reservation ? hold : lesson;
    return block.startsAt < endsAt && (block.endsAt === null || startsAt < block.endsAt);
  });
}

export function instructorAvailable(
  instructor: Instructor, womanInstructor: boolean, startMinute: number, endMinute: number,
  startsAt: Date, endsAt: Date, hours: Hours, hold: Period = { startsAt, endsAt },
) {
  if (womanInstructor && !instructor.isWoman) return false;
  const { worksMorning, worksEvening } = instructor;
  const coversShift = (worksMorning && worksEvening)
    || (worksMorning && startMinute >= hours.morningStart && endMinute <= hours.morningEnd)
    || (worksEvening && startMinute >= hours.eveningStart && endMinute <= hours.eveningEnd);
  return coversShift && free(instructor, { startsAt, endsAt }, hold);
}

export function vehicleAvailable(vehicle: Vehicle, type: VehicleType, startsAt: Date, endsAt: Date,
  hold: Period = { startsAt, endsAt }) {
  return vehicle.vehicleType === type
    && (!vehicle.insuranceExpiresOn || vehicle.insuranceExpiresOn >= istDate(startsAt))
    && free(vehicle, { startsAt, endsAt }, hold);
}

const minuteMs = 60_000;

// dayStart is midnight in Pune, independent of the server's local time zone.
export function slotError(dayStart: Date, startsAt: Date, minutes: number, hours: Hours, now: Date) {
  if (startsAt <= now) return 'IN_THE_PAST';
  const start = (startsAt.getTime() - dayStart.getTime()) / minuteMs;
  if (!Number.isInteger(start) || !Number.isInteger(minutes) || minutes <= 0 ||
      start < hours.open || start + minutes > hours.close ||
      hours.step <= 0 || (start - hours.open) % hours.step !== 0) {
    return 'OUTSIDE_HOURS';
  }
  return null;
}

export function freeSlots(
  dayStart: Date, minutes: number, vehicleType: VehicleType, womanInstructor: boolean,
  data: SlotData, now: Date, gapMinutes = 0,
): Date[] {
  const { hours, instructors, vehicles } = data;
  if (!Number.isInteger(hours.step) || hours.step <= 0) return [];
  const slots: Date[] = [];
  for (let m = hours.open; m + minutes <= hours.close; m += hours.step) {
    const startsAt = new Date(dayStart.getTime() + m * minuteMs);
    if (slotError(dayStart, startsAt, minutes, hours, now)) continue;
    const endsAt = new Date(startsAt.getTime() + minutes * minuteMs);
    if (data.learnerBlocks?.some(b => b.startsAt < endsAt && (!b.endsAt || b.endsAt > startsAt))) continue;
    const hold = resourceHold({ startsAt, endsAt }, gapMinutes);
    if (instructors.some(i => instructorAvailable(i, womanInstructor, m, m + minutes, startsAt, endsAt, hours, hold))
        && vehicles.some(v => vehicleAvailable(v, vehicleType, startsAt, endsAt, hold))) {
      slots.push(startsAt);
    }
  }
  return slots;
}

export function isLateCancellation(
  role: string, startsAt: Date, now: Date, lateHours = 3, needsReschedule = false,
) {
  return role === 'learner' && !needsReschedule && startsAt.getTime() - now.getTime() < lateHours * 60 * minuteMs;
}
