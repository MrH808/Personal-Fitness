import { useEffect, useState } from 'react'
import { imageUrl } from '../lib/exercises'
import type { Exercise } from '../lib/types'

/** Flips between the start and end photos of an exercise, like a slow GIF. */
export function ExerciseDemo({ ex }: { ex: Exercise }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (ex.images.length < 2) return
    const t = setInterval(() => setI((x) => (x + 1) % ex.images.length), 1100)
    return () => clearInterval(t)
  }, [ex.images.length])
  if (!ex.images.length) return <div className="demo muted" style={{ background: 'var(--card)' }}>No demo image</div>
  return (
    <div className="demo">
      <img src={imageUrl(ex.images[i])} alt={ex.name} />
    </div>
  )
}

export function ExerciseThumb({ ex }: { ex?: Exercise }) {
  if (!ex?.images.length) return <div className="thumb">{ex?.name?.[0] ?? '?'}</div>
  return (
    <div className="thumb">
      <img src={imageUrl(ex.images[0])} alt="" loading="lazy" />
    </div>
  )
}
