/** Outlined lettering keeps the lockup consistent before the page fonts load. */
export function Logo({ large = false }: { large?: boolean }) {
  return <img src="/firstgear.svg" alt="FirstGear" width="204" height="42" className={`h-auto shrink-0 ${large ? 'w-44 max-[350px]:w-38' : 'w-36 max-[400px]:w-30 max-[350px]:w-24'}`} />
}
