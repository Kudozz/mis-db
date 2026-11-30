// frontend/src/shared/CustomerPicker.jsx
// Search-and-select a customer (staff only). onSelect receives { id, label } or null.
import { useState } from 'react'
import * as api from '../api.js'
import { useDebounced, useFetch } from '../hooks.js'

export default function CustomerPicker({ selected, onSelect }) {
  const [q, setQ] = useState('')
  const dq = useDebounced(q)
  const { data, loading, error } = useFetch(() => api.getCustomers({ q: dq, limit: 8 }), [dq])
  const rows = data ?? []

  return (
    <div className="picker">
      {selected && (
        <div className="picker__selected">
          <span>Customer: <b>{selected.label}</b></span>
          <button type="button" className="btn-sm btn-ghost" onClick={() => onSelect(null)}>Clear</button>
        </div>
      )}
      <input placeholder="Search customers by name…" value={q} onChange={e => setQ(e.target.value)} />
      {error && <p className="notice notice--err">{error}</p>}
      <ul className="picker__list">
        {!error && rows.length === 0 && <li className="muted">{loading ? 'Loading…' : 'No matches.'}</li>}
        {rows.map(c => (
          <li key={c.id}>
            <button type="button" className={`picker__row ${selected?.id === c.id ? 'is-selected' : ''}`}
              onClick={() => onSelect({ id: c.id, label: c.name })}>
              <span>{c.name}</span><span className="muted">#{c.id} · {c.phone}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}