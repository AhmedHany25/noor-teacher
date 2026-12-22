import { useLook } from '../lib/look'

const STAR = 'M22 6l4.2 9.8L36 20l-9.8 4.2L22 34l-4.2-9.8L8 20l9.8-4.2z M22 11l-2.7 6.3L13 20l6.3 2.7L22 29l2.7-6.3L31 20l-6.3-2.7z'
const SKYLINE =
  'M0 46V30h20v-8h4v-14l2-4 2 4v14h4v8h18v-6c0-9 7-15 15-17 0-4 2-6 4-7 2 1 4 3 4 7 8 2 15 8 15 17v6h20V12l3-6 3 6v18h30v-7c0-12 9-21 21-23 0-5 3-8 5-9 2 1 5 4 5 9 12 2 21 11 21 23v7h26V12l3-6 3 6v18h40v-6c0-6 4-10 10-11 0-2 1-4 3-4 2 0 3 2 3 4 6 1 10 5 10 11v6h40v16z'

/** What is drawn behind a page title: stars (الكلاسيكي), a night sky with minarets (ليلة), nothing for ورق المصحف (its frame is CSS). */
export function LookDecor() {
  const look = useLook()
  if (look === 'classic')
    return (
      <svg className="look-decor look-stars" aria-hidden="true" focusable="false">
        <defs>
          <pattern id="noor-stars" width="44" height="44" patternUnits="userSpaceOnUse">
            <path d={STAR} fill="none" stroke="currentColor" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#noor-stars)" />
      </svg>
    )
  if (look === 'night')
    return (
      <span className="look-decor" aria-hidden="true">
        <span className="look-night-stars" />
        <svg className="look-skyline" viewBox="0 0 360 46" preserveAspectRatio="none" focusable="false">
          <path fill="currentColor" d={SKYLINE} />
        </svg>
      </span>
    )
  return null
}
