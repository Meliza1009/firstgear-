import { NavLink, Outlet } from 'react-router-dom'
import { Logo } from '../components/Logo'
import { SampleBadge } from '../components/SampleBadge'
import { UserMenu } from '../components/UserMenu'
import type { NavItem } from '../navigation'

const COLUMNS: Record<number, string> = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4', 5: 'grid-cols-5' }

/** Instructors, learners and parents, on a phone: one column, tabs at the bottom within thumb reach. */
export function MobileLayout({ tabs }: { tabs: NavItem[] }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col bg-gray-100 sm:border-x sm:border-gray-200">
      <a href="#main" className="sr-only rounded-lg bg-white px-4 py-2 font-medium shadow-pop focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="flex h-14 items-center justify-between gap-3 px-4">
          <Logo />
          <div className="flex items-center gap-1.5">
            <SampleBadge />
            <UserMenu showName={false} />
          </div>
        </div>
      </header>

      <main id="main" className={`flex-1 px-4 pt-6 ${tabs.length > 1 ? 'pb-28' : 'pb-10'}`}>
        <Outlet />
      </main>

      {tabs.length > 1 && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md" aria-label="Main">
          <div className={`mx-auto grid max-w-xl ${COLUMNS[tabs.length] ?? 'grid-cols-5'}`}>
            {tabs.map(({ to, label, icon: IconFor, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `relative flex h-16 flex-col items-center justify-center gap-1 text-[12px] font-medium transition-colors duration-150 ${isActive ? 'text-brand-700' : 'text-gray-600 hover:text-gray-900'}`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={`absolute inset-x-5 top-0 h-[3px] rounded-b-full bg-brand-600 transition-opacity duration-150 ${isActive ? 'opacity-100' : 'opacity-0'}`} aria-hidden />
                    <IconFor className="size-6" weight={isActive ? 'fill' : 'regular'} aria-hidden />
                    {label}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </div>
  )
}
