const minute = 60_000;
const istOffset = 330 * minute;

export function isoIst(d: Date) {
  return new Date(d.getTime() + istOffset).toISOString().replace(/(\.000)?Z$/, '+05:30');
}

export function istDate(d: Date) {
  return isoIst(d).slice(0, 10);
}

export function istMinutes(d: Date) {
  return (d.getUTCHours() * 60 + d.getUTCMinutes() + 330) % 1440;
}

export function instantFromIst(date: string, minutes: number) {
  return new Date(Date.parse(date + 'T00:00:00+05:30') + minutes * minute);
}

export function addDays(date: string, n: number) {
  return istDate(instantFromIst(date, n * 1440));
}

export function clockToMinutes(value: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new RangeError('Expected HH:mm.');
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}

export function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) {
  return aStart < bEnd && bStart < aEnd;
}
