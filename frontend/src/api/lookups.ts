import type { Course } from '../types'
import { api } from './client'
import { orSample } from './sample'
import * as data from './sample-data'

export const getCourses = () => orSample(async () => (await api.get<Course[]>('/courses')).data, () => data.courses)

export const getSettings = () => orSample(async () => (await api.get<Record<string, unknown>>('/settings')).data, () => data.settings)
