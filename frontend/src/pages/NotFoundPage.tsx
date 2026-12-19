import { Link } from 'react-router-dom'
import roadworks from '../assets/roadworks.svg'
import { useAuth } from '../auth/context'
import { Logo } from '../components/Logo'
import { buttonClass } from '../components/ui'
import { HOME } from '../navigation'

export default function NotFoundPage() {
  const { user } = useAuth()
  return (
    <main className="grid min-h-dvh place-items-center bg-white px-5 py-10">
      <div className="max-w-md animate-rise text-center">
        <div className="flex justify-center"><Logo /></div>
        <img src={roadworks} alt="" className="mx-auto mt-12 mb-5 w-60" />
        <h1 className="text-[2rem] leading-tight font-bold text-gray-950">Page not found</h1>
        <p className="mt-2 text-base text-gray-600">Check the address or return to FirstGear.</p>
        <Link to={user ? HOME[user.role] : '/login'} className={`${buttonClass('primary', 'lg')} mt-7`}>
          {user ? 'Back to home' : 'Go to sign in'}
        </Link>
      </div>
    </main>
  )
}
