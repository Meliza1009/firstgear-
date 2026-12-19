import { Prohibit } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { buttonClass } from '../components/ui'
import { HOME } from '../navigation'

export default function NotFoundPage() {
  const { user } = useAuth()
  return (
    <main className="grid min-h-dvh place-items-center px-5 py-10">
      <div className="max-w-md animate-rise text-center">
        <span className="mx-auto mb-6 grid size-16 place-items-center rounded-2xl bg-white text-red-600 shadow-surface ring-1 ring-gray-200">
          <Prohibit className="size-9" weight="bold" aria-hidden />
        </span>
        <h1 className="font-display text-[2rem] leading-tight font-semibold text-gray-950">Page not found</h1>
        <p className="mt-2 text-[15px] text-gray-600">That address does not match any screen. The link may be wrong, or the page may have moved.</p>
        <Link to={user ? HOME[user.role] : '/login'} className={`${buttonClass('primary', 'lg')} mt-7`}>
          {user ? 'Back to your home screen' : 'Go to sign in'}
        </Link>
      </div>
    </main>
  )
}
