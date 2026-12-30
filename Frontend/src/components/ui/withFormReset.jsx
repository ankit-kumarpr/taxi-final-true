import { useCallback, useState } from 'react'
import { useLocation } from 'react-router-dom'

function FormHost({ Form }) {
  const [version, setVersion] = useState(0)
  const resetForm = useCallback(() => {
    setVersion((v) => v + 1)
    document.querySelector('main')?.scrollTo({ top: 0 })
  }, [])
  return <Form key={version} resetForm={resetForm} wasReset={version > 0} />
}

/**
 * Wraps a form page so it can remount in its initial state without leaving the page.
 * `resetForm` remounts the form; `wasReset` is true after the first reset on that route.
 */
export default function withFormReset(Form) {
  function ResettableForm() {
    const { pathname } = useLocation()
    return <FormHost key={pathname} Form={Form} />
  }
  ResettableForm.displayName = `withFormReset(${Form.name || 'Form'})`
  return ResettableForm
}
