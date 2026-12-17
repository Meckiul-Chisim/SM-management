import { PRODUCT_NAME } from '../../app/navigation.js'

// Each page gets its own colour from the social-app palette. Unknown titles use the default.
const TONES = {
  'Brands & profiles': 'blue',
  'Content studio': 'sunset',
  'Planning calendar': 'blue',
  'Manual follow-ups': 'green',
  'Planning insights': 'warm',
}

// A banner with an eyebrow label, the title, one line of context, and the page's main
// action(s) on the right. `eyebrow` replaces the default product label.
function PageHeader({ title, description, actions, eyebrow, tone }) {
  return (
    <div className="haven-page-heading mp-banner mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between" data-tone={tone || TONES[title] || 'violet'}>
      <div className="relative z-[1] min-w-0">
        <p className="haven-page-eyebrow mp-banner__eyebrow mb-2">{(eyebrow || `${PRODUCT_NAME} workspace`).toUpperCase()}</p>
        <h1 className="mp-banner__title text-[1.625rem] font-semibold leading-tight tracking-[-0.03em] sm:text-[2rem]">{title}</h1>
        {description && <p className="mp-banner__text mt-1.5 max-w-2xl text-[0.9375rem] leading-6">{description}</p>}
      </div>
      {actions && <div className="relative z-[1] flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export default PageHeader
