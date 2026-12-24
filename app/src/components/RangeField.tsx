import { ayahCount } from '../domain/quran'
import { toArabicDigits } from '../lib/format'
import { emptyDraft, SURAH_OPTIONS, type RangeDraft } from '../lib/rangeDraft'

/**
 * One passage, picked one of two ways: ayahs of one surah («آيات من سورة»: surah, from, to), or a run of surahs
 * («من سورة لسورة»: first and last surah, whole unless an ayah is written).
 */
export function RangeField({ legend, value, onChange, onRemove }: { legend: string; value: RangeDraft; onChange: (d: RangeDraft) => void; onRemove?: () => void }) {
  const set = (patch: Partial<RangeDraft>) => onChange({ ...value, ...patch })
  const max = value.fs ? ayahCount(Number(value.fs)) : undefined
  const suwar = value.mode === 'suwar'
  return (
    <fieldset className="range" aria-label={legend}>
      <legend>{legend}</legend>
      <div className="range-mode" role="group" aria-label="طريقة التحديد">
        <button type="button" aria-pressed={!suwar} onClick={() => set({ mode: 'ayat', ts: value.fs, fa: value.fa || (value.fs ? '1' : ''), ta: '' })}>
          آيات من سورة
        </button>
        <button type="button" aria-pressed={suwar} onClick={() => set({ mode: 'suwar', fa: '', ta: '', ts: value.ts && value.ts !== value.fs ? value.ts : '' })}>
          من سورة لسورة
        </button>
      </div>
      {suwar ? (
        <>
          <div className="range-row is-suwar">
            <span className="range-word">من</span>
            <select aria-label="من سورة" value={value.fs} onChange={(e) => set({ fs: e.target.value })}>
              <option value="">اختر السورة</option>
              {SURAH_OPTIONS}
            </select>
            <input aria-label="من آية" type="number" inputMode="numeric" min={1} max={max} placeholder="أولها" value={value.fa} onChange={(e) => set({ fa: e.target.value })} />
          </div>
          <div className="range-row is-suwar">
            <span className="range-word">لحد</span>
            <select aria-label="لحد سورة" value={value.ts} onChange={(e) => set({ ts: e.target.value })}>
              <option value="">اختر السورة</option>
              {SURAH_OPTIONS}
            </select>
            <input
              aria-label="لحد آية"
              type="number"
              inputMode="numeric"
              min={1}
              max={value.ts ? ayahCount(Number(value.ts)) : undefined}
              placeholder="آخرها"
              value={value.ta}
              onChange={(e) => set({ ta: e.target.value })}
            />
          </div>
        </>
      ) : (
        <div className="range-row">
          <select className="range-surah" aria-label="السورة" value={value.fs} onChange={(e) => set({ fs: e.target.value, ts: e.target.value })}>
            <option value="">اختر السورة</option>
            {SURAH_OPTIONS}
          </select>
          <input aria-label="من آية" type="number" inputMode="numeric" min={1} max={max} placeholder="من" value={value.fa} onChange={(e) => set({ fa: e.target.value })} />
          <input aria-label="إلى آية" type="number" inputMode="numeric" min={1} max={max} placeholder="إلى" value={value.ta} onChange={(e) => set({ ta: e.target.value })} />
        </div>
      )}
      <div className="range-links">
        {!suwar && value.fs && !(value.fa === '1' && value.ta === String(max)) && (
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

/** One part of «المطلوب» (الجديد، الماضي القريب، الماضي البعيد): one passage or more, each its own way. */
export function PartField({ legend, value, onChange }: { legend: string; value: RangeDraft[]; onChange: (d: RangeDraft[]) => void }) {
  const list = value.length ? value : [emptyDraft]
  const at = (i: number, d: RangeDraft) => onChange(list.map((x, j) => (j === i ? d : x)))
  return (
    <div className="part-field">
      {list.map((d, i) => (
        <RangeField
          key={i}
          legend={list.length > 1 ? `${legend} ${toArabicDigits(i + 1)}` : legend}
          value={d}
          onChange={(x) => at(i, x)}
          onRemove={() => onChange(list.length > 1 ? list.filter((_, j) => j !== i) : [emptyDraft])}
        />
      ))}
      {list.at(-1)!.fs && (
        <button type="button" className="link-btn part-add" onClick={() => onChange([...list, emptyDraft])}>
          + مقطع تاني في {legend}
        </button>
      )}
    </div>
  )
}
