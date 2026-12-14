import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface Column<T> {
  key: string
  header: string
  cell: (row: T) => ReactNode
  className?: string
  /** Hide this column in the stacked mobile card. */
  hideOnMobile?: boolean
}

/**
 * The one table used by every dashboard. Above 768px it is a table; below, each row becomes a
 * stacked card. Callers decide loading and empty states with the `loading` and `empty` slots.
 */
export function ResponsiveTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  empty,
  caption,
}: {
  columns: Column<T>[]
  rows: T[] | undefined
  rowKey: (row: T) => string
  loading?: ReactNode
  empty?: ReactNode
  caption?: string
}) {
  if (rows === undefined) return <>{loading}</>
  if (rows.length === 0) return <>{empty}</>

  return (
    <>
      <div className="hidden overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface md:block">
        <table className="w-full text-left text-[13.5px]">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="bg-surface-muted text-xs leading-4 text-muted-foreground">
            <tr>
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cn('border-b border-border px-3 py-[9px] font-medium whitespace-nowrap', c.className)}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-divider">
            {rows.map((row) => (
              <tr key={rowKey(row)} className="hover:bg-surface-muted">
                {columns.map((c) => (
                  <td key={c.key} className={cn('h-12 px-3 py-2.5 align-middle', c.className)}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-col gap-3 md:hidden" aria-label={caption}>
        {rows.map((row) => (
          <li key={rowKey(row)} className="rounded-[var(--radius-card)] border border-border bg-surface p-4">
            <dl className="grid gap-2">
              {columns
                .filter((c) => !c.hideOnMobile)
                .map((c) => (
                  <div key={c.key} className="flex items-start justify-between gap-4">
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">{c.header}</dt>
                    <dd className="text-right text-sm">{c.cell(row)}</dd>
                  </div>
                ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  )
}
