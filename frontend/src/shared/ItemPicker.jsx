// frontend/src/shared/ItemPicker.jsx
// Search-and-select list used by the booking and inquiry forms.
// onSelect receives { id, label, price } (or null when cleared).
import { useState } from 'react'
import * as api from '../api.js'
import { useDebounced, useFetch } from '../hooks.js'
import { pkr } from '../format.js'

const KINDS = {
    'Service Vehicle': {            // any vehicle, any status (workshop)
    fetch: api.searchWorkshopVehicles,
    label: r => `${r.make} ${r.model} ${r.variant} (${r.color}, ${r.launchYear})`,
    price: () => null,
    sub: r => `${r.branch} · VIN ${r.vin} · ${r.status}`,
  },
  'Vehicle': {
    fetch: api.browseVehicles,
    label: r => `${r.make} ${r.model} ${r.variant} (${r.color}, ${r.launchYear})`,
    price: r => r.basePrice,
    sub: r => `${r.branch} · VIN ${r.vin}`,
  },
  'Accessory': {
    fetch: api.browseAccessories,
    label: r => r.name,
    price: r => r.price,
    sub: r => `${r.branch} · ${r.stock} in stock`,
  },
  'Spare Part': {
    fetch: api.browseSpareParts,
    label: r => `${r.name} (${r.model})`,
    price: r => r.price,
    sub: r => `${r.branch} · ${r.stock} in stock`,
  },
}

export default function ItemPicker({ kind, selected, onSelect, branchId = '' }) {
  const [q, setQ] = useState('')
  const dq = useDebounced(q)
  const cfg = KINDS[kind]
  const { data, loading, error } = useFetch(
    () => cfg.fetch({ search: dq, branchId, limit: 8, ...(kind === 'Vehicle' || kind === 'Service Vehicle' ? {} : { minStock: 1 }) }),
    [kind, dq, branchId]
  )
  const rows = data?.rows ?? []

  return (
    <div className="picker">
      {selected && (
        <div className="picker__selected">
          <span>Selected: <b>{selected.label}</b>{selected.price != null && <> · {pkr(selected.price)}</>}</span>
          <button type="button" className="btn-sm btn-ghost" onClick={() => onSelect(null)}>Clear</button>
        </div>
      )}
      <input placeholder={`Search ${kind.toLowerCase()}s…`} value={q} onChange={e => setQ(e.target.value)} />
      {error && <p className="notice notice--err">{error}</p>}
      <ul className="picker__list">
        {!error && rows.length === 0 && <li className="muted">{loading ? 'Loading…' : 'No matches.'}</li>}
        {rows.map(r => (
          <li key={r.id}>
            <button type="button" className={`picker__row ${selected?.id === r.id ? 'is-selected' : ''}`}
              onClick={() => onSelect({ id: r.id, label: cfg.label(r), price: cfg.price(r) })}>
              <span>{cfg.label(r)}</span>
             <span className="muted">{cfg.price(r) != null && <>{pkr(cfg.price(r))} · </>}{cfg.sub(r)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}