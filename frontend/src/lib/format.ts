const IST = 'Asia/Kolkata'

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 })
const day = new Intl.DateTimeFormat('en-IN', { timeZone: IST, weekday: 'short', day: 'numeric', month: 'short' })
const dayWithYear = new Intl.DateTimeFormat('en-IN', { timeZone: IST, day: 'numeric', month: 'short', year: 'numeric' })
const time = new Intl.DateTimeFormat('en-IN', { timeZone: IST, hour: 'numeric', minute: '2-digit', hour12: true })
const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' })

/** Money arrives as whole paise. 1050000 -> ₹10,500 */
export const formatPaise = (paise: number) => rupees.format(paise / 100)

/** Moments (ISO strings with an offset) are always shown in Pune time. */
export const formatDay = (instant: string | Date) => day.format(new Date(instant))
export const formatTime = (instant: string | Date) => time.format(new Date(instant))
export const formatDayTime = (instant: string | Date) => `${formatDay(instant)}, ${formatTime(instant)}`

/** The Pune calendar date of a moment, as 'YYYY-MM-DD'. */
export const puneDate = (instant: string | Date = new Date()) => ymd.format(new Date(instant))

/** A plain date such as '2026-12-21' (licence dates, due dates). No time zone is applied. */
export function formatPlainDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return dayWithYear.format(new Date(Date.UTC(y, m - 1, d, 12)))
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}
