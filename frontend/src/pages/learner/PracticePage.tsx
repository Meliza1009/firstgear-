import { ArrowLeft, ArrowRight, CheckCircle, ClockCounterClockwise, Exam, XCircle } from '@phosphor-icons/react'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { errorMessage } from '../../api/client'
import { getQuizQuestions, quizHistory, submitQuiz, type Question, type QuizAnswers, type QuizResult } from '../../api/training'
import { useAuth } from '../../auth/context'
import { Alert, Button, Card, PageHeader, Skeleton } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { formatDayTime } from '../../lib/format'
import { applyServerErrors } from '../../lib/forms'

const percent = (score: number, total: number) => Math.round(100 * score / total)
const topics: Record<string, string> = { road_signs: 'Road signs', traffic_rules: 'Traffic rules' }

function History({ learnerId }: { learnerId: number }) {
  const { data, loading, error, reload } = useLoad(() => quizHistory(learnerId), [learnerId])
  return (
    <Card>
      <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-gray-950">
        <ClockCounterClockwise size={22} className="text-brand-600" aria-hidden />
        Past scores
      </h2>
      {error ? (
        <Alert tone="danger">
          <p>{error}</p>
          <Button variant="secondary" className="mt-2" onClick={reload}>Try again</Button>
        </Alert>
      ) : loading ? <Skeleton className="h-16" /> : !data?.length ? (
        <p className="text-[15px] text-gray-600">Finish your first test to see your score here.</p>
      ) : (
        <ol className="divide-y divide-gray-100 tabular-nums">
          {data.map(({ id, score, total, submittedAt }) => (
            <li key={id} className="flex flex-wrap items-baseline gap-3 py-3 first:pt-0 last:pb-0">
              <time className="mr-auto text-sm text-gray-600" dateTime={submittedAt}>{formatDayTime(submittedAt)}</time>
              <span className="text-sm text-gray-700">{score} / {total}</span>
              <strong className="w-11 text-right text-brand-800">{percent(score, total)}%</strong>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}

function Review({ questions, result }: { questions: Question[]; result: QuizResult }) {
  return (
    <Card>
      <h2 className="text-lg font-bold text-gray-950">Answer review</h2>
      <ol className="divide-y divide-gray-200">
        {result.results.map(({ questionId, chosen, correctOption }, index) => {
          const question = questions.find(row => row.id === questionId)
          if (!question) return null
          const correct = chosen === correctOption
          return (
            <li key={questionId} className="py-4 last:pb-0">
              <p className="font-semibold text-gray-950">{index + 1}. {question.question}</p>
              <p className={`mt-2 flex items-start gap-1.5 text-sm ${correct ? 'text-emerald-800' : 'text-red-700'}`}>
                {correct ? <CheckCircle className="mt-0.5 size-4 shrink-0" weight="fill" aria-hidden /> : <XCircle className="mt-0.5 size-4 shrink-0" weight="fill" aria-hidden />}
                {correct ? 'Correct' : 'Incorrect'} · {question.options[chosen]}
              </p>
              {!correct && <p className="mt-1 pl-[1.375rem] text-sm text-gray-700">Correct answer · {question.options[correctOption]}</p>}
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

interface TestProps {
  learnerId: number
  questions: Question[]
  onFinish: (result: QuizResult) => void
}

function Test({ learnerId, questions, onFinish }: TestProps) {
  const [index, setIndex] = useState(0)
  const [error, setErrorMessage] = useState('')
  const { control, handleSubmit, setError, watch, formState: { errors, isSubmitting } } = useForm<QuizAnswers>({
    defaultValues: { answers: questions.map(q => ({ questionId: q.id, option: -1 })) },
  })
  const question = questions[index]
  const last = index + 1 === questions.length
  const name = `answers.${index}.option` as const
  const answered = watch(name) >= 0
  const fieldError = errors.answers?.[index]?.option?.message

  async function advance(input: QuizAnswers) {
    if (!answered) return
    if (!last) {
      setIndex(index + 1)
      return
    }
    setErrorMessage('')
    try {
      onFinish(await submitQuiz(learnerId, input))
    } catch (cause) {
      let first: number | undefined
      const applied = applyServerErrors(cause, setError, path => {
        const match = /^answers\.(\d+)\./.exec(path)
        if (!match) return path
        first ??= Number(match[1])
        return `answers.${match[1]}.option`
      })
      if (applied && first !== undefined && questions[first]) setIndex(first)
      else setErrorMessage(errorMessage(cause))
    }
  }

  return (
    <Card>
      <form noValidate onSubmit={handleSubmit(advance)}>
        {error && <Alert tone="danger" className="mb-4">{error}</Alert>}
        <div className="flex flex-wrap justify-between gap-2 text-sm font-semibold">
          <p className="text-brand-700">{topics[question.topic] ?? question.topic}</p>
          <p className="text-gray-600 tabular-nums">Question {index + 1} of {questions.length}</p>
        </div>
        <div aria-hidden className="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-100">
          <div className="h-full rounded-full bg-brand-600 transition-transform origin-left" style={{ transform: `scaleX(${(index + 1) / questions.length})` }} />
        </div>
        <fieldset key={question.id} className="my-6 min-w-0" disabled={isSubmitting}>
          <legend aria-live="polite" className="mb-4 text-xl leading-snug font-semibold text-gray-950">{question.question}</legend>
          <Controller
            name={name}
            control={control}
            rules={{ min: { value: 0, message: 'Choose one answer.' } }}
            render={({ field }) => (
              <div className="grid gap-2.5">
                {question.options.map((option, optionIndex) => (
                  <label
                    key={optionIndex}
                    className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl px-4 py-3 font-medium text-gray-800 ring-1 ring-gray-200 ring-inset transition-colors hover:bg-gray-50 has-checked:bg-brand-50 has-checked:text-brand-900 has-checked:ring-2 has-checked:ring-brand-600"
                  >
                    <input
                      className="size-[18px] shrink-0 accent-brand-600"
                      type="radio"
                      name={field.name}
                      value={optionIndex}
                      checked={field.value === optionIndex}
                      onChange={() => field.onChange(optionIndex)}
                      onBlur={field.onBlur}
                      ref={optionIndex === 0 ? field.ref : undefined}
                    />
                    {option}
                  </label>
                ))}
              </div>
            )}
          />
          {fieldError && <p role="alert" className="mt-2 text-sm text-red-700">{fieldError}</p>}
        </fieldset>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="secondary" disabled={!index || isSubmitting} onClick={() => setIndex(index - 1)}>
            <ArrowLeft aria-hidden /> Back
          </Button>
          <Button type="submit" disabled={!answered} loading={isSubmitting}>
            {last ? 'Submit test' : 'Next'} {!last && <ArrowRight aria-hidden />}
          </Button>
        </div>
      </form>
    </Card>
  )
}

function Practice({ learnerId }: { learnerId: number }) {
  const [questions, setQuestions] = useState<Question[]>([])
  const [result, setResult] = useState<QuizResult | null>(null)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState('')

  async function start() {
    setStarting(true)
    setError('')
    try {
      const next = await getQuizQuestions()
      if (!next.length) {
        setError('The school has no practice questions available yet. Try again later.')
        return
      }
      setQuestions(next)
      setResult(null)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setStarting(false)
    }
  }

  return (
    <div className="space-y-4 wrap-anywhere">
      {questions.length > 0 && !result ? (
        <Test learnerId={learnerId} questions={questions} onFinish={setResult} />
      ) : (
        <>
          <Card>
            {result ? (
              <div role="status" className="flex flex-wrap items-center gap-x-4">
                <p className="text-4xl font-bold tracking-tight text-brand-700 tabular-nums">{percent(result.score, result.total)}%</p>
                <p className="text-lg font-semibold text-gray-950">{result.score} of {result.total} correct</p>
              </div>
            ) : (
              <>
                <Exam className="mb-4 size-10 text-brand-600" weight="duotone" aria-hidden />
                <h2 className="text-xl font-bold text-gray-950">Road signs and traffic rules</h2>
                <p className="mt-1.5 text-[15px] text-gray-600">Choose one answer per question. You can go back and change an answer before you submit.</p>
              </>
            )}
            {error && <Alert tone="danger" className="mt-4">{error}</Alert>}
            <Button block className="mt-5" onClick={start} loading={starting}>
              {result ? 'Take another test' : 'Start test'} <ArrowRight aria-hidden />
            </Button>
          </Card>
          {result && <Review result={result} questions={questions} />}
          <History learnerId={learnerId} />
        </>
      )}
    </div>
  )
}

export default function PracticePage() {
  const learnerId = useAuth().user?.learnerId
  return (
    <>
      <PageHeader title="Practice test" />
      {learnerId ? <Practice key={learnerId} learnerId={learnerId} /> : <Alert tone="warning">Ask the school office to link your learner account.</Alert>}
    </>
  )
}
