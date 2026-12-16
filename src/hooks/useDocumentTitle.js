import { useEffect } from 'react'
import { PRODUCT_NAME } from '../app/navigation.js'

function setMeta(attribute, key, content) {
  let element = document.head.querySelector(`meta[${attribute}="${key}"]`)
  if (!element) {
    element = document.createElement('meta')
    element.setAttribute(attribute, key)
    document.head.appendChild(element)
  }
  element.setAttribute('content', content)
}

// Updates page metadata on client-side navigation. Private app/auth routes stay out of search.
export function useDocumentTitle(title, description, { indexable = false } = {}) {
  useEffect(() => {
    const fullTitle = title ? `${title} · ${PRODUCT_NAME}` : `${PRODUCT_NAME} — Social media workspace`
    const pageDescription = description || 'Organise social content, plan dates and track manual follow-ups with Creators Space. You publish on each platform yourself.'
    document.title = fullTitle
    setMeta('name', 'description', pageDescription)
    setMeta('name', 'robots', indexable ? 'index,follow,max-image-preview:large' : 'noindex,nofollow')
    setMeta('property', 'og:type', 'website')
    setMeta('property', 'og:site_name', PRODUCT_NAME)
    setMeta('property', 'og:title', fullTitle)
    setMeta('property', 'og:description', pageDescription)
    setMeta('name', 'twitter:card', 'summary')
    setMeta('name', 'twitter:title', fullTitle)
    setMeta('name', 'twitter:description', pageDescription)

    let canonical = document.head.querySelector('link[rel="canonical"]')
    if (indexable) {
      if (!canonical) {
        canonical = document.createElement('link')
        canonical.setAttribute('rel', 'canonical')
        document.head.appendChild(canonical)
      }
      canonical.setAttribute('href', `${window.location.origin}${window.location.pathname}`)
    } else if (canonical) {
      canonical.remove()
    }
  }, [title, description, indexable])
}
