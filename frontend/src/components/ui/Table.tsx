import type { ComponentProps, ReactNode } from 'react'

export function Table({ children, caption }: { children: ReactNode; caption?: string }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full border-collapse text-left text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        {children}
      </table>
    </div>
  )
}

export function Th({ className = '', ...props }: ComponentProps<'th'>) {
  return <th scope="col" className={`border-b border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold tracking-wide text-slate-600 uppercase ${className}`} {...props} />
}

export function Td({ className = '', ...props }: ComponentProps<'td'>) {
  return <td className={`border-b border-slate-100 px-3 py-3 align-top text-slate-800 ${className}`} {...props} />
}
