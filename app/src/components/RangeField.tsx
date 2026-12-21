import { ayahCount } from '../domain/quran'
import { SURAH_OPTIONS, type RangeDraft } from '../lib/rangeDraft'

/** Surah, from ayah, to ayah. */
export function RangeField({ legend, value, onChange, onRemove }: { legend: string; value: RangeDraft; onChange: (d: RangeDraft) => void; onRemove?: () => void }) {
  const set = (patch: Partial<RangeDraft>) => onChange({ ...value, ...patch })
  const max = value.fs ? ayahCount(Number(value.fs)) : undefined
  return (
    <fieldset className="range" aria-label={legend}>
      <legend>{legend}</legend>
      <div className="range-row">
        <label className="range-surah">
          <span className="sr-only">السورة</span>
          <select aria-label="السورة" value={value.fs} onChange={(e) => set({ fs: e.target.value, ts: value.cross ? value.ts : e.target.value })}>
            <option value="">اختر السورة</option>
            {SURAH_OPTIONS}
          </select>
        </label>
        <input aria-label="من آية" type="number" inputMode="numeric" min={1} max={max} placeholder="من" value={value.fa} onChange={(e) => set({ fa: e.target.value })} />
        {!value.cross && (
          <input aria-label="إلى آية" type="number" inputMode="numeric" min={1} max={max} placeholder="إلى" value={value.ta} onChange={(e) => set({ ta: e.target.value })} />
        )}
      </div>
      {value.cross ? (
        <div className="range-row">
          <select aria-label="لحد سورة" value={value.ts} onChange={(e) => set({ ts: e.target.value })}>
            <option value="">لحد سورة</option>
            {SURAH_OPTIONS}
          </select>
          <input aria-label="إلى آية" type="number" inputMode="numeric" min={1} placeholder="إلى" value={value.ta} onChange={(e) => set({ ta: e.target.value })} />
        </div>
      ) : null}
      <div className="range-links">
        <button type="button" className="link-btn" onClick={() => set({ cross: !value.cross, ts: value.fs })}>
          {value.cross ? 'نفس السورة' : 'لحد سورة تانية'}
        </button>
        {value.fs && !value.cross && !(value.fa === '1' && value.ta === String(max)) && (
          <button type="button" className="link-btn" onClick={() => set({ fa: '1', ta: String(max) })}>
            السورة كلها
          </button>
        )}
        {onRemove && (
          <button type="button" className="link-btn" onClick={onRemove}>
            مسح
          </button>
        )}
      </div>
    </fieldset>
  )
}
