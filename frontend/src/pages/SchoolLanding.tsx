import {
  ArrowUp, ArrowUpRight, CalendarBlank, CaretDoubleDown, CarProfile, Check, FlagCheckered, IdentificationCard,
  List, MapPin, Minus, Moped, PhoneCall, Plus, SteeringWheel, Student, X,
} from '@phosphor-icons/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import drive from '../assets/pune-drive.webp'
import yard from '../assets/practice-yard.webp'
import { Logo } from '../components/Logo'
import './school-landing.css'

const sections = [
  { id: 'home', label: 'Home' },
  { id: 'courses', label: 'Courses' },
  { id: 'how-it-works', label: 'How it works' },
  { id: 'faq', label: 'FAQs' },
]

function focusLogin() {
  // Let the anchor bring the form into view, then hand focus to the first field.
  requestAnimationFrame(() => document.querySelector<HTMLInputElement>('#sign-in input')?.focus({ preventScroll: true }))
}

function SchoolHeader() {
  const [active, setActive] = useState('home')
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const header = useRef<HTMLElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const targets = sections.map(({ id }) => document.getElementById(id)!)
    function update() {
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
      const current = targets.findLast(section => section.getBoundingClientRect().top <= window.innerHeight * 0.32)
      setActive(atEnd ? 'faq' : current?.id ?? 'home')
      setScrolled(window.scrollY > 24)
    }
    // A bookmarked section may not exist until the session check has completed.
    const target = document.getElementById(window.location.hash.slice(1))
    if (target) target.scrollIntoView({ behavior: 'instant' })
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    function outside(event: Event) {
      if (!header.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        toggle.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [menuOpen])

  return (
    <header ref={header} data-solid={scrolled || menuOpen} className="school-header">
      <div className="school-width flex h-full items-center justify-between">
        <a href="#home" className="rounded-md" onClick={() => setMenuOpen(false)} aria-label="FirstGear home">
          <Logo large />
        </a>
        <a href="#sign-in" onClick={() => {
          setMenuOpen(false)
          focusLogin()
        }} className="school-login-link">
          Sign in <ArrowUpRight size={17} weight="bold" aria-hidden />
        </a>
        <button
          ref={toggle}
          type="button"
          className="school-menu-toggle"
          aria-expanded={menuOpen}
          aria-controls="school-links"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? <X size={23} aria-hidden /> : <List size={25} aria-hidden />}
        </button>
        <nav aria-label="School" className="school-links" data-open={menuOpen} id="school-links">
          {sections.map(({ id, label }) => (
            <a key={id} href={`#${id}`} onClick={() => setMenuOpen(false)} aria-current={active === id ? 'location' : undefined}>
              {label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  )
}

const courses = [
  {
    name: 'Car Learner', icon: CarProfile, duration: '20 lessons · 45 min each',
    text: 'Practise steering, reverse parking and hill starts on the road and in four simulator sessions.',
    extras: ['Home pick-up available', 'Theory classes'],
  },
  {
    name: 'Car + Licence', icon: IdentificationCard, duration: '20 lessons · 45 min each',
    text: 'Get the full car course, including four simulator sessions, plus help with licence paperwork and your driving test.',
    extras: ['Home pick-up available', 'Licence assistance'],
  },
  {
    name: 'Two-Wheeler', icon: Moped, duration: '10 lessons · 30 min each',
    text: 'Learn to balance, brake and turn on a scooter. A road signs class helps you recognise what to look for in traffic.',
    extras: ['Scooter training', 'Road signs class'],
  },
  {
    name: 'Refresher', icon: SteeringWheel, duration: '60 min per lesson',
    text: 'Already have a licence? Pick a car or scooter and choose how many lessons you need to practise specific skills.',
    extras: ['Flexible lesson count', 'For licence holders'],
  },
]

function CourseGuide() {
  const [open, setOpen] = useState(0)
  return (
    <section id="courses" aria-labelledby="courses-title" className="school-width school-section school-courses">
      <div className="course-heading">
        <p className="school-kicker">Our courses</p>
        <h2 id="courses-title" className="school-title">Find your course.</h2>
      </div>
      <img className="course-art" src={yard} width="1448" height="1086" loading="lazy" alt="A training scooter and learner car on the practice track" />
      <div className="course-list">
        {courses.map(({ icon: Icon, name, duration, text, extras }, index) => {
          const selected = open === index
          return (
            <div className="school-course" key={name} data-open={selected}>
              <h3>
                <button
                  type="button"
                  aria-expanded={selected}
                  aria-controls={`course-${index}`}
                  onClick={() => setOpen(selected ? -1 : index)}
                  className="flex w-full items-center gap-3 text-left sm:gap-4"
                >
                  <Icon size={27} weight="duotone" aria-hidden />
                  <span className="flex-1 text-lg leading-tight font-semibold tracking-tight sm:text-[1.375rem]">{name}</span>
                  <span className="course-duration">{duration}</span>
                  {selected ? <Minus weight="bold" size={18} aria-hidden /> : <Plus size={18} aria-hidden />}
                </button>
              </h3>
              <div id={`course-${index}`} className="course-details" aria-hidden={!selected}>
                <div className="overflow-hidden">
                  <div className="course-description">
                    <p className="course-duration-mobile">{duration}</p>
                    <p>{text}</p>
                    <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
                      {extras.map(extra => (
                        <li key={extra} className="flex items-center gap-1.5 text-sm font-medium text-gray-800">
                          <Check className="text-brand-600" size={16} weight="bold" aria-hidden />{extra}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

const steps = [
  { icon: PhoneCall, name: 'Talk to the office', text: 'Call or visit the school to choose a course and ask about a trial lesson.' },
  { icon: Student, name: 'Get your login', text: 'Enrol at the office, then sign in to upload your documents and sign your form.' },
  { icon: CalendarBlank, name: 'Book a lesson', text: 'Pick an available day and time. Each booking shows your instructor and vehicle.' },
  { icon: FlagCheckered, name: 'Check your progress', text: 'Read your instructor’s notes, see your skill ratings and practise for the theory test.' },
]

function GettingStarted() {
  return (
    <section id="how-it-works" aria-labelledby="steps-title" className="school-steps">
      <div className="school-width school-section">
        <p className="school-kicker">How it works</p>
        <h2 id="steps-title" className="school-title">Getting started.</h2>
        <ol className="school-stops">
          {steps.map(({ icon: Icon, name, text }, index) => (
            <li key={name}>
              <div className="school-stop-icon"><Icon size={30} weight="duotone" aria-hidden /></div>
              <div>
                <p className="school-step-number" aria-hidden>0{index + 1}</p>
                <h3 className="text-[1.375rem] leading-tight font-bold text-gray-950 sm:text-2xl">{name}</h3>
                <p className="mt-2 max-w-sm leading-relaxed text-gray-600">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

const questions = [
  ['How do I get a FirstGear account?', 'The school office creates your login when you enrol. Use the email and temporary password they give you, then open My account to change your password.'],
  ['Can I try a lesson before enrolling?', 'Yes. Ask the office to book a trial when you enquire. A car trial lasts 45 minutes and a scooter trial lasts 30 minutes.'],
  ['Can I reschedule a lesson?', 'Open Lessons, select your booking and choose Move to see other times. If it’s too late to move it, contact the office. Late cancellations may count towards your course.'],
  ['What can a parent see?', 'A linked parent can see lesson progress, skill ratings and instructor notes. A parent paying for the course can also see bills and payments.'],
  ['What if I forget my password?', 'Learners and parents can ask the school office for a temporary password. Staff can ask the owner. After signing in, choose a new password under My account.'],
]

function Help() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="school-width school-section school-faq">
      <div>
        <p className="school-kicker">FAQs</p>
        <h2 className="school-title" id="faq-title">Common questions.</h2>
      </div>
      <div className="school-questions">
        {questions.map(([question, answer]) => (
          <details key={question} name="school-questions">
            <summary>
              {question}
              <Plus size={20} aria-hidden />
            </summary>
            <p className="max-w-prose pr-6 pb-6 leading-relaxed text-gray-600">{answer}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

export default function SchoolLanding({ children }: { children: ReactNode }) {
  return (
    <div className="school-landing">
      <SchoolHeader />
      <main>
        <section className="school-hero" id="home" aria-labelledby="school-headline">
          <img src={drive} alt="" width="1774" height="887" className="school-panorama" fetchPriority="high" />
          <div className="school-width school-intro">
            <div className="school-copy">
              <p className="inline-flex items-center gap-1.5 font-semibold text-gray-800">
                <MapPin size={19} weight="fill" aria-hidden className="text-brand-600" />
                Pune, India
              </p>
              <h1 id="school-headline">
                From first lesson<br />
                <span>to licence.</span>
              </h1>
              <a href="#courses" className="explore-link">
                Scroll down<span className="sr-only"> to explore courses</span>
                <CaretDoubleDown size={21} weight="bold" aria-hidden />
              </a>
            </div>
            <section aria-labelledby="login-heading" tabIndex={-1} id="sign-in" className="school-login">
              {children}
            </section>
          </div>
        </section>
        <CourseGuide />
        <GettingStarted />
        <Help />
      </main>
      <footer className="border-t border-gray-200">
        <div className="school-width flex flex-wrap items-center justify-between gap-5 py-8">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Logo />
            <span className="text-sm font-medium text-gray-600">Driving School · Pune, India</span>
          </div>
          <a className="inline-flex min-h-11 items-center gap-2 font-semibold text-brand-700 hover:text-brand-900" href="#sign-in" onClick={focusLogin}>
            Back to sign in <ArrowUp weight="bold" aria-hidden />
          </a>
        </div>
      </footer>
    </div>
  )
}
