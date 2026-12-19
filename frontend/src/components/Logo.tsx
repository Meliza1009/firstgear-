/** The learner's "L" plate next to the name. */
export function Logo({ onDark = false }: { onDark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="grid size-8 place-items-center rounded-md bg-white text-lg leading-none font-black text-red-600 ring-1 ring-slate-300" aria-hidden>
        L
      </span>
      <span className={`text-lg font-semibold tracking-tight ${onDark ? 'text-white' : 'text-slate-900'}`}>FirstGear</span>
    </span>
  )
}
