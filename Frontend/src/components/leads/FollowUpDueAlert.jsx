import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { PhoneCall } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import {
  completeFollowUp,
  listDueFollowUps,
  rescheduleFollowUp,
  updateFollowUp,
} from '../../api/leads'

const ACK_KEY = 'followup-due-acked'

const readAcked = () => {
  try {
    const raw = sessionStorage.getItem(ACK_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

const writeAcked = (map) => {
  sessionStorage.setItem(ACK_KEY, JSON.stringify(map))
}

const ackId = (item) => `${item.id}:${item.dueAt || ''}`

const FOLLOW_UP_TYPES = {
  PHONE_CALL: 'Phone call',
  WHATSAPP: 'WhatsApp',
  SMS: 'SMS',
  EMAIL: 'Email',
  MEETING: 'Meeting',
  OTHER: 'Other',
}

const TIME_12H = /^(0?[1-9]|1[0-2]):([0-5]\d)\s?(AM|PM)$/i

export default function FollowUpDueAlert() {
  const { can, isAuthenticated } = useAuth()
  const { addToast } = useToast()
  const allowed = isAuthenticated && (can('leads.view') || can('leads.followups'))
  const canUpdate = can('leads.followups') || can('leads.edit')

  const [items, setItems] = useState([])
  const [acked, setAcked] = useState(readAcked)
  const [mode, setMode] = useState('view')
  const [busy, setBusy] = useState(false)
  const [notes, setNotes] = useState('')
  const [response, setResponse] = useState('')
  const [nextDate, setNextDate] = useState('')
  const [nextTime, setNextTime] = useState('')
  const [formError, setFormError] = useState('')

  const load = useCallback(async () => {
    if (!allowed) {
      setItems([])
      return
    }
    try {
      const json = await listDueFollowUps()
      setItems(Array.isArray(json.data) ? json.data : [])
    } catch {
      /* keep the last due list; a failed poll should not close the alert */
    }
  }, [allowed])

  useEffect(() => {
    load()
    if (!allowed) return undefined
    const timer = setInterval(load, 15000)
    const onFocus = () => load()
    window.addEventListener('focus', onFocus)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [allowed, load])

  const current = useMemo(
    () => items.find((item) => !acked[ackId(item)]) || null,
    [items, acked]
  )
  const currentId = current?.id

  useEffect(() => {
    if (!current) return
    setMode('view')
    setFormError('')
    setNotes(current.discussionNotes || '')
    setResponse(current.customerResponse || '')
    setNextDate('')
    setNextTime(current.followUpTime || '')
  }, [currentId])

  useEffect(() => {
    if (!current) return undefined
    const block = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    document.addEventListener('keydown', block, true)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', block, true)
      document.body.style.overflow = prev
    }
  }, [current])

  const markUpdated = (item) => {
    setAcked((prev) => {
      const next = { ...prev, [ackId(item)]: true }
      writeAcked(next)
      return next
    })
  }

  const finish = async (item, action) => {
    if (!canUpdate) {
      setFormError('You do not have permission to update this follow-up')
      return
    }
    setBusy(true)
    setFormError('')
    try {
      await action()
      markUpdated(item)
      await load()
    } catch (err) {
      const message = err.message || 'Follow-up update failed'
      setFormError(message)
      addToast(message, 'error', { toast: true })
    } finally {
      setBusy(false)
    }
  }

  if (!current) return null

  const lead = current.lead || {}

  return (
    <div className="fixed inset-0 z-[220] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" />
      <div className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto bg-white rounded-2xl shadow-xl">
        <div className="px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2 text-primary">
            <PhoneCall size={16} />
            <h2 className="text-[16px] font-semibold text-text">Follow-up due</h2>
          </div>
          <p className="text-[12px] text-text-secondary mt-1">
            Update this follow-up to close the alert.
          </p>
        </div>

        <div className="px-5 py-4 space-y-3">
          <div>
            <p className="text-[15px] font-semibold">{lead.name || 'Lead'}</p>
            <p className="text-[13px] text-text-secondary">
              {lead.uniqueId || ''} {lead.phone ? `· ${lead.phone}` : ''}
            </p>
          </div>
          <p className="text-[13px]">
            {FOLLOW_UP_TYPES[current.followUpType] || current.followUpType}
            {current.followUpTime ? ` · ${current.followUpTime}` : ''}
          </p>
          {current.purpose ? <p className="text-[13px]">{current.purpose}</p> : null}
          {lead.code ? (
            <Link to={`/leads/${lead.code}`} className="text-[12px] text-primary font-medium">
              Open lead
            </Link>
          ) : null}
          {formError ? <p className="text-[12px] text-danger">{formError}</p> : null}
          {!canUpdate ? (
            <p className="text-[12px] text-danger">
              This alert stays open until a staff member with follow-up permission updates it.
            </p>
          ) : null}

          {mode === 'update' ? (
            <div className="space-y-2">
              <label className="block text-[12px] font-medium">Customer response</label>
              <select
                className="form-input"
                value={response}
                onChange={(e) => setResponse(e.target.value)}
                disabled={busy}
              >
                <option value="">—</option>
                <option value="INTERESTED">Interested</option>
                <option value="NOT_INTERESTED">Not interested</option>
                <option value="NEED_TIME">Need time</option>
                <option value="ASKED_FOR_QUOTATION">Asked for quotation</option>
                <option value="PRICE_DISCUSSION">Price discussion</option>
                <option value="CALL_BACK_LATER">Call back later</option>
              </select>
              <label className="block text-[12px] font-medium">Notes</label>
              <textarea
                className="form-input min-h-[72px]"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                disabled={busy}
              />
            </div>
          ) : null}

          {mode === 'reschedule' ? (
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-[12px] font-medium col-span-2">New date</label>
              <input
                type="date"
                className="form-input"
                value={nextDate}
                onChange={(e) => setNextDate(e.target.value)}
                disabled={busy}
              />
              <input
                className="form-input"
                placeholder="10:00 AM"
                value={nextTime}
                onChange={(e) => setNextTime(e.target.value)}
                disabled={busy}
              />
            </div>
          ) : null}
        </div>

        <div className="px-5 py-3.5 border-t border-border flex flex-wrap justify-end gap-2">
          {mode === 'view' ? (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy || !canUpdate}
                onClick={() => setMode('reschedule')}
              >
                Reschedule
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy || !canUpdate}
                onClick={() => setMode('update')}
              >
                Update
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || !canUpdate}
                onClick={() =>
                  finish(current, () => completeFollowUp(lead.code, current.id, {}))
                }
              >
                {busy ? 'Saving…' : 'Complete'}
              </button>
            </>
          ) : null}

          {mode === 'update' ? (
            <>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setMode('view')}>
                Back
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => {
                  if (!String(notes).trim() && !response) {
                    setFormError('Add notes or a customer response to update this follow-up')
                    return
                  }
                  finish(current, () =>
                    updateFollowUp(lead.code, current.id, {
                      discussionNotes: notes,
                      customerResponse: response,
                    })
                  )
                }}
              >
                {busy ? 'Saving…' : 'Save update'}
              </button>
            </>
          ) : null}

          {mode === 'reschedule' ? (
            <>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setMode('view')}>
                Back
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || !nextDate}
                onClick={() => {
                  if (!nextDate || !TIME_12H.test(String(nextTime).trim())) {
                    setFormError('Enter a new date and time like 10:00 AM')
                    return
                  }
                  finish(current, () =>
                    rescheduleFollowUp(lead.code, current.id, {
                      followUpDate: nextDate,
                      followUpTime: String(nextTime).trim(),
                    })
                  )
                }}
              >
                {busy ? 'Saving…' : 'Save reschedule'}
              </button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}
