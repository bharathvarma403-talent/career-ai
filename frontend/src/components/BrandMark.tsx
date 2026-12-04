import { Link } from 'react-router-dom'

interface BrandMarkProps {
  to?: string
  compact?: boolean
}

export default function BrandMark({ to, compact = false }: BrandMarkProps) {
  const content = (
    <span className="inline-flex items-center gap-2">
      <span
        aria-hidden="true"
        className="w-6 h-6 rounded-md bg-[#111318] text-[#FAFAFA] flex items-center justify-center shrink-0"
      >
        <svg viewBox="0 0 20 20" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="3" y="3" width="14" height="14" rx="3" strokeOpacity="0.4" />
          <path d="M6.5 7.5h5" strokeLinecap="round" />
          <path d="M6.5 10.5h7" strokeLinecap="round" />
          <circle cx="14" cy="7.5" r="1.4" fill="#818CF8" stroke="none" />
        </svg>
      </span>
      {!compact && (
        <span className="font-semibold text-[15px] tracking-tight text-[#111318]">
          Career<span className="text-[#4338CA]">AI</span>
        </span>
      )}
    </span>
  )

  if (!to) return content
  return (
    <Link to={to} className="inline-flex items-center rounded-md">
      {content}
    </Link>
  )
}
