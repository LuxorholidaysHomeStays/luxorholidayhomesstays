import React from 'react'

/**
 * Compact, consistent loading spinner used across desktop and mobile.
 * Renders only the spinner ring (no text, card, or excessive padding).
 */
export default function Spinner({ size = 'md', className = '', fullHeight = false }) {
  const dim =
    size === 'sm'
      ? 'w-5 h-5 border-2'
      : size === 'lg'
      ? 'w-8 h-8 border-[2.5px]'
      : 'w-7 h-7 border-[2.5px]'

  const ring = (
    <span
      role="status"
      aria-label="Loading"
      className={`inline-block rounded-full border-[#E8DFC8] border-t-[#B88A1E] animate-spin ${dim} ${className}`}
    />
  )

  if (!fullHeight) return ring

  return (
    <div className="flex items-center justify-center min-h-[40vh] w-full">
      {ring}
    </div>
  )
}
