import { puneDate, schoolNow } from '../lib/format'
import type { LearnerSummary, Lesson } from '../types'
import { api, SampleError } from './client'
import { sampleSkills, type Completion } from './instructor'
import { sampleCounts } from './learners'
import { orSample, samplePause } from './sample'
import { demoAccounts, demoEnrolments, learners, lessons, newId, SAMPLE_USERS, settings } from './sample-data'

export interface Progress {
  lessons: { entitled: number; counted: number; left: number }
  skills: { skillId: number; name: string; latestRating: number | null; ratedOn: string | null; timesPractised: number }[]
  notes: { date: string; instructorName: string; note: string }[]
}

type LinkedLearner = Pick<LearnerSummary, 'id' | 'fullName' | 'learnerCode'> & { paysForCourse: boolean }

export function getLinkedLearners(parentId: number): Promise<LinkedLearner[]> {
  return orSample(
    async () => (await api.get<LinkedLearner[]>('/parent/learners')).data,
    () => {
      const account = demoAccounts.find(row => row.user.id === parentId && row.user.role === 'parent')
      const seeded = SAMPLE_USERS.some(user => user.role === 'parent' && user.id === parentId)
      const linked = account?.linkedLearnerIds ?? (seeded ? [1] : [])
      const paying = account?.payingLearnerIds ?? (seeded ? [1] : [])
      return learners.filter(row => linked.includes(row.id)).map(({ id, fullName, learnerCode }) => ({
        id, fullName, learnerCode, paysForCourse: paying.includes(id),
      }))
    },
  )
}

function demoProgress(learnerId: number): Progress {
  const courses = demoEnrolments.filter(row => row.learnerId === learnerId)
  const totals = courses.map(sampleCounts).reduce((total, counts) => ({
    entitled: total.entitled + counts.entitled,
    counted: total.counted + counts.counted,
    left: total.left + counts.left,
  }), { entitled: 0, counted: 0, left: 0 })

  const completed: (Lesson & Partial<Completion>)[] = lessons
    .filter(row => row.learnerId === learnerId && row.status === 'completed')
    .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt) || b.id - a.id)
    .map(row => row.id === 1 && row.learnerId === 1 ? {
      ...row, ratings: [{ skillId: 1, rating: 3 }, { skillId: 2, rating: 1 }],
      note: 'Smooth steering through bends. Practise lining up the car before reversing into a bay.',
    } : row)
  const skills: Progress['skills'] = []
  for (const [vehicleType, list] of Object.entries(sampleSkills)) {
    for (const { id, name } of list) {
      const ratings = completed.flatMap(lesson =>
        lesson.ratings?.filter(row => row.skillId === id).map(row => ({ rating: row.rating, date: puneDate(lesson.startsAt) })) ?? [],
      )
      if (ratings.length || courses.some(course => course.vehicleType === vehicleType)) {
        skills.push({
          skillId: id, name, latestRating: ratings[0]?.rating ?? null,
          ratedOn: ratings[0]?.date ?? null, timesPractised: ratings.length,
        })
      }
    }
  }
  const notes = completed.flatMap(lesson => lesson.note ? [{
    date: puneDate(lesson.startsAt), instructorName: lesson.instructorName, note: lesson.note,
  }] : [])
  return { lessons: totals, skills, notes }
}

export function getProgress(learnerId: number): Promise<Progress> {
  return orSample(
    async () => (await api.get<Progress>(`/learners/${learnerId}/progress`)).data,
    () => demoProgress(learnerId),
  )
}

export interface Question {
  id: number
  topic: string
  question: string
  options: string[]
}

export interface Attempt {
  id: number
  learnerId: number
  score: number
  total: number
  submittedAt: string
}

export interface QuizResult {
  score: number
  total: number
  results: { questionId: number; chosen: number; correctOption: number }[]
}

export interface QuizAnswers {
  answers: { questionId: number; option: number }[]
}

// Self-contained practice set for demo accounts only. The API grades real attempts.
const demoQuestions: (Question & { answer: number })[] = [
  { id: 1, topic: 'Road signs', question: 'Which sign has eight sides?', options: ['Give way', 'Stop', 'No parking'], answer: 1 },
  { id: 2, topic: 'Road markings', question: 'Which markings identify a zebra crossing?', options: ['White stripes', 'A double yellow line', 'A yellow grid'], answer: 0 },
  { id: 3, topic: 'Vehicle controls', question: 'What does the speedometer show?', options: ['Engine temperature', 'Distance travelled', 'Current speed'], answer: 2 },
  { id: 4, topic: 'Road signs', question: 'What does a crossed-out horn symbol mean?', options: ['Sound the horn', 'No honking', 'Road closed'], answer: 1 },
  { id: 5, topic: 'Road signs', question: 'What does a fuel pump symbol indicate?', options: ['Petrol station', 'Parking area', 'Railway station'], answer: 0 },
  { id: 6, topic: 'Vehicle controls', question: 'Which control clears rain from the windscreen?', options: ['Headlights', 'Indicators', 'Wipers'], answer: 2 },
  { id: 7, topic: 'Road signs', question: 'Which symbol identifies a parking area?', options: ['P', 'H', 'U'], answer: 0 },
  { id: 8, topic: 'Road signs', question: 'What does a red circle with a horizontal white bar mean?', options: ['One-way street', 'No entry', 'Hospital'], answer: 1 },
  { id: 9, topic: 'Vehicle controls', question: 'What does an odometer measure?', options: ['Fuel level', 'Tyre pressure', 'Distance travelled'], answer: 2 },
  { id: 10, topic: 'Road signs', question: 'Which shape is used for a give way sign?', options: ['An upside-down triangle', 'An octagon', 'A square'], answer: 0 },
]
const demoAttempts: Attempt[] = []

export function getQuizQuestions(): Promise<Question[]> {
  return orSample(
    async () => (await api.get<Question[]>('/quiz/questions')).data,
    () => demoQuestions.slice(0, Number(settings.quiz_question_count)).map(({ id, topic, question, options }) => ({ id, topic, question, options })),
  )
}

export function submitQuiz(learnerId: number, input: QuizAnswers): Promise<QuizResult> {
  return orSample(
    async () => (await api.post<QuizResult>('/quiz-attempts', input)).data,
    async () => {
      await samplePause()
      const results = input.answers.map(({ questionId, option: chosen }) => {
        const question = demoQuestions.find(item => item.id === questionId)
        if (!question || !question.options[chosen]) throw new SampleError('INVALID_ANSWERS', 'Choose an answer for each question.')
        return { questionId, chosen, correctOption: question.answer }
      })
      const score = results.filter(row => row.chosen === row.correctOption).length
      const total = results.length
      demoAttempts.unshift({ id: newId(), learnerId, score, total, submittedAt: schoolNow().toISOString() })
      return { score, total, results }
    },
  )
}

export function quizHistory(learnerId: number): Promise<Attempt[]> {
  return orSample(
    async () => (await api.get<Attempt[]>('/quiz-attempts', { params: { learnerId } })).data,
    () => demoAttempts.filter(row => row.learnerId === learnerId),
  )
}
