import { Suspense } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Logo } from '../components/Logo'
import Notifications from '../components/Notifications'
import { SampleBadge } from '../components/SampleBadge'
import { PageSpinner } from '../components/ui'
import { UserMenu } from '../components/UserMenu'
import type { NavItem } from '../navigation'

/** Instructors, learners and parents share the same phone-first navigation. */
export function MobileLayout({ tabs }: { tabs: NavItem[] }) {
  const { pathname } = useLocation()
  const subpage = pathname.startsWith('/learner/') && !tabs.some(({ to }) => to === pathname)
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only rounded-lg bg-white px-4 py-2 font-medium shadow-pop focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex h-17 max-w-3xl items-center justify-between gap-3 px-4 sm:h-19 sm:px-6">
          <Link to={tabs[0].to} className="flex rounded-lg">
            <Logo />
          </Link>
          <div className="flex items-center gap-0.5 min-[400px]:gap-1.5 sm:gap-4">
            <SampleBadge />
            <Notifications />
            <UserMenu />
          </div>
        </div>
      </header>

      <main id="main" className={`mx-auto w-full max-w-3xl flex-1 px-4 pt-6 sm:px-6 sm:pt-8 ${tabs.length > 1 ? 'pb-[calc(7rem+env(safe-area-inset-bottom))]' : 'pb-10'}`}>
        <Suspense fallback={<PageSpinner />}>
          <Outlet />
        </Suspense>
      </main>

      {tabs.length > 1 && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)]" aria-label="Main">
          <div className="mx-auto grid max-w-3xl auto-cols-fr grid-flow-col gap-1 px-1.5 py-2 sm:px-6">
            {tabs.map(({ to, label, icon: IconFor, end }) => {
              const selected = subpage && to === '/learner/more'
              return (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `flex min-h-15 flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold transition-colors duration-200 sm:flex-row sm:gap-2 sm:text-[15px] ${isActive || selected ? 'bg-brand-50 text-brand-700' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-950'}`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <IconFor className="size-6" weight={isActive || selected ? 'fill' : 'regular'} aria-hidden />
                      {label}
                    </>
                  )}
                </NavLink>
              )
            })}
          </div>
        </nav>
      )}
    </div>
  )
}
