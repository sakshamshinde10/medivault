import { useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import { startSmoothScroll, stopSmoothScroll } from '@/lib/animations/smoothScroll'
import { PublicFooter } from './PublicFooter'
import { PublicHeader } from './PublicHeader'

/**
 * Frame for the marketing website. Smooth scrolling (Lenis) lives here only;
 * the signed-in application keeps native scrolling for immediate interaction.
 */
export function PublicLayout() {
  useEffect(() => {
    startSmoothScroll()
    return stopSmoothScroll
  }, [])

  return (
    <>
      <PublicHeader />
      <main>
        <Outlet />
      </main>
      <PublicFooter />
    </>
  )
}
