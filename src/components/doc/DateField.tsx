import { useEffect, useState } from 'react'

/**
 * The Sunday's date, for a document's details. Only a whole, real date
 * reaches the document: while a year is half typed, or typed too long, the
 * field shows it and the document keeps the date it had; leaving the field
 * puts that date back.
 */
export default function DateField({
  id,
  date,
  onChange,
  label = 'Sunday',
}: {
  id: string
  date: string
  onChange: (date: string) => void
  label?: string
}) {
  const [draft, setDraft] = useState(date)
  // Changed from elsewhere (a file opened, Undo): show it.
  useEffect(() => setDraft(date), [date])
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="input"
        type="date"
        min="2000-01-01"
        max="2099-12-31"
        value={draft}
        onChange={(e) => {
          const value = e.target.value
          setDraft(value)
          if (/^\d{4}-\d{2}-\d{2}$/.test(value) && e.target.validity.valid && value !== date) onChange(value)
        }}
        onBlur={() => setDraft(date)}
      />
    </div>
  )
}
