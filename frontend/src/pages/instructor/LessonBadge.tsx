import { Badge } from '../../components/ui'
import type { Lesson } from '../../types'

export function LessonBadge({ lesson }: { lesson: Lesson }) {
  switch (lesson.status) {
    case 'completed':
      return <Badge tone="success">Completed</Badge>
    case 'no_show':
      return <Badge tone="warning">Did not come</Badge>
    case 'cancelled_late':
      return <Badge>Late cancellation</Badge>
    case 'cancelled':
      return <Badge>Cancelled</Badge>
    case 'booked':
      return lesson.needsReschedule ? <Badge tone="danger">Needs a new time</Badge> : <Badge tone="info">Booked</Badge>
  }
}
