import { addDays, puneDate, schoolNow } from '../lib/format'
import { api } from './client'
import { orSample } from './sample'
import { newId, puneIso, SAMPLE_USERS } from './sample-data'

export interface Notice {
  id: number
  kind: string
  title: string
  body: string
  link: string | null
  createdAt: string
  readAt: string | null
}

export interface Inbox {
  /** Includes unread notices beyond the 50 most recent messages in items. */
  unread: number
  items: Notice[]
}

const demoInboxes = new Map<number, Notice[]>()

function demoInbox(userId: number) {
  let items = demoInboxes.get(userId)
  if (!items) {
    items = []
    demoInboxes.set(userId, items)
  }
  return items
}

type NewNotice = Pick<Notice, 'kind' | 'title' | 'body'> & { link?: string }

export function addDemoNotice(userId: number, notice: NewNotice) {
  demoInbox(userId).unshift({
    ...notice, id: newId(), link: notice.link ?? null, createdAt: schoolNow().toISOString(), readAt: null,
  })
}

const yesterday = addDays(puneDate(), -1)
for (const user of SAMPLE_USERS) {
  const reminder = {
    id: 1, kind: 'welcome', title: 'Welcome to FirstGear', createdAt: puneIso(yesterday, 540), readAt: null,
  }
  if (user.role === 'office' || user.role === 'owner') {
    demoInbox(user.id).push({ ...reminder, kind: 'service_reminder', title: 'Car 1 · Service', body: 'Service is due this week.', link: '/office/fleet/1' })
  } else if (user.role === 'learner') {
    demoInbox(user.id).push({ ...reminder, body: 'Your enrolment form is ready. Check your details before signing.', link: '/learner/documents' })
  } else if (user.role === 'instructor') {
    demoInbox(user.id).push({ ...reminder, body: 'Open My day to check your lessons and pick-up addresses.', link: '/instructor' })
  }
}

export function listNotifications(userId: number): Promise<Inbox> {
  return orSample(
    async () => (await api.get<Inbox>('/notifications')).data,
    () => {
      const notices = demoInbox(userId)
      return { unread: notices.filter(n => !n.readAt).length, items: notices.slice(0, 50) }
    },
  )
}

export function markRead(userId: number, id?: number): Promise<void> {
  return orSample(
    async () => { await api.post(id === undefined ? '/notifications/read-all' : `/notifications/${id}/read`) },
    () => {
      const readAt = schoolNow().toISOString()
      demoInboxes.set(userId, demoInbox(userId).map(n =>
        !n.readAt && (id === undefined || n.id === id) ? { ...n, readAt } : n,
      ))
    },
  )
}
