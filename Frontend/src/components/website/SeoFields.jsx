import FormSection from '../ui/FormSection'
import FormField from '../ui/FormField'

export default function SeoFields({ form, onChange, errors = {} }) {
  return (
    <FormSection title="SEO Details" columns={2}>
      <FormField label="Meta Title" name="metaTitle" helper={`${form.metaTitle.length}/200`}>
        <input
          id="metaTitle"
          className="form-input"
          maxLength={200}
          value={form.metaTitle}
          onChange={(e) => onChange('metaTitle', e.target.value)}
          placeholder="Title shown in search results"
        />
      </FormField>
      <FormField label="Canonical URL" name="canonical" error={errors.canonical}>
        <input
          id="canonical"
          className="form-input"
          maxLength={2000}
          value={form.canonical}
          onChange={(e) => onChange('canonical', e.target.value)}
          placeholder="https://example.com/your-slug"
        />
      </FormField>
      <FormField
        label="Meta Description"
        name="metaDescription"
        className="md:col-span-2"
        helper={`${form.metaDescription.length}/500`}
      >
        <textarea
          id="metaDescription"
          className="form-textarea"
          maxLength={500}
          value={form.metaDescription}
          onChange={(e) => onChange('metaDescription', e.target.value)}
          placeholder="Description shown in search results"
        />
      </FormField>
      <FormField
        label="Meta Keywords"
        name="metaKeywords"
        className="md:col-span-2"
        helper="Separate keywords with commas"
      >
        <input
          id="metaKeywords"
          className="form-input"
          maxLength={1000}
          value={form.metaKeywords}
          onChange={(e) => onChange('metaKeywords', e.target.value)}
          placeholder="taxi service, cab booking, outstation cabs"
        />
      </FormField>
    </FormSection>
  )
}
