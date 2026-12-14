import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * In a single-page app the browser doesn't move focus when the page "changes", so keyboard and
 * screen-reader users would be left on the link they just used. After navigating, move focus to the
 * new page's main heading. The first load is left alone, and so are changes to filters and page numbers.
 */
export function useFocusHeadingOnNavigate() {
  const { pathname } = useLocation()
  const first = useRef(true)

  useEffect(() => {
    if (first.current) { first.current = false; return }
    const focusHeading = () => {
      const heading = document.querySelector<HTMLElement>('main h1')
      if (!heading) return false
      heading.tabIndex = -1
      heading.focus({ preventScroll: true })
      return true
    }
    if (focusHeading()) return
    // The heading may not exist yet if the page is still loading its data.
    const observer = new MutationObserver(() => focusHeading() && observer.disconnect())
    observer.observe(document.body, { childList: true, subtree: true })
    const stop = setTimeout(() => observer.disconnect(), 3000)
    return () => { observer.disconnect(); clearTimeout(stop) }
  }, [pathname])
}
