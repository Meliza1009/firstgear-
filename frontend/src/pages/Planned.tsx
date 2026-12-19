import { Signpost } from '@phosphor-icons/react'
import { PageHeader } from '../components/ui'

/** Stands in for a screen until its step in docs/roadmap is built. */
export function Planned({ code, title, step, summary }: { code: string; title: string; step: string; summary: string }) {
  return (
    <>
      <PageHeader title={title} />
      <section className="max-w-2xl animate-rise rounded-xl bg-white p-6 shadow-surface ring-1 ring-gray-200/80 sm:p-8">
        <span className="grid size-11 place-items-center rounded-xl bg-gray-100 text-gray-600 ring-1 ring-gray-200">
          <Signpost className="size-6" aria-hidden />
        </span>
        <h2 className="mt-4 font-display text-xl font-semibold text-gray-950">Not built yet</h2>
        <p className="mt-1.5 text-[15px] leading-relaxed text-gray-700">{summary}</p>
        <p className="mt-5 text-sm text-gray-500">
          Screen {code}, roadmap step {step}
        </p>
      </section>
    </>
  )
}
