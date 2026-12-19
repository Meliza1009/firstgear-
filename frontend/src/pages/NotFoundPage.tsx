import { Link } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { HOME } from '../navigation'

export default function NotFoundPage() {
  const { user } = useAuth()
  return (
    <main className="grid min-h-screen place-items-center px-4 text-center">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Page not found</h1>
        <p className="mt-2 text-sm text-slate-600">That address does not match any screen.</p>
        <Link to={user ? HOME[user.role] : '/login'} className="mt-4 inline-flex h-11 items-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">
          {user ? 'Back to your home screen' : 'Go to sign in'}
        </Link>
      </div>
    </main>
  )
}
