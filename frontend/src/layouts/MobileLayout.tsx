import { SignOut } from '@phosphor-icons/react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { Logo } from '../components/Logo'
import { SampleNotice } from '../components/SampleNotice'
import type { NavItem } from '../navigation'

/** Phone-first shell for instructors, learners and parents: one column, tabs at the bottom. */
export function MobileLayout({ tabs }: { tabs: NavItem[] }) {
  const { user, signOut } = useAuth()

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-xl flex-col bg-slate-50">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="flex h-14 items-center justify-between gap-3 px-4">
          <Logo />
          <button type="button" onClick={signOut} className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-100">
            <SignOut className="size-5" aria-hidden />
            Sign out
          </button>
        </div>
        <SampleNotice />
      </header>

      <main className="flex-1 px-4 pt-5 pb-28">
        <p className="mb-4 text-sm text-slate-500">Signed in as {user?.fullName}</p>
        <Outlet />
      </main>

      {tabs.length > 1 && (
        <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]" aria-label="Main">
          <div className="mx-auto flex max-w-xl">
            {tabs.map(({ to, label, icon: IconFor, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex min-h-16 flex-1 flex-col items-center justify-center gap-1 px-1 text-xs font-medium ${isActive ? 'text-brand-700' : 'text-slate-500 hover:text-slate-800'}`
                }
              >
                {({ isActive }) => (
                  <>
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
