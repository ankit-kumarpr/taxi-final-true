import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import FormField from '../ui/FormField'
import { newFaq } from './websiteForm'

export default function FaqEditor({ faqs, onChange, errors = {} }) {
  const add = () => onChange([...faqs, newFaq()])
  const update = (key, patch) => onChange(faqs.map((f) => (f.key === key ? { ...f, ...patch } : f)))
  const move = (index, delta) => {
    const next = [...faqs]
    const target = index + delta
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    onChange(next)
  }

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between gap-3 mb-1 pb-3 border-b border-border">
        <div>
          <h3 className="text-[15px] font-semibold text-text">FAQs</h3>
          <p className="text-[12px] text-text-secondary mt-0.5">
            Add as many questions and answers as you need.
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={add}>
          <Plus size={14} /> Add FAQ
        </button>
      </div>

      <div className="mt-4 space-y-3">
        {faqs.length === 0 ? (
          <p className="text-[13px] text-text-secondary">No FAQs yet. Click Add FAQ to create one.</p>
        ) : null}
        {faqs.map((faq, index) => (
          <div key={faq.key} className="rounded-lg border border-border bg-surface-muted p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-text">FAQ {index + 1}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm !px-2"
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                  aria-label={`Move FAQ ${index + 1} up`}
                >
                  <ArrowUp size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm !px-2"
                  disabled={index === faqs.length - 1}
                  onClick={() => move(index, 1)}
                  aria-label={`Move FAQ ${index + 1} down`}
                >
                  <ArrowDown size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm !px-2 text-danger"
                  onClick={() => onChange(faqs.filter((f) => f.key !== faq.key))}
                  aria-label={`Remove FAQ ${index + 1}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            <FormField label="Question" name={`${faq.key}-q`}>
              <input
                id={`${faq.key}-q`}
                className="form-input"
                maxLength={500}
                value={faq.question}
                onChange={(e) => update(faq.key, { question: e.target.value })}
                placeholder="Enter the question"
              />
            </FormField>
            <FormField label="Answer" name={`${faq.key}-a`} error={errors?.[faq.key]}>
              <textarea
                id={`${faq.key}-a`}
                className="form-textarea"
                maxLength={5000}
                value={faq.answer}
                onChange={(e) => update(faq.key, { answer: e.target.value })}
                placeholder="Enter the answer"
              />
            </FormField>
          </div>
        ))}
        {faqs.length > 0 ? (
          <button type="button" className="btn btn-secondary btn-sm" onClick={add}>
            <Plus size={14} /> Add another FAQ
          </button>
        ) : null}
      </div>
    </div>
  )
}
