import { Wrench } from '@phosphor-icons/react'
import { Empty, PageHeader } from '../components/ui'

/** Stands in for a screen until its step in docs/roadmap/FRONTEND.md is built. */
export function Planned({ code, title, step }: { code: string; title: string; step: string }) {
  return (
    <>
      <PageHeader title={title} />
      <Empty icon={Wrench} title="This screen is not built yet">
        Screen {code}, step {step} of the frontend roadmap.
      </Empty>
    </>
  )
}
