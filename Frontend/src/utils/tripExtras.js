let stopSeq = 0

export function newStoppageRow(value = '') {
  stopSeq += 1
  return { key: `stop-${stopSeq}`, value: String(value || '') }
}

export function cleanStoppages(list) {
  return (Array.isArray(list) ? list : []).map((s) => String(s || '').trim()).filter(Boolean)
}

export function hydrateStoppages(list) {
  return cleanStoppages(list).map((s) => newStoppageRow(s))
}

export function stoppagesPayload(rows) {
  return cleanStoppages((rows || []).map((r) => r.value))
}

/** Matches Backend/utils/tripExtras.js tripExtraRows. */
export function tripExtraRows(lead) {
  if (!lead) return []
  const rows = []
  if (lead.bookingReference) rows.push(['Booking Ref', lead.bookingReference])
  if (lead.passengers != null) rows.push(['Passengers', String(lead.passengers)])
  if (lead.luggage != null) rows.push(['Luggage', String(lead.luggage)])
  return rows
}

export function tripExtrasSummary(lead) {
  const parts = []
  if (lead?.passengers != null) parts.push(`${lead.passengers} pax`)
  if (lead?.luggage != null) parts.push(`${lead.luggage} bag${lead.luggage === 1 ? '' : 's'}`)
  return parts.join(' · ')
}
