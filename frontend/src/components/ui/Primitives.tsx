import type { ReactNode } from 'react'
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react'

type BadgeTone = 'neutral' | 'indigo' | 'success' | 'warning' | 'danger'

const BADGE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-[#F4F4F5] text-[#4B5563] border-[#E4E4E7]',
  indigo: 'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE]',
  success: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
  warning: 'bg-[#FEFCE8] text-[#A16207] border-[#FEF08A]',
  danger: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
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
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-medium leading-tight ${BADGE_CLASSES[tone]} ${className}`}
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
  meta,
  actions,
}: {
  title: ReactNode
  meta?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E4E4E7]">
      <div className="min-w-0 space-y-1">
        <h1 className="text-2xl sm:text-[26px] font-semibold tracking-tight text-[#111318] leading-tight break-words">
          {title}
        </h1>
        {meta && <div className="text-[13px] text-[#6B7280] flex flex-wrap items-center gap-2">{meta}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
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
    classes: 'bg-[#FEFCE8] border-[#FEF08A] text-[#854D0E]',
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
      className={`rounded-lg border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px] ${classes} ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-0.5 min-w-0">
          {title && <div className="font-semibold leading-snug">{title}</div>}
          <div className="leading-normal">{children}</div>
        </div>
      </div>
      {action && <div className="shrink-0 self-start sm:self-center">{action}</div>}
    </div>
  )
}

export const BUTTON_PRIMARY =
  'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-medium text-white bg-[#4338CA] hover:bg-[#3730A3] active:bg-[#312E81] disabled:opacity-50 disabled:cursor-not-allowed transition-colors'

export const BUTTON_SECONDARY =
  'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-medium text-[#111318] bg-white hover:bg-[#F4F4F5] active:bg-[#EBECEF] border border-[#D4D4D8] disabled:opacity-50 disabled:cursor-not-allowed transition-colors'

export const BUTTON_SUBTLE =
  'inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#4B5563] hover:text-[#111318] hover:bg-[#F4F4F5] disabled:opacity-50 transition-colors'

export const INPUT_FIELD =
  'w-full px-3 py-2 rounded-lg bg-white border border-[#D4D4D8] text-sm text-[#111318] placeholder:text-[#6B7280] focus:outline-none focus:border-[#4338CA] focus:ring-1 focus:ring-[#4338CA] transition-colors'
