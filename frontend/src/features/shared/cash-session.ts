import { dateKeyInTimeZone } from './time-zone'

type CashSessionLike = { opened_at: string; closed_at: string | null }

export function hasOpenCashSessionForToday(sessions: readonly CashSessionLike[] | undefined, timeZone: string) {
  const today = dateKeyInTimeZone(new Date(), timeZone)
  return (sessions ?? []).some(session => !session.closed_at && dateKeyInTimeZone(new Date(session.opened_at), timeZone) === today)
}
