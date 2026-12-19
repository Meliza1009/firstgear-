import { List, SignOut } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { Logo } from '../components/Logo'
import { SampleBadge } from '../components/SampleBadge'
import { Button, Sheet } from '../components/ui'
import { UserMenu } from '../components/UserMenu'
import { initials } from '../lib/format'
import { HOME, ROLE_LABEL, staffNav } from '../navigation'

/** Office and owner, on a laptop: navigation across the top so the timetable gets the full width. */
export function StaffLayout() {
  const { user, signOut } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const { pathname } = useLocation()
  const items = user ? staffNav(user.role) : []

  useEffect(() => setMenuOpen(false), [pathname])

  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only rounded-lg bg-white px-4 py-2 font-medium shadow-pop focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[90rem] items-center gap-4 px-4 lg:px-6">
          <Link to={user ? HOME[user.role] : '/'} className="shrink-0 rounded-lg">
            <Logo />
          </Link>

          <nav className="ml-3 hidden h-full items-stretch lg:flex" aria-label="Main">
            {items.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `relative flex items-center px-3 text-[15px] font-medium transition-colors duration-150 ${isActive ? 'text-gray-950' : 'text-gray-600 hover:text-gray-950'}`
                }
              >
                {({ isActive }) => (
                  <>
                    {label}
                    <span className={`absolute inset-x-3 -bottom-px h-[3px] rounded-t-full bg-brand-600 transition-opacity duration-150 ${isActive ? 'opacity-100' : 'opacity-0'}`} aria-hidden />
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <SampleBadge />
            <div className="hidden lg:block">
              <UserMenu />
            </div>
            <Button variant="secondary" size="sm" className="lg:hidden" onClick={() => setMenuOpen(true)}>
              <List className="size-4" aria-hidden />
              Menu
            </Button>
          </div>
        </div>
      </header>

      <Sheet
        open={menuOpen}
        title="Menu"
        side="left"
        width="md"
        onClose={() => setMenuOpen(false)}
        footer={
          user && (
            <div className="flex w-full items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-100 font-display text-base font-semibold text-brand-800" aria-hidden>
                {initials(user.fullName)}
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-[15px] font-medium text-gray-950">{user.fullName}</span>
                <span className="block text-sm text-gray-600">{ROLE_LABEL[user.role]}</span>
              </span>
              <Button variant="secondary" size="sm" onClick={signOut}>
                <SignOut className="size-4" aria-hidden />
                Sign out
              </Button>
            </div>
          )
        }
      >
        <nav className="-mx-2 space-y-1" aria-label="Main">
          {items.map(({ to, label, icon: IconFor, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex h-12 items-center gap-3 rounded-lg px-3 text-base font-medium transition-colors duration-150 ${isActive ? 'bg-brand-50 text-brand-800' : 'text-gray-700 hover:bg-gray-100'}`
              }
            >
              <IconFor className="size-5 shrink-0" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>
      </Sheet>

      <main id="main" className="mx-auto w-full max-w-[90rem] px-4 pt-6 pb-16 lg:px-6 lg:pt-8">
        <Outlet />
      </main>
    </div>
  )
}
