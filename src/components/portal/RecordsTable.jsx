import { Children, cloneElement } from 'react'
import '../admin/AdminRecords.css'

export default function RecordsTable({ head, children }) {
  return (
    <div className="admin-records bg-surface">
      <table className="w-full border-collapse [&_td]:py-3 text-left text-sm tabular-nums [&_td]:px-3 [&_tr:hover]:bg-paper/60">
        <thead><tr className="border-b border-line bg-paper text-xs text-ink-muted">{head.map((h) => <th scope="col" key={h} className="px-3 py-3 font-bold">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">
          {Children.map(children, row => cloneElement(row, {}, Children.map(row.props.children,
            (cell, index) => cloneElement(cell, { 'data-label': head[index] }))))}
        </tbody>
      </table>
    </div>
  )
}
