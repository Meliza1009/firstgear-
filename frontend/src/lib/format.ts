const IST = 'Asia/Kolkata'

let offsetMs = 0

/** Use the same optional demonstration clock as the API. */
export function setSchoolOffset(seconds: unknown) {
  offsetMs = typeof seconds === 'number' && Number.isFinite(seconds) ? seconds * 1000 : 0
}

export const schoolNow = () => new Date(Date.now() + offsetMs)

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 })
const day = new Intl.DateTimeFormat('en-IN', { timeZone: IST, weekday: 'short', day: 'numeric', month: 'short' })
const dayWithYear = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })
const longDay = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' })
const weekday = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', weekday: 'short' })
const time = new Intl.DateTimeFormat('en-IN', { timeZone: IST, hour: 'numeric', minute: '2-digit', hour12: true })
const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' })
const hour = new Intl.DateTimeFormat('en-GB', { timeZone: IST, hour: '2-digit', hour12: false })

/** Money arrives as whole paise. 1050000 -> ₹10,500 */
export const formatPaise = (paise: number) => rupees.format(paise / 100)

/** Moments (ISO strings with an offset) are always shown in Pune time. */
export const formatDay = (instant: string | Date) => day.format(new Date(instant))
export const formatTime = (instant: string | Date) => time.format(new Date(instant))
export const formatDayTime = (instant: string | Date) => `${formatDay(instant)}, ${formatTime(instant)}`
export const puneHour = (instant: string | Date) => Number(hour.format(new Date(instant)))

/** The Pune calendar date of a moment, as 'YYYY-MM-DD'. */
export const puneDate = (instant: string | Date = schoolNow()) => ymd.format(new Date(instant))

const utcNoon = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 12))
}

/** A plain date such as '2026-12-21' (licence dates, due dates). No time zone is applied. */
export const formatPlainDate = (date: string) => dayWithYear.format(utcNoon(date))
export const formatLongDate = (date: string) => longDay.format(utcNoon(date))
export const formatWeekday = (date: string) => weekday.format(utcNoon(date))
export const dayOfMonth = (date: string) => Number(date.slice(8, 10))

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** Whole days from today (Pune) to `date`: -2 = two days ago, 0 = today, 1 = tomorrow. */
export function daysFromToday(date: string): number {
  return Math.round((utcNoon(date).getTime() - utcNoon(puneDate()).getTime()) / 86_400_000)
}

/** 9000000004 -> 90000 00004. Anything that is not a plain 10-digit number is shown as typed. */
export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  return digits.length === 10 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : phone
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}
