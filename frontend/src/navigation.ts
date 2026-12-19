import {
  CalendarBlank,
  Car,
  ChalkboardTeacher,
  ChartLineUp,
  ChatsCircle,
  DotsThreeCircle,
  Exam,
  House,
  GearSix,
  IdentificationCard,
  Receipt,
  SteeringWheel,
  UsersThree,
  Warning,
  type Icon,
} from '@phosphor-icons/react'
import type { Role } from './types'

export interface NavItem {
  to: string
  label: string
  icon: Icon
  end?: boolean
}

export const HOME: Record<Role, string> = {
  owner: '/owner',
  office: '/office',
  instructor: '/instructor',
  learner: '/learner',
  parent: '/parent',
}

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner',
  office: 'Office',
  instructor: 'Instructor',
  learner: 'Learner',
  parent: 'Parent',
}

const OFFICE_NAV: NavItem[] = [
  { to: '/office', label: 'Today', icon: CalendarBlank, end: true },
  { to: '/office/enquiries', label: 'Enquiries', icon: ChatsCircle },
  { to: '/office/learners', label: 'Learners', icon: UsersThree },
  { to: '/office/instructors', label: 'Instructors', icon: ChalkboardTeacher },
]

const OPERATIONS_NAV: NavItem[] = [
  { to: '/office/licences', label: 'Licences', icon: IdentificationCard },
  { to: '/office/fleet', label: 'Fleet', icon: Car },
  { to: '/office/billing', label: 'Bills', icon: Receipt },
]

const DASHBOARD: NavItem = { to: '/owner', label: 'Dashboard', icon: ChartLineUp, end: true }

const SETTINGS: NavItem = { to: '/owner/settings', label: 'Settings', icon: GearSix }

export const staffNav = (role: Role) => [
  { label: 'School', items: role === 'owner' ? [DASHBOARD, ...OFFICE_NAV] : OFFICE_NAV },
  { label: 'Operations', items: role === 'owner' ? [...OPERATIONS_NAV, SETTINGS] : OPERATIONS_NAV },
]

export const INSTRUCTOR_TABS: NavItem[] = [
  { to: '/instructor', label: 'My day', icon: CalendarBlank, end: true },
  { to: '/instructor/learners', label: 'Learners', icon: UsersThree },
  { to: '/instructor/breakdown', label: 'Breakdown', icon: Warning },
]

export const LEARNER_TABS: NavItem[] = [
  { to: '/learner', label: 'Home', icon: House, end: true },
  { to: '/learner/lessons', label: 'Lessons', icon: SteeringWheel },
  { to: '/learner/progress', label: 'Progress', icon: ChartLineUp },
  { to: '/learner/practice', label: 'Practice', icon: Exam },
  { to: '/learner/more', label: 'More', icon: DotsThreeCircle },
]

export const PARENT_TABS: NavItem[] = [{ to: '/parent', label: 'Progress', icon: ChartLineUp, end: true }]
