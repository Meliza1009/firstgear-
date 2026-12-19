import type { ComponentProps, ReactNode } from 'react'

export function Table({ children, caption }: { children: ReactNode; caption?: string }) {
  return (
    <div className="overflow-x-auto rounded-xl bg-white shadow-surface ring-1 ring-gray-200/80">
      <table className="w-full border-collapse text-left text-[15px]">
        {caption && <caption className="sr-only">{caption}</caption>}
        {children}
      </table>
    </div>
  )
}

export function Th({ className = '', ...props }: ComponentProps<'th'>) {
  return <th scope="col" className={`border-b border-gray-200 bg-gray-50 px-4 py-2.5 text-[13px] font-medium text-gray-600 ${className}`} {...props} />
}

export function Td({ className = '', ...props }: ComponentProps<'td'>) {
  return <td className={`border-b border-gray-100 px-4 py-3.5 align-top text-gray-800 tabular-nums ${className}`} {...props} />
}
