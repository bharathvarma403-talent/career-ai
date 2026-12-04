import { Link } from 'react-router-dom'

interface BrandMarkProps {
  to?: string
  compact?: boolean
}

export default function BrandMark({ to, compact = false }: BrandMarkProps) {
  const content = (
    <span className="inline-flex items-center gap-2.5">
      <span
        aria-hidden="true"
        className="w-7 h-7 rounded-lg bg-[#14151A] text-[#FAF9F6] flex items-center justify-center shrink-0 border border-[#14151A]"
      >
        <svg viewBox="0 0 20 20" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="3" y="3" width="14" height="14" rx="3" strokeOpacity="0.4" />
          <path d="M6.5 7.5h5" strokeLinecap="round" />
          <path d="M6.5 10.5h7" strokeLinecap="round" />
          <circle cx="14" cy="7.5" r="1.4" fill="#818CF8" stroke="none" />
        </svg>
      </span>
      {!compact && (
        <span className="font-semibold text-[15px] tracking-tight text-[#14151A]">
          Career<span className="text-[#4338CA]">AI</span>
        </span>
      )}
    </span>
  )

  if (!to) return content
  return (
    <Link to={to} className="inline-flex items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4338CA]">
      {content}
    </Link>
  )
}
