import { useEffect, useState } from 'react'
import { getSky, getSkyPhoto, LOOK_EVENT } from '../lib/look'

/**
 * The sky behind the glass design: a drawn dusk/night/garden sky with stars and a skyline of
 * domes and minarets, or the teacher's own picture. Hidden by CSS in the classic design.
 */
export function Backdrop() {
  const [look, setLook] = useState(() => ({ sky: getSky(), photo: getSkyPhoto() }))
  useEffect(() => {
    const update = () => setLook({ sky: getSky(), photo: getSkyPhoto() })
    window.addEventListener(LOOK_EVENT, update)
    return () => window.removeEventListener(LOOK_EVENT, update)
  }, [])

  const photo = look.sky === 'photo' && look.photo
  return (
    <div className={`backdrop sky-${look.sky}`} aria-hidden="true">
      {photo ? (
        <div className="backdrop-photo" style={{ backgroundImage: `url(${photo})` }} />
      ) : (
        <>
          <div className="backdrop-stars" />
          <svg className="backdrop-skyline" viewBox="0 0 1200 260" preserveAspectRatio="xMidYMax slice" focusable="false">
            <path
              fill="currentColor"
              d="M0 260V210h40v-26h10v-46l5-12 5 12v46h10v26h26v-14c0-22 17-39 39-44 0-10 5-17 10-20 5 3 10 10 10 20 22 5 39 22 39 44v14h22v-72l7-16 7 16v72h18v-26c0-32 24-56 54-61 0-12 6-22 12-25 6 3 12 13 12 25 30 5 54 29 54 61v26h20v-56l6-14 6 14v56h60v-20c0-16 12-28 28-31 0-7 3-12 7-14 4 2 7 7 7 14 16 3 28 15 28 31v20h40v-86l8-18 8 18v86h24v-34c0-40 30-70 68-76 0-15 7-26 15-30 8 4 15 15 15 30 38 6 68 36 68 76v34h24v-86l8-18 8 18v86h40v-18c0-15 11-26 25-29 0-6 3-11 6-12 3 1 6 6 6 12 14 3 25 14 25 29v18h48v-60l6-14 6 14v60h50v50z"
            />
          </svg>
        </>
      )}
      <div className="backdrop-shade" />
    </div>
  )
}
