export const DEFAULT_TIME_ZONE = 'America/Guayaquil'

export type ZonedParts = { year: number; month: number; day: number; hour: number; minute: number; second: number }

export function partsInTimeZone(date: Date, timeZone = DEFAULT_TIME_ZONE): ZonedParts {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date)
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find(part => part.type === type)?.value ?? 0)
  return { year: value('year'), month: value('month'), day: value('day'), hour: value('hour'), minute: value('minute'), second: value('second') }
}

export function dateFromTimeZoneParts(parts: Pick<ZonedParts, 'year'|'month'|'day'|'hour'|'minute'|'second'>, timeZone = DEFAULT_TIME_ZONE) {
  const target = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second)
  let instant = target
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const actual = partsInTimeZone(new Date(instant), timeZone)
    const represented = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute, actual.second)
    const delta = represented - target
    instant -= delta
    if (delta === 0) break
  }
  return new Date(instant)
}

export function startOfDayInTimeZone(date: Date, timeZone = DEFAULT_TIME_ZONE) {
  const parts = partsInTimeZone(date, timeZone)
  return dateFromTimeZoneParts({ ...parts, hour: 0, minute: 0, second: 0 }, timeZone)
}

export function startOfMonthInTimeZone(date: Date, timeZone = DEFAULT_TIME_ZONE, monthOffset = 0) {
  const parts = partsInTimeZone(date, timeZone)
  const first = new Date(Date.UTC(parts.year, parts.month - 1 + monthOffset, 1))
  return dateFromTimeZoneParts({ year: first.getUTCFullYear(), month: first.getUTCMonth() + 1, day: 1, hour: 0, minute: 0, second: 0 }, timeZone)
}

export function addDaysInTimeZone(date: Date, days: number, timeZone = DEFAULT_TIME_ZONE) {
  const parts = partsInTimeZone(date, timeZone)
  const next = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days))
  return dateFromTimeZoneParts({ year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate(), hour: 0, minute: 0, second: 0 }, timeZone)
}

export function yearMonthInTimeZone(date: Date, timeZone = DEFAULT_TIME_ZONE) {
  const { year, month } = partsInTimeZone(date, timeZone)
  return `${year}-${String(month).padStart(2, '0')}`
}

export function dateKeyInTimeZone(date: Date, timeZone = DEFAULT_TIME_ZONE) {
  const { year, month, day } = partsInTimeZone(date, timeZone)
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function monthStartFromKeyInTimeZone(value: string, timeZone = DEFAULT_TIME_ZONE) {
  const match = /^(\d{4})-(\d{2})$/.exec(value)
  if (!match) return new Date(Number.NaN)
  return dateFromTimeZoneParts({ year: Number(match[1]), month: Number(match[2]), day: 1, hour: 0, minute: 0, second: 0 }, timeZone)
}

export function formatInTimeZone(date: Date, options: Intl.DateTimeFormatOptions, timeZone = DEFAULT_TIME_ZONE) {
  return new Intl.DateTimeFormat('es-EC', { ...options, timeZone }).format(date)
}

export function dateTimeInputInTimeZone(date: Date, timeZone = DEFAULT_TIME_ZONE) {
  const p = partsInTimeZone(date, timeZone)
  return `${p.year}-${String(p.month).padStart(2,'0')}-${String(p.day).padStart(2,'0')}T${String(p.hour).padStart(2,'0')}:${String(p.minute).padStart(2,'0')}`
}

export function parseDateTimeInputInTimeZone(value: string, timeZone = DEFAULT_TIME_ZONE) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value)
  if (!match) return new Date(Number.NaN)
  const [, year, month, day, hour, minute] = match
  return dateFromTimeZoneParts({ year: Number(year), month: Number(month), day: Number(day), hour: Number(hour), minute: Number(minute), second: 0 }, timeZone)
}
