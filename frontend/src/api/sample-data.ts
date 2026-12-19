import type { User } from '../types'

export const SAMPLE_USERS: User[] = [
  { id: 1, email: 'owner@firstgear.demo', fullName: 'Demo Owner', role: 'owner', learnerId: null, instructorId: null },
  { id: 2, email: 'office@firstgear.demo', fullName: 'Demo Office', role: 'office', learnerId: null, instructorId: null },
  { id: 3, email: 'instructor@firstgear.demo', fullName: 'Demo Instructor', role: 'instructor', learnerId: null, instructorId: 1 },
  { id: 4, email: 'learner@firstgear.demo', fullName: 'Demo Learner', role: 'learner', learnerId: 1, instructorId: null },
  { id: 5, email: 'parent@firstgear.demo', fullName: 'Demo Parent', role: 'parent', learnerId: null, instructorId: null },
]
