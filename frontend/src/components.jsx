// frontend\src\components.jsx
import { useState, useEffect } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'

// Re-fetches every few seconds (near real-time)
export function usePoll(fn, ms = 4000) {
  const [data, setData] = useState([])
  useEffect(() => {
    const load = () => fn().then(d => setData(d || [])).catch(console.error)
    load()
    const t = setInterval(load, ms)
    return () => clearInterval(t)
  }, [])
  return data
}

export const Card = ({ title, children, className = '' }) => (
  <div className={`card ${className}`}>
    {title && <h2>{title}</h2>}
    {children}
  </div>
);

// cols: ['id','name']; actions: row => JSX; low: row => true to highlight
export function Table({ cols, rows, actions, low }) {
  return (
    <table>
      <thead><tr>{cols.map(c => <th key={c}>{c}</th>)}{actions && <th />}</tr></thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className={low && low(r) ? 'low' : ''}>
            {cols.map(c => <td key={c}>{String(r[c])}</td>)}
            {actions && <td>{actions(r)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// fields: [{ name, options? }] -> select if options, else input
export function Form({ fields, onSubmit, label = 'Submit' }) {
  const [v, setV] = useState({})
  const submit = e => { e.preventDefault(); onSubmit(v); setV({}) }
  return (
    <form className="row" onSubmit={submit}>
      {fields.map(f => f.options ? (
        <select key={f.name} required value={v[f.name] || ''} onChange={e => setV({ ...v, [f.name]: e.target.value })}>
          <option value="">{f.name}</option>
          {f.options.map(o => <option key={o}>{o}</option>)}
        </select>
      ) : (
        <input key={f.name} required placeholder={f.name} type={f.type || 'text'} value={v[f.name] || ''} onChange={e => setV({ ...v, [f.name]: e.target.value })} />
      ))}
      <button>{label}</button>
    </form>
  )
}

export const Status = ({ value, options, onChange }) => (
  <select value={value} onChange={e => onChange(e.target.value)}>{options.map(o => <option key={o}>{o}</option>)}</select>
)

// data: [{ name, value }]
export const Chart = ({ data }) => (
  <ResponsiveContainer width="100%" height={200}>
    <BarChart data={data}>
      <XAxis dataKey="name" stroke="#8aa4c8" /><YAxis stroke="#8aa4c8" allowDecimals={false} />
      <Tooltip contentStyle={{ background: '#10233f', border: '1px solid #1c3a63' }} />
      <Bar dataKey="value" fill="#14b8a6" />
    </BarChart>
  </ResponsiveContainer>
)

// counts rows by a key -> chart data
export const countBy = (rows, key) => {
  const m = {}
  rows.forEach(r => { m[r[key]] = (m[r[key]] || 0) + 1 })
  return Object.entries(m).map(([name, value]) => ({ name, value }))
}
