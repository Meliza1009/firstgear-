import { CaretDown, SignOut, UserCircle } from '@phosphor-icons/react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { initials } from '../lib/format'
import { ROLE_LABEL } from '../navigation'
import { Menu } from './ui'

/** The signed-in person, with sign out. The name is hidden on narrow screens; the initials stay. */
export function UserMenu() {
  const navigate = useNavigate()
  const { user, signOut } = useAuth()
  if (!user) return null
  return (
    <Menu
      label={`Account: ${user.fullName}`}
      triggerClassName="flex min-h-11 items-center gap-2.5 rounded-xl px-1 py-1 text-left transition-colors duration-200 hover:bg-gray-100 sm:pr-2"
      trigger={
        <>
          <span className="grid size-9 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-800" aria-hidden>
            {initials(user.fullName)}
          </span>
          <span className="hidden leading-tight sm:block">
            <span className="block max-w-48 truncate text-[15px] font-semibold text-gray-950">{user.fullName}</span>
            <span className="block text-[13px] text-gray-600">{ROLE_LABEL[user.role]}</span>
          </span>
          <CaretDown className="hidden size-4 text-gray-500 sm:block" aria-hidden />
        </>
      }
      header={
        <>
          <p className="text-[15px] font-semibold wrap-anywhere text-gray-900">{user.fullName}</p>
          <p className="text-sm wrap-anywhere text-gray-600">
            {ROLE_LABEL[user.role]}{user.email && ` · ${user.email}`}
          </p>
        </>
      }
      items={[
        { label: 'My account', icon: UserCircle, onSelect: () => navigate('/account') },
        { label: 'Sign out', icon: SignOut, onSelect: () => { signOut(); navigate('/login', { replace: true }) } },
      ]}
    />
  )
}
