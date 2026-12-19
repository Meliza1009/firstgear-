import { ChatText, SteeringWheel } from '@phosphor-icons/react'
import { useState } from 'react'
import { getProgress, type Progress } from '../api/training'
import { useLoad } from '../hooks/useLoad'
import { formatPlainDate } from '../lib/format'
import { Alert, Button, Card, Skeleton } from './ui'

const levels = ['Needs practice', 'Getting there', 'Confident']

function Skills({ skills, compact }: { skills: Progress['skills']; compact: boolean }) {
  if (!skills.length) return <p className="text-sm text-gray-600">No skills recorded yet.</p>
  return (
    <ul className="divide-y divide-gray-100">
      {skills.map(({ skillId, name, latestRating, timesPractised, ratedOn }) => (
        <li key={skillId} className="flex items-center justify-between gap-3 py-3 last:pb-0">
          <div>
            <p className="font-semibold text-gray-950">{name}</p>
            {latestRating !== null && !compact && (
              <p className="mt-0.5 text-sm text-gray-600">
                {timesPractised} {timesPractised === 1 ? 'lesson' : 'lessons'}{ratedOn && ` · ${formatPlainDate(ratedOn)}`}
              </p>
            )}
          </div>
          {latestRating === null ? (
            <span className="text-right text-sm text-gray-600">Not yet practised</span>
          ) : (
            <div className="shrink-0 text-right">
              <div className="mb-1 flex items-center justify-end gap-2 tabular-nums">
                <span className="text-sm font-semibold text-brand-800">{latestRating}/3</span>
                <div aria-hidden className="flex gap-1">
                  {[1, 2, 3].map(level => (
                    <span key={level} className={`h-2 w-4 rounded-sm ${level <= latestRating ? 'bg-brand-600' : 'bg-gray-200'}`} />
                  ))}
                </div>
              </div>
              <p className="text-sm text-gray-700">{levels[latestRating - 1]}</p>
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

function Notes({ notes, limit }: { notes: Progress['notes']; limit: number }) {
  const [expanded, setExpanded] = useState(false)
  if (!notes.length) return <p className="text-sm text-gray-600">No instructor notes yet.</p>
  return (
    <>
      <ol className="divide-y divide-gray-200">
        {(expanded ? notes : notes.slice(0, limit)).map(({ date, instructorName, note }, index) => (
          <li key={index} className="py-4 first:pt-0 last:pb-0">
            <p className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
              <span className="font-semibold text-gray-950">{instructorName}</span>
              <time dateTime={date} className="text-gray-600">{formatPlainDate(date)}</time>
            </p>
            <p className="mt-1.5 text-[15px] leading-relaxed whitespace-pre-line text-gray-700">{note}</p>
          </li>
        ))}
      </ol>
      {notes.length > limit && (
        <Button variant="secondary" className="mt-4" block aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Show fewer notes' : `Show all ${notes.length} notes`}
        </Button>
      )}
    </>
  )
}

interface ProgressProps {
  learnerId: number
  compact?: boolean
}

// Remount on selection so another learner's notes never flash while loading.
export function ProgressCard(props: ProgressProps) {
  return <LearnerProgress key={props.learnerId} {...props} />
}

function LearnerProgress({ learnerId, compact = false }: ProgressProps) {
  const { data, loading, error, reload } = useLoad(() => getProgress(learnerId), [learnerId])
  if (error) return (
    <Alert tone="danger" title="Could not load progress">
      <p>{error}</p>
      <Button variant="secondary" className="mt-3" onClick={reload}>Try again</Button>
    </Alert>
  )
  if (loading || !data) return <Skeleton className="h-56 rounded-2xl" />
  const { lessons, skills, notes } = data
  if (compact) return (
    <Card className="wrap-anywhere">
      <h2 className="text-lg font-bold text-gray-950">Learner progress</h2>
      {lessons.entitled > 0 && <p className="text-sm text-gray-700">{lessons.counted} of {lessons.entitled} lessons used · {lessons.left} left</p>}
      <Skills skills={skills} compact />
      <div className="mt-4 border-t border-gray-200 pt-4">
        <Notes notes={notes} limit={1} />
      </div>
    </Card>
  )

  return (
    <div className="space-y-4 wrap-anywhere">
      {lessons.entitled > 0 && (
        <section className="rounded-2xl bg-brand-950 p-5 text-white sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 tabular-nums">
            <h2 className="text-lg font-semibold"><span className="mr-1 text-3xl font-bold">{lessons.left}</span> {lessons.left === 1 ? 'lesson' : 'lessons'} left</h2>
            <span className="text-sm font-medium text-brand-100">{lessons.counted} of {lessons.entitled} used</span>
          </div>
          <progress aria-label="Course lessons used" className="mt-4 block h-2.5 w-full overflow-hidden rounded-full bg-white/20 [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-brand-300 [&::-moz-progress-bar]:bg-brand-300" value={lessons.counted} max={lessons.entitled} />
        </section>
      )}
      <Card>
        <h2 className="mb-2 flex items-center gap-2 text-lg font-bold text-gray-950">
          <SteeringWheel size={22} weight="duotone" aria-hidden className="text-brand-600" /> Driving skills
        </h2>
        <Skills skills={skills} compact={false} />
      </Card>
      <Card>
        <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-gray-950">
          <ChatText size={22} weight="duotone" aria-hidden className="text-brand-600" /> Instructor notes
        </h2>
        <Notes notes={notes} limit={3} />
      </Card>
    </div>
  )
}
