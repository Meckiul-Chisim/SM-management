const tones = {
  default: 'bg-brand-50 text-brand-800',
  neutral: 'bg-surface text-muted',
  info: 'bg-info-bg text-info',
  success: 'bg-success-bg text-success',
  warning: 'bg-warning-bg text-warning',
  danger: 'bg-danger-bg text-danger',
}

function Badge({ children, className = '', tone = 'default' }) {
  return (
    <span className={`inline-flex items-center rounded-full border border-current/10 px-2.5 py-0.5 text-[0.6875rem] font-semibold leading-5 ${tones[tone] || tones.default} ${className}`}>
      {children}
    </span>
  )
}

export default Badge
