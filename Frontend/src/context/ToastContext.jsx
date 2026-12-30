import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { CheckCircle2, XCircle, Info, AlertTriangle, X } from 'lucide-react'

const ToastContext = createContext(null)

let toastId = 0

/**
 * Success messages open a centered confirmation dialog.
 * Pass { toast: true } to keep a success message as a small toast,
 * or { dialog: true } to show any other type in the dialog.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const [dialog, setDialog] = useState(null)

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const closeDialog = useCallback(() => setDialog(null), [])

  const addToast = useCallback((message, type = 'success', options = {}) => {
    const useDialog = options.dialog ?? (type === 'success' && !options.toast)
    if (useDialog) {
      setDialog((prev) => {
        if (!prev) return { type, messages: [message] }
        const messages = prev.messages.includes(message)
          ? prev.messages
          : [...prev.messages, message]
        return { type: prev.type === 'success' ? type : prev.type, messages }
      })
      return
    }
    const id = ++toastId
    setToasts((prev) => [...prev, { id, message, type }])
    setTimeout(() => removeToast(id), 3500)
  }, [removeToast])

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onClose={() => removeToast(toast.id)} />
        ))}
      </div>
      {dialog && <ResultDialog dialog={dialog} onClose={closeDialog} />}
    </ToastContext.Provider>
  )
}

const DIALOG_TONES = {
  success: { Icon: CheckCircle2, title: 'Success', box: 'bg-success-bg', icon: 'text-success' },
  warning: { Icon: AlertTriangle, title: 'Please check', box: 'bg-warning-bg', icon: 'text-warning' },
  error: { Icon: XCircle, title: 'Error', box: 'bg-danger-bg', icon: 'text-danger' },
  info: { Icon: Info, title: 'Info', box: 'bg-info-bg', icon: 'text-info' },
}

function ResultDialog({ dialog, onClose }) {
  const okRef = useRef(null)
  const tone = DIALOG_TONES[dialog.type] || DIALOG_TONES.info
  const { Icon } = tone

  useEffect(() => {
    const previous = document.activeElement
    okRef.current?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault()
        e.stopPropagation()
        if (!e.repeat) onClose()
      } else if (e.key === 'Tab') {
        e.preventDefault()
        okRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      if (previous instanceof HTMLElement && previous.isConnected && previous !== document.body) {
        previous.focus({ preventScroll: true })
      }
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="result-dialog-title"
        aria-describedby="result-dialog-message"
        className="relative w-full max-w-sm bg-white rounded-2xl shadow-xl px-6 py-7 text-center"
      >
        <div className={`mx-auto mb-4 w-14 h-14 rounded-full flex items-center justify-center ${tone.box}`}>
          <Icon size={30} className={tone.icon} />
        </div>
        <h2 id="result-dialog-title" className="text-[17px] font-semibold text-text mb-1.5">
          {tone.title}
        </h2>
        <div id="result-dialog-message" className="space-y-1.5 text-[13px] text-text-secondary leading-relaxed break-words">
          {dialog.messages.map((message, i) => (
            <p key={i}>{message}</p>
          ))}
        </div>
        <button
          ref={okRef}
          type="button"
          className="btn btn-primary justify-center min-w-28 mt-5"
          onClick={onClose}
        >
          OK
        </button>
      </div>
    </div>
  )
}

function ToastItem({ toast, onClose }) {
  const icons = {
    success: <CheckCircle2 size={16} className="text-success shrink-0" />,
    error: <XCircle size={16} className="text-danger shrink-0" />,
    info: <Info size={16} className="text-info shrink-0" />,
    warning: <AlertTriangle size={16} className="text-warning shrink-0" />,
  }

  return (
    <div className="pointer-events-auto flex items-start gap-2.5 bg-white border border-border rounded-xl shadow-lg px-3.5 py-3 animate-[slideIn_0.2s_ease]">
      {icons[toast.type] || icons.info}
      <p className="flex-1 text-[13px] text-text font-medium leading-snug">{toast.message}</p>
      <button type="button" onClick={onClose} className="text-text-secondary hover:text-text shrink-0">
        <X size={14} />
      </button>
    </div>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}
