/** Lets the teacher choose how a page looks; the hint says what each look is good for. */
export function ViewSwitch<T extends string>({
  label,
  views,
  value,
  onChange,
}: {
  label: string
  views: { id: T; label: string; icon: string; hint: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <>
      <div className="sv-switch" role="group" aria-label={label}>
        {views.map((v) => (
          <button key={v.id} type="button" aria-pressed={value === v.id} onClick={() => onChange(v.id)}>
            <span aria-hidden="true">{v.icon}</span>
            {v.label}
          </button>
        ))}
      </div>
      <p className="field-hint sv-hint">{views.find((v) => v.id === value)?.hint}</p>
    </>
  )
}
