import { CaretDown, SignOut } from '@phosphor-icons/react'
import { useAuth } from '../auth/context'
import { initials } from '../lib/format'
import { ROLE_LABEL } from '../navigation'
import { Menu } from './ui'

/** The signed-in person, with sign out. The name is hidden on narrow screens; the initials stay. */
export function UserMenu({ showName = true }: { showName?: boolean }) {
  const { user, signOut } = useAuth()
  if (!user) return null
  return (
    <Menu
      label={`Account: ${user.fullName}`}
      triggerClassName="flex h-10 items-center gap-2 rounded-lg pr-1.5 pl-1 text-left transition-colors duration-150 hover:bg-gray-900/5"
      trigger={
        <>
          <span className="grid size-8 place-items-center rounded-lg bg-brand-100 font-display text-[15px] font-semibold text-brand-800" aria-hidden>
            {initials(user.fullName)}
          </span>
          {showName && (
            <span className="hidden leading-tight xl:block">
              <span className="block text-sm font-medium text-gray-900">{user.fullName}</span>
              <span className="block text-[13px] text-gray-600">{ROLE_LABEL[user.role]}</span>
            </span>
          )}
          <CaretDown className="size-4 text-gray-500" aria-hidden />
        </>
      }
      header={
        <>
          <p className="text-[15px] font-medium text-gray-900">{user.fullName}</p>
          <p className="text-sm text-gray-600">
            {ROLE_LABEL[user.role]}, {user.email}
          </p>
        </>
      }
      items={[{ label: 'Sign out', icon: SignOut, onSelect: signOut }]}
    />
  )
}
