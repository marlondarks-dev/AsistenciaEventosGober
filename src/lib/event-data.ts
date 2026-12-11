/**
 * Per-event isolation helper for Person.additionalData JSON.
 *
 * - Legacy registrations (saved before per-event isolation) live at the top level of additionalData.
 * - New/updated registrations for a specific eventId are stored cleanly under `__byEvent[eventId]`,
 *   so participating in a new event NEVER drags answers/photos/documents from past events
 *   and NEVER overwrites historical data of older events (such as Juventudes).
 */

export function getEventAdditionalData(
  rawAdditionalData: string | null | undefined,
  eventId?: string | null
): Record<string, any> {
  if (!rawAdditionalData) return {}
  try {
    const parsed = typeof rawAdditionalData === 'string'
      ? JSON.parse(rawAdditionalData)
      : rawAdditionalData
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}

    if (
      eventId &&
      parsed.__byEvent &&
      typeof parsed.__byEvent === 'object' &&
      !Array.isArray(parsed.__byEvent) &&
      Object.prototype.hasOwnProperty.call(parsed.__byEvent, eventId)
    ) {
      const scoped = parsed.__byEvent[eventId]
      if (scoped && typeof scoped === 'object' && !Array.isArray(scoped)) {
        const cleanScoped = { ...scoped }
        delete cleanScoped.__byEvent
        return cleanScoped
      }
      return {}
    }

    // Fallback for legacy registrations saved before per-event isolation
    const legacy = { ...parsed }
    delete legacy.__byEvent
    return legacy
  } catch {
    return {}
  }
}

export function mergeEventAdditionalData(
  rawAdditionalData: string | null | undefined,
  eventId: string,
  eventFields: Record<string, any>,
  options: { replaceEventScope?: boolean } = {}
): string {
  let root: Record<string, any> = {}
  if (rawAdditionalData) {
    try {
      const parsed = typeof rawAdditionalData === 'string'
        ? JSON.parse(rawAdditionalData)
        : rawAdditionalData
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        root = { ...parsed }
      }
    } catch {}
  }

  const existingByEvent =
    root.__byEvent && typeof root.__byEvent === 'object' && !Array.isArray(root.__byEvent)
      ? { ...root.__byEvent }
      : {}

  const sanitizedIncoming = { ...(eventFields || {}) }
  delete sanitizedIncoming.__byEvent

  if (options.replaceEventScope) {
    existingByEvent[eventId] = sanitizedIncoming
  } else {
    const prevScope = Object.prototype.hasOwnProperty.call(existingByEvent, eventId)
      ? existingByEvent[eventId]
      : getEventAdditionalData(rawAdditionalData, eventId)
    existingByEvent[eventId] = {
      ...(prevScope && typeof prevScope === 'object' ? prevScope : {}),
      ...sanitizedIncoming
    }
  }

  root.__byEvent = existingByEvent
  return JSON.stringify(root)
}
