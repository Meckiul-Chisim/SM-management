import { useEffect } from 'react'
import { PRODUCT_NAME } from '../app/navigation.js'

const DEFAULT_DESCRIPTION = 'Plan, create, organize and manage your social media presence with TSOMA. You publish on each platform yourself, except YouTube and Instagram posts you choose to make.'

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
    // A title that already carries the product name is used as it is.
    const fullTitle = !title ? `${PRODUCT_NAME} – Social media workspace` : title.includes(PRODUCT_NAME) ? title : `${title} · ${PRODUCT_NAME}`
    const pageDescription = description || DEFAULT_DESCRIPTION
    document.title = fullTitle
    setMeta('name', 'description', pageDescription)
    setMeta('name', 'robots', indexable ? 'index,follow,max-image-preview:large' : 'noindex,nofollow')
    setMeta('property', 'og:type', 'website')
    setMeta('property', 'og:site_name', PRODUCT_NAME)
    setMeta('property', 'og:title', fullTitle)
    setMeta('property', 'og:description', pageDescription)
    setMeta('property', 'og:image', `${window.location.origin}/brand/og-image.png`)
    setMeta('property', 'og:image:alt', 'TSOMA. Create. Organize. Publish.')
    setMeta('name', 'twitter:card', 'summary_large_image')
    setMeta('name', 'twitter:image', `${window.location.origin}/brand/og-image.png`)
    setMeta('name', 'twitter:title', fullTitle)
    setMeta('name', 'twitter:description', pageDescription)

    let canonical = document.head.querySelector('link[rel="canonical"]')
    if (indexable) {
      if (!canonical) {
        canonical = document.createElement('link')
        canonical.setAttribute('rel', 'canonical')
        document.head.appendChild(canonical)
      }
      const url = `${window.location.origin}${window.location.pathname}`
      canonical.setAttribute('href', url)
      setMeta('property', 'og:url', url)
    } else if (canonical) {
      canonical.remove()
    }
  }, [title, description, indexable])
}
