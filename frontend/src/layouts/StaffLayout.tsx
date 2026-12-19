import { List, SignOut, X } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { Logo } from '../components/Logo'
import { SampleNotice } from '../components/SampleNotice'
import { ROLE_LABEL, STAFF_NAV } from '../navigation'

export function StaffLayout() {
  const { user, signOut } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => setMenuOpen(false), [pathname])

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden">
        <Logo />
        <button type="button" onClick={() => setMenuOpen(true)} className="inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-slate-100">
          <List className="size-5" aria-hidden />
          Menu
        </button>
      </header>

      {menuOpen && <button type="button" aria-label="Close menu" className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden" onClick={() => setMenuOpen(false)} />}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col bg-slate-900 text-slate-200 transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${menuOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="flex h-16 items-center justify-between px-4">
          <Logo onDark />
          <button type="button" onClick={() => setMenuOpen(false)} className="grid size-9 place-items-center rounded-lg text-slate-300 hover:bg-slate-800 lg:hidden" aria-label="Close menu">
            <X className="size-5" aria-hidden />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label="Main">
          {STAFF_NAV.map(({ to, label, icon: IconFor, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${isActive ? 'bg-brand-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`
              }
            >
              <IconFor className="size-5 shrink-0" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-slate-800 p-3">
          <p className="truncate px-1 text-sm font-medium text-white">{user?.fullName}</p>
          <p className="px-1 text-xs text-slate-400">{user ? ROLE_LABEL[user.role] : ''}</p>
          <button type="button" onClick={signOut} className="mt-2 flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white">
            <SignOut className="size-5" aria-hidden />
            Sign out
          </button>
        </div>
      </aside>

      <div className="min-w-0">
        <SampleNotice />
        <main className="mx-auto w-full max-w-7xl px-4 py-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
