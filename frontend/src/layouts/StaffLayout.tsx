import { CalendarBlank, List, MapPin } from '@phosphor-icons/react'
import { Suspense, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/context'
import road from '../assets/ghats.webp'
import { Logo } from '../components/Logo'
import Notifications from '../components/Notifications'
import { SampleBadge } from '../components/SampleBadge'
import { Button, PageSpinner, Sheet } from '../components/ui'
import { UserMenu } from '../components/UserMenu'
import { formatLongDate, puneDate } from '../lib/format'
import { HOME, staffNav } from '../navigation'

function StaffNav({ sections, onSelect }: { sections: ReturnType<typeof staffNav>; onSelect?: () => void }) {
  return (
    <nav aria-label="Main" className="space-y-7">
      {sections.map(({ label: section, items }) => (
        <div key={section}>
          <p className="mb-2.5 px-3.5 font-sign text-[0.8125rem] font-semibold tracking-[0.11em] text-gray-500 uppercase">{section}</p>
          <div className="space-y-1">
            {items.map(({ to, label, icon: IconFor, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={onSelect}
                className={({ isActive }) =>
                  `flex min-h-11 items-center gap-3 rounded-[0.625rem] px-3.5 py-2.5 text-[1rem] font-medium transition-colors duration-200 ${isActive ? 'bg-brand-600 text-white shadow-sm' : 'text-gray-700 hover:bg-brand-50 hover:text-brand-800'}`
                }
              >
                {({ isActive }) => (
                  <>
                    <IconFor className="size-[1.375rem] shrink-0" weight={isActive ? 'fill' : 'regular'} aria-hidden />
                    {label}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
    </nav>
  )
}

export function StaffLayout() {
  const { user } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  if (!user) return null
  const sections = staffNav(user.role)
  const today = puneDate()

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[14.5rem_minmax(0,1fr)]">
      <a href="#main" className="sr-only rounded-lg bg-white px-4 py-2 font-medium shadow-pop focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50">
        Skip to content
      </a>

      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-gray-200 bg-white px-4 lg:flex">
        <Link to={HOME[user.role]} className="flex h-19 shrink-0 items-center self-start rounded-lg px-3">
          <Logo />
        </Link>
        <div className="my-4">
          <StaffNav sections={sections} />
        </div>
        <div className="mt-auto mb-4 hidden shrink-0 overflow-hidden rounded-xl bg-brand-50 [@media(min-height:825px)]:block">
          <div className="flex items-center gap-1.5 px-3.5 pt-3 text-sm font-semibold text-brand-950">
            <MapPin className="size-4 text-brand-600" weight="fill" aria-hidden />
            Pune, India
          </div>
          <img src={road} alt="" className="h-37 w-full mask-t-from-65% object-cover object-bottom" />
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur-md">
          <div className="mx-auto flex h-17 max-w-[90rem] items-center justify-between gap-1 px-3 sm:px-6 lg:h-19 xl:px-10">
            <time dateTime={today} className="hidden items-center gap-2.5 font-medium text-gray-700 lg:flex">
              <CalendarBlank className="size-[1.375rem] text-brand-600" weight="duotone" aria-hidden />
              {formatLongDate(today)}
            </time>
            <div className="flex items-center gap-0.5 sm:gap-3 lg:hidden">
              <Button variant="ghost" className="-ml-3 max-sm:px-2" aria-label="Menu" onClick={() => setMenuOpen(true)}>
                <List className="size-6" aria-hidden />
                <span className="sr-only sm:not-sr-only">Menu</span>
              </Button>
              <Link to={HOME[user.role]} className="flex rounded-lg">
                <Logo />
              </Link>
            </div>
            <div className="flex items-center gap-0.5 min-[400px]:gap-1.5 sm:gap-4">
              <SampleBadge />
              <Notifications />
              <UserMenu />
            </div>
          </div>
        </header>

        <Sheet open={menuOpen} title="Menu" side="left" width="md" onClose={() => setMenuOpen(false)}>
          <StaffNav sections={sections} onSelect={() => setMenuOpen(false)} />
        </Sheet>

        <main id="main" className="mx-auto w-full max-w-[90rem] px-4 pt-6 pb-16 sm:px-6 lg:pt-8 xl:px-10">
          <Suspense fallback={<PageSpinner />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
