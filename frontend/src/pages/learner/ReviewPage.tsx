import { CheckCircle, Star } from '@phosphor-icons/react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useSearchParams } from 'react-router-dom'
import { errorCode, errorMessage } from '../../api/client'
import { getLearner, type LearnerCourse } from '../../api/learners'
import { addReview } from '../../api/licensing'
import { useAuth } from '../../auth/context'
import { Alert, Button, Card, Empty, PageHeader, SelectField, Skeleton, TextAreaField, buttonClass } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { applyServerErrors } from '../../lib/forms'

interface ReviewInputs {
  rating: string
  comment: string
}

function CourseReview({ course }: { course: LearnerCourse }) {
  const [submitted, setSubmitted] = useState(false)
  const { register, watch, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<ReviewInputs>()
  const stars = Number(watch('rating'))

  async function submit({ rating, comment }: ReviewInputs) {
    try {
      await addReview({ enrolmentId: course.enrolmentId, rating: Number(rating), comment: comment.trim() || undefined })
      setSubmitted(true)
    } catch (error) {
      if (!applyServerErrors(error, setError)) setError('root', { type: errorCode(error) ?? 'server', message: errorMessage(error) })
    }
  }

  if (submitted || errors.root?.type === 'ALREADY_REVIEWED') {
    return (
      <div role="status">
        <Empty
          icon={CheckCircle}
          title={submitted ? 'Thank you for your review' : 'You’ve already reviewed this course'}
          action={<Link to="/learner" className={buttonClass('secondary')}>Back to home</Link>}
        >
          Your feedback for {course.name} is on file.
        </Empty>
      </div>
    )
  }

  return (
    <Card>
      <form onSubmit={handleSubmit(submit)} noValidate className="space-y-6">
        {errors.root && <Alert tone="danger">{errors.root.message}</Alert>}
        <fieldset disabled={isSubmitting} aria-describedby={errors.rating ? 'rating-error' : undefined}>
          <legend className="w-full text-center text-[1.375rem] font-bold tracking-tight text-gray-950">How was your course?</legend>
          <p className="mt-1 text-center text-gray-600">{course.name}</p>
          <div className="mx-auto mt-4 grid max-w-72 grid-cols-5">
            {[1, 2, 3, 4, 5].map(value => (
              <label key={value} className="cursor-pointer">
                <input
                  className="peer sr-only"
                  type="radio"
                  value={value}
                  aria-invalid={!!errors.rating}
                  {...register('rating', { required: 'Choose a star rating.' })}
                />
                <span className="grid min-h-13 place-items-center rounded-lg peer-focus-visible:outline-2 peer-focus-visible:outline-brand-600">
                  <Star
                    className={`size-9 transition-transform hover:scale-110 ${stars >= value ? 'text-amber-500' : 'text-gray-400'}`}
                    weight={stars >= value ? 'fill' : 'regular'}
                    aria-hidden
                  />
                  <span className="sr-only">{value} {value === 1 ? 'star' : 'stars'}</span>
                </span>
              </label>
            ))}
          </div>
          {errors.rating ? (
            <p className="mt-1 text-center text-sm text-red-700" id="rating-error" role="alert">{errors.rating.message}</p>
          ) : (
            <p aria-live="polite" className="mt-1 text-center text-sm font-semibold text-gray-600">{stars ? `${stars} out of 5` : 'Select a star to rate your course'}</p>
          )}
        </fieldset>
        <TextAreaField label="Comment (optional)" rows={4} placeholder="What helped you learn? What could we improve?" error={errors.comment?.message} {...register('comment')} />
        <Button type="submit" block loading={isSubmitting}>Submit review</Button>
      </form>
    </Card>
  )
}

export default function ReviewPage() {
  const learnerId = useAuth().user?.learnerId
  const [params, setParams] = useSearchParams()
  const profile = useLoad(() => learnerId ? getLearner(learnerId) : Promise.resolve(null), [learnerId])
  // Passing completes an enrolment. A notification may refer to an older course.
  const completed = profile.data?.courses.filter(course => course.status === 'completed') ?? []
  const requested = params.get('enrolmentId')
  const course = requested === null ? completed[0] : completed.find(item => String(item.enrolmentId) === requested)

  return (
    <>
      <PageHeader title="Course review" />
      {profile.error ? (
        <Alert tone="danger" title="Couldn’t load your courses">
          <p>{profile.error}</p>
          <Button variant="secondary" onClick={profile.reload} className="mt-3">Try again</Button>
        </Alert>
      ) : profile.loading ? (
        <Skeleton className="h-80 rounded-2xl" />
      ) : !course ? (
        <Empty
          icon={Star}
          title="No review available"
          action={completed.length
            ? <Button variant="secondary" onClick={() => setParams({}, { replace: true })}>View completed courses</Button>
            : <Link className={buttonClass('secondary')} to="/learner/licence">View licence dates</Link>}
        >
          You can review a course once you pass its driving test.
        </Empty>
      ) : (
        <div className="animate-rise space-y-4">
          {completed.length > 1 && (
            <SelectField label="Completed course" value={course.enrolmentId} onChange={event => setParams({ enrolmentId: event.target.value }, { replace: true })}>
              {completed.map(item => <option key={item.enrolmentId} value={item.enrolmentId}>{item.name} · #{item.enrolmentId}</option>)}
            </SelectField>
          )}
          <CourseReview key={course.enrolmentId} course={course} />
        </div>
      )}
    </>
  )
}
