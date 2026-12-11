export function getColombiaDateKey(dateInput: Date | string | null | undefined): string | null {
  if (!dateInput) return null
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
  if (isNaN(d.getTime())) return null
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(d)
  } catch {
    return d.toISOString().slice(0, 10)
  }
}

export function isSingleDayEvent(
  startDate: Date | string | null | undefined,
  endDate: Date | string | null | undefined
): boolean {
  const startKey = getColombiaDateKey(startDate)
  const endKey = getColombiaDateKey(endDate)
  if (!startKey) return false
  if (!endKey) return true
  return startKey === endKey
}

export function isEventSameDayToday(
  startDate: Date | string | null | undefined,
  endDate: Date | string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!isSingleDayEvent(startDate, endDate)) return false
  const startKey = getColombiaDateKey(startDate)
  const todayKey = getColombiaDateKey(now)
  return Boolean(startKey && todayKey && startKey === todayKey)
}

/**
 * Determines whether a registration via the public form should immediately
 * mark the participant as ASISTIO (with 'Ingreso' checkpoint) without
 * requiring a scanner or refrigerio scan.
 *
 * - autoMarkAttendance === true  -> always mark ASISTIO on registration
 * - autoMarkAttendance === false -> always require scanner/manual check-in
 * - autoMarkAttendance undefined -> automatic: mark ASISTIO when registering
 *   on the same day of a single-day event (America/Bogota timezone)
 */
export function shouldAutoMarkAttendance(params: {
  startDate?: Date | string | null
  endDate?: Date | string | null
  formConfig?: any
  now?: Date
}): boolean {
  const { startDate, endDate, formConfig, now = new Date() } = params
  if (formConfig?.autoMarkAttendance === true) return true
  if (formConfig?.autoMarkAttendance === false) return false
  return isEventSameDayToday(startDate, endDate, now)
}
