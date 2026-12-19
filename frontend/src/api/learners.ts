import type { LearnerSummary } from '../types'
import { api } from './client'
import { orSample, samplePause } from './sample'
import * as data from './sample-data'

/** Matches name, phone or learner code. The server needs at least 2 characters. */
export function searchLearners(q: string): Promise<LearnerSummary[]> {
  return orSample(
    async () => (await api.get<LearnerSummary[]>('/learners', { params: { q } })).data,
    async () => {
      await samplePause(150)
      const needle = q.trim().toLowerCase()
      return data.learners.filter((l) => [l.fullName, l.phone, l.learnerCode].some((v) => v.toLowerCase().includes(needle))).slice(0, 20)
    },
  )
}
