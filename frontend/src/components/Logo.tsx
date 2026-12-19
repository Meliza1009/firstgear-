/** The learner's "L" plate, then the name. */
export function Logo({ onDark = false, subtitle = false }: { onDark?: boolean; subtitle?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-[7px] bg-white shadow-[0_1px_2px_rgb(15_35_26/0.18)] ring-1 ring-gray-300" aria-hidden>
        <span className="translate-y-px font-display text-[22px] leading-none font-bold text-plate-red">L</span>
      </span>
      <span className="leading-none">
        <span className={`block font-display text-[1.3125rem] font-bold tracking-[-0.01em] ${onDark ? 'text-white' : 'text-gray-950'}`}>FirstGear</span>
        {subtitle && <span className={`mt-1 block text-[13px] font-medium ${onDark ? 'text-brand-100/80' : 'text-gray-600'}`}>Driving School, Pune</span>}
      </span>
    </span>
  )
}
