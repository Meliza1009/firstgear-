import { api, SampleError } from './client'
import { getCourses, getSettings } from './lookups'
import { orSample, samplePause } from './sample'
import { courses, demoAccounts, demoPasswords, settings } from './sample-data'

export interface Shift {
  start: string
  end: string
}

export async function loadSchoolSettings() {
  const [values, prices] = await Promise.all([getSettings(), getCourses()])
  return { values, prices }
}

export function updateSetting(key: string, value: string | number | Shift) {
  return orSample(
    async () => { await api.put(`/settings/${key}`, { value }) },
    async () => {
      await samplePause(80)
      settings[key] = value
    },
  )
}

export function updateCoursePrice(courseId: number, pricePaise: number) {
  return orSample(
    async () => { await api.patch(`/courses/${courseId}`, { pricePaise }) },
    async () => {
      await samplePause(80)
      const course = courses.find(item => item.id === courseId)
      if (!course) throw new SampleError('NOT_FOUND', 'Course not found.')
      course.pricePaise = pricePaise
    },
  )
}

export function changePassword(userId: number, currentPassword: string, newPassword: string) {
  return orSample(
    async () => { await api.post('/auth/change-password', { currentPassword, newPassword }) },
    async () => {
      await samplePause()
      const account = demoAccounts.find(record => record.user.id === userId)
      if ((account?.password ?? demoPasswords.get(userId) ?? 'sample') !== currentPassword) {
        throw new SampleError('BAD_CREDENTIALS', 'The current password is incorrect.')
      }
      if (account) account.password = newPassword
      else demoPasswords.set(userId, newPassword)
    },
  )
}
