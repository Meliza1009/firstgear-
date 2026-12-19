import { ArrowRight, Bell, BellRinging, CalendarBlank, Car, Check, Checks, IdentificationCard } from '@phosphor-icons/react'
import { useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../api/client'
import { listNotifications, markRead, type Inbox, type Notice } from '../api/notifications'
import { useAuth } from '../auth/context'
import { formatDayTime, schoolNow } from '../lib/format'
import type { Role, User } from '../types'
import { Alert, Button, Card, Sheet, Skeleton } from './ui'

interface State {
  data: Inbox | null
  error: string | null
  saving: number | 'all' | null
}

// The bell and learner home share a single timer and inbox for this signed-in session.
function createInbox(user: User) {
  let state: State = { data: null, error: null, saving: null }
  const listeners = new Set<() => void>()
  let timer: number
  let fetching = false
  let revision = 0

  function update(change: Partial<State>) {
    state = { ...state, ...change }
    listeners.forEach(notify => notify())
  }

  async function reload() {
    if (fetching || state.saving !== null) return
    fetching = true
    const version = revision
    try {
      const data = await listNotifications(user.id)
      if (version === revision) update({ data, error: null })
    } catch (error) {
      if (version === revision) update({ error: errorMessage(error) })
    } finally {
      fetching = false
    }
  }

  async function read(id?: number) {
    const { data } = state
    if (!data || state.saving !== null) return
    // A poll started before this write must not restore an old unread count.
    revision++
    update({ saving: id ?? 'all' })
    try {
      await markRead(user.id, id)
      const readAt = schoolNow().toISOString()
      const items = data.items.map(item =>
        !item.readAt && (id === undefined || item.id === id) ? { ...item, readAt } : item,
      )
      update({ data: { items, unread: id === undefined ? 0 : Math.max(0, data.unread - 1) }, error: null })
    } catch (error) {
      update({ error: errorMessage(error) })
    } finally {
      update({ saving: null })
    }
  }

  function subscribe(notify: () => void) {
    listeners.add(notify)
    if (listeners.size === 1) {
      void reload()
      timer = window.setInterval(reload, 15_000)
    }
    return () => {
      listeners.delete(notify)
      if (!listeners.size) window.clearInterval(timer)
    }
  }

  return { subscribe, snapshot: () => state, read, reload }
}

const sessions = new WeakMap<User, ReturnType<typeof createInbox>>()

function useInbox() {
  const { user } = useAuth()
  if (!user) throw new Error('Notifications require a signed-in user.')
  let store = sessions.get(user)
  if (!store) {
    store = createInbox(user)
    sessions.set(user, store)
  }
  const state = useSyncExternalStore(store.subscribe, store.snapshot)
  return { ...state, read: store.read, reload: store.reload, role: user.role }
}

// Only open internal destinations for the current role. Some alerts have no link.
function destination({ link, kind }: Notice, role: Role) {
  const staff = role === 'owner' || role === 'office'
  if (link) {
    const path = /^\/([a-z]+)(?:\/[a-z0-9-]+)*(?:\?[a-zA-Z0-9=&_-]+)?$/.exec(link)
    return path && (path[1] === role || (staff && path[1] === 'office')) ? link : null
  }
  if (staff && ['breakdown', 'service_reminder', 'paper_reminder'].includes(kind)) return '/office/fleet'
  if (kind === 'licence_reminder') return staff ? '/office/licences' : role === 'learner' ? '/learner/licence' : null
  if (kind === 'reschedule' && staff) return '/office'
  if (kind.startsWith('lesson_') || kind === 'reassigned') {
    if (role === 'learner') return '/learner/lessons'
    if (role === 'instructor') return '/instructor'
  }
  return null
}

function NoticeList({ inbox, preview = false, onFollow }: { inbox: ReturnType<typeof useInbox>; preview?: boolean; onFollow?: () => void }) {
  const { data, error, saving, read, reload, role } = inbox
  const items = preview ? data?.items.slice(0, 3) : data?.items
  return (
    <>
      {error && (
        <Alert tone="danger" title="Couldn’t update notifications" className="mb-4">
          <p>{error}</p>
          <Button size="sm" variant="secondary" className="mt-2" onClick={reload}>Refresh</Button>
        </Alert>
      )}
      {!items && !error && <div role="status" aria-label="Loading notifications"><Skeleton className="h-20 rounded-xl" /></div>}
      {items?.length === 0 && (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <Bell className="size-9 text-brand-600" weight="duotone" aria-hidden />
          <p className="font-semibold text-gray-950">No notifications yet</p>
          <p className="text-sm text-gray-600">Updates from the school will appear here.</p>
        </div>
      )}
      <ul className="divide-y divide-gray-200">
        {items?.map(item => {
          const link = destination(item, role)
          const Icon = item.kind === 'breakdown' ? Car : item.kind.startsWith('lesson_') ? CalendarBlank
            : item.kind.includes('licence') || item.kind.startsWith('test_') ? IdentificationCard : BellRinging
          return (
            <li key={item.id} className="flex gap-3 py-4 first:pt-1 last:pb-0">
              <span aria-hidden className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl ${item.readAt ? 'bg-gray-100 text-gray-500' : 'bg-brand-50 text-brand-700'}`}>
                <Icon className="size-5" weight="duotone" />
              </span>
              <div className="min-w-0 flex-1 wrap-anywhere">
                <div className="flex items-start justify-between gap-2">
                  <h3 className={item.readAt ? 'font-medium text-gray-700' : 'font-semibold text-gray-950'}>{item.title}</h3>
                  {!item.readAt && <span className="mt-2 size-2 shrink-0 rounded-full bg-brand-600"><span className="sr-only">Unread</span></span>}
                </div>
                <time dateTime={item.createdAt} className="text-[13px] text-gray-600">{formatDayTime(item.createdAt)}</time>
                <p className="mt-1 text-[15px] leading-relaxed text-gray-700">{item.body}</p>
                {(link || !item.readAt) && (
                  <div className="mt-1 flex flex-wrap items-center gap-x-5">
                    {link && (
                      <Link
                        to={link}
                        className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
                        aria-label={`View details for ${item.title}`}
                        onClick={() => {
                          if (!item.readAt) void read(item.id)
                          onFollow?.()
                        }}
                      >
                        View details <ArrowRight aria-hidden />
                      </Link>
                    )}
                    {!item.readAt && (
                      <button
                        type="button"
                        className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-brand-700 disabled:opacity-50"
                        disabled={saving !== null}
                        onClick={() => read(item.id)}
                      >
                        <Check weight="bold" aria-hidden />
                        {saving === item.id ? 'Saving…' : 'Mark as read'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}

export function NoticePreview() {
  const inbox = useInbox()
  return (
    <Card>
      <h2 className="mb-3 text-xl font-bold text-gray-950">Latest notices</h2>
      <NoticeList inbox={inbox} preview />
    </Card>
  )
}

export default function Notifications() {
  const [open, setOpen] = useState(false)
  const inbox = useInbox()
  const unread = inbox.data?.unread ?? 0
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        className="relative grid h-11 w-10 shrink-0 place-items-center rounded-xl text-gray-700 transition-colors hover:bg-brand-50 hover:text-brand-700"
        onClick={() => setOpen(true)}
      >
        <Bell className="size-6" weight={unread ? 'duotone' : 'regular'} aria-hidden />
        <span className="sr-only">Notifications</span>
        <span className="sr-only" aria-live="polite">{inbox.error ? 'Couldn’t refresh' : `${unread} unread`}</span>
        {(unread > 0 || inbox.error) && (
          <span aria-hidden className="absolute top-0 right-0 min-w-[1.125rem] rounded-full bg-red-600 px-1 text-[11px] leading-[1.125rem] font-bold text-white ring-2 ring-white">
            {unread > 99 ? '99+' : unread || '!'}
          </span>
        )}
      </button>
      <Sheet
        open={open}
        title="Notifications"
        description={inbox.data && `${unread} unread`}
        onClose={() => setOpen(false)}
        footer={unread > 0 && (
          <Button variant="secondary" block disabled={inbox.saving !== null} loading={inbox.saving === 'all'} onClick={() => inbox.read()}>
            <Checks size={20} aria-hidden /> Mark all as read
          </Button>
        )}
      >
        <NoticeList inbox={inbox} onFollow={() => setOpen(false)} />
      </Sheet>
    </>
  )
}
