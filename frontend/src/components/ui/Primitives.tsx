import type { ReactNode } from 'react'
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react'

type BadgeTone = 'neutral' | 'indigo' | 'success' | 'warning' | 'danger'

const BADGE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-[#F4F2EE] text-[#4B4E57] border-[#E6E3DC]',
  indigo: 'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE]',
  success: 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]',
  warning: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
  danger: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
}

export function Badge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: ReactNode
  tone?: BadgeTone
  className?: string
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-medium leading-tight ${BADGE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  )
}

export function Card({
  children,
  variant = 'surface',
  className = '',
}: {
  children: ReactNode
  variant?: 'surface' | 'subtle'
  className?: string
}) {
  const base = variant === 'subtle' ? 'workspace-subtle' : 'workspace-card'
  return <div className={`${base} ${className}`}>{children}</div>
}

export function PageHeader({
  title,
  subtitle,
  eyebrow,
  actions,
}: {
  title: ReactNode
  subtitle?: ReactNode
  eyebrow?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E6E3DC]">
      <div className="space-y-1.5 min-w-0">
        {eyebrow && <div className="text-xs font-medium text-[#666973]">{eyebrow}</div>}
        <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-[#14151A] leading-tight break-words">
          {title}
        </h1>
        {subtitle && <p className="text-sm text-[#4B4E57] max-w-2xl leading-relaxed">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  )
}

type BannerTone = 'error' | 'warning' | 'success' | 'info'

const BANNER_CONFIG: Record<BannerTone, { classes: string; Icon: typeof AlertCircle; role: 'alert' | 'status' }> = {
  error: {
    classes: 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]',
    Icon: AlertCircle,
    role: 'alert',
  },
  warning: {
    classes: 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]',
    Icon: AlertTriangle,
    role: 'status',
  },
  success: {
    classes: 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]',
    Icon: CheckCircle2,
    role: 'status',
  },
  info: {
    classes: 'bg-[#EEF2FF] border-[#C7D2FE] text-[#312E81]',
    Icon: Info,
    role: 'status',
  },
}

export function AlertBanner({
  tone = 'info',
  title,
  children,
  action,
  className = '',
}: {
  tone?: BannerTone
  title?: string
  children: ReactNode
  action?: ReactNode
  className?: string
}) {
  const { classes, Icon, role } = BANNER_CONFIG[tone]
  return (
    <div
      role={role}
      aria-live={role === 'alert' ? 'assertive' : 'polite'}
      className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm ${classes} ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-0.5 min-w-0">
          {title && <div className="font-semibold leading-snug">{title}</div>}
          <div className="leading-relaxed text-[13px] opacity-95">{children}</div>
        </div>
      </div>
      {action && <div className="shrink-0 self-start sm:self-center">{action}</div>}
    </div>
  )
}

export const BUTTON_PRIMARY =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#4338CA] hover:bg-[#3730A3] disabled:opacity-50 disabled:cursor-not-allowed transition-colors'

export const BUTTON_SECONDARY =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-[#14151A] bg-white hover:bg-[#F4F2EE] border border-[#D6D2C9] disabled:opacity-50 disabled:cursor-not-allowed transition-colors'

export const BUTTON_SUBTLE =
  'inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[#4B4E57] hover:text-[#14151A] hover:bg-[#ECE9E2] disabled:opacity-50 transition-colors'

export const INPUT_FIELD =
  'w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#D6D2C9] text-sm text-[#14151A] placeholder:text-[#666973] focus:outline-none focus:border-[#4338CA] transition-colors'
