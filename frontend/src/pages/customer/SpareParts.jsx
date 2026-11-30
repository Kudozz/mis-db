// frontend/src/pages/customer/SpareParts.jsx
import { useNavigate } from 'react-router-dom'
import * as api from '../../api.js'
import { useFetch, useCatalog } from '../../hooks.js'
import { PageHeader, Filters, TextField, Select, Pagination, Badge, State } from '../../shared/ui.jsx'
import { pkr } from '../../format.js'

const INITIAL = { search: '', branchId: '', type: '', model: '', minPrice: '', maxPrice: '', minStock: '', sort: 'name' }
const SORTS = [
  { value: 'name', label: 'Name A–Z' }, { value: 'price_asc', label: 'Price: low to high' }, { value: 'price_desc', label: 'Price: high to low' },
]

export default function SpareParts() {
  const nav = useNavigate()
  const opts = useFetch(api.getSparePartFilters, []).data
  const { f, set, reset, page, setPage, limit, data, loading, error } =
    useCatalog(api.browseSpareParts, INITIAL, { limit: 12, pollMs: 20000 })
  const rows = data?.rows ?? []

  const order = p => nav(`/bookings?${new URLSearchParams({ type: 'Spare Part', itemId: p.id, price: p.price, label: `${p.name} (${p.model})` })}`)

  return (
    <>
      <PageHeader title="Browse Spare Parts" subtitle="Genuine parts available per branch" />

      <Filters onReset={reset}>
        <TextField label="Search" placeholder="e.g. brake pads" value={f.search} onChange={v => set({ search: v })} />
        <Select label="Branch" value={f.branchId} onChange={v => set({ branchId: v })}
          options={(opts?.branches ?? []).map(b => ({ value: b.id, label: b.name }))} />
        <Select label="Type" value={f.type} onChange={v => set({ type: v })} options={opts?.types ?? []} />
        <Select label="Fits model" value={f.model} onChange={v => set({ model: v })} options={opts?.models ?? []} />
        <TextField label="Min price (PKR)" type="number" min="0" value={f.minPrice} onChange={v => set({ minPrice: v })} />
        <TextField label="Max price (PKR)" type="number" min="0" value={f.maxPrice} onChange={v => set({ maxPrice: v })} />
        <label className="field--check">
          <input type="checkbox" checked={f.minStock === '1'} onChange={e => set({ minStock: e.target.checked ? '1' : '' })} />
          <span>In stock only</span>
        </label>
      </Filters>

      <div className="results-head">
        <span className="muted">{data ? `${data.total} parts` : ''}</span>
        <Select label="Sort by" value={f.sort} onChange={v => set({ sort: v })} options={SORTS} placeholder={null} />
      </div>

      <State loading={loading} error={error} isEmpty={rows.length === 0} emptyText="No parts match these filters.">
        <div className="items-grid">
          {rows.map(p => (
            <div className="item-card" key={p.id}>
              <div className="item-card__top"><Badge value={p.type} /><span className={p.stock < 5 ? 'low' : 'muted'}>{p.stock > 0 ? `${p.stock} in stock` : 'Out of stock'}</span></div>
              <h3>{p.name}</h3>
              <dl className="specs">
                <dt>Fits</dt><dd>{p.model}</dd>
                <dt>Branch</dt><dd>{p.branch}</dd>
              </dl>
              <div className="item-card__foot">
                <strong>{pkr(p.price)}</strong>
                <button type="button" className="btn-sm" disabled={p.stock < 1} onClick={() => order(p)}>Order</button>
              </div>
            </div>
          ))}
        </div>
      </State>
      <Pagination page={page} total={data?.total} limit={limit} onChange={setPage} />
    </>
  )
}