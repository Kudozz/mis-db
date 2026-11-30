// frontend/src/pages/customer/Accessories.jsx
import { useNavigate } from 'react-router-dom'
import * as api from '../../api.js'
import { useFetch, useCatalog } from '../../hooks.js'
import { PageHeader, Filters, TextField, Select, Pagination, Badge, State } from '../../shared/ui.jsx'
import { pkr } from '../../format.js'

const INITIAL = { search: '', branchId: '', type: '', color: '', minPrice: '', maxPrice: '', minStock: '', sort: 'name' }
const SORTS = [
  { value: 'name', label: 'Name A–Z' }, { value: 'price_asc', label: 'Price: low to high' }, { value: 'price_desc', label: 'Price: high to low' },
]

export default function Accessories() {
  const nav = useNavigate()
  const opts = useFetch(api.getAccessoryFilters, []).data
  const { f, set, reset, page, setPage, limit, data, loading, error } =
    useCatalog(api.browseAccessories, INITIAL, { limit: 12, pollMs: 20000 })
  const rows = data?.rows ?? []

  const order = a => nav(`/bookings?${new URLSearchParams({ type: 'Accessory', itemId: a.id, price: a.price, label: a.name })}`)

  return (
    <>
      <PageHeader title="Browse Accessories" subtitle="Floor mats, alloy rims and dash cams" />

      <Filters onReset={reset}>
        <TextField label="Search" placeholder="e.g. dashcam 4K" value={f.search} onChange={v => set({ search: v })} />
        <Select label="Branch" value={f.branchId} onChange={v => set({ branchId: v })}
          options={(opts?.branches ?? []).map(b => ({ value: b.id, label: b.name }))} />
        <Select label="Type" value={f.type} onChange={v => set({ type: v })} options={opts?.types ?? []} />
        <Select label="Color" value={f.color} onChange={v => set({ color: v })} options={opts?.colors ?? []} />
        <TextField label="Min price (PKR)" type="number" min="0" value={f.minPrice} onChange={v => set({ minPrice: v })} />
        <TextField label="Max price (PKR)" type="number" min="0" value={f.maxPrice} onChange={v => set({ maxPrice: v })} />
        <label className="field--check">
          <input type="checkbox" checked={f.minStock === '1'} onChange={e => set({ minStock: e.target.checked ? '1' : '' })} />
          <span>In stock only</span>
        </label>
      </Filters>

      <div className="results-head">
        <span className="muted">{data ? `${data.total} accessories` : ''}</span>
        <Select label="Sort by" value={f.sort} onChange={v => set({ sort: v })} options={SORTS} placeholder={null} />
      </div>

      <State loading={loading} error={error} isEmpty={rows.length === 0} emptyText="No accessories match these filters.">
        <div className="items-grid">
          {rows.map(a => (
            <div className="item-card" key={a.id}>
              <div className="item-card__top"><Badge value={a.type} /><span className={a.stock < 10 ? 'low' : 'muted'}>{a.stock > 0 ? `${a.stock} in stock` : 'Out of stock'}</span></div>
              <h3>{a.name}</h3>
              <p className="muted">{a.description}</p>
              <dl className="specs">
                <dt>Color</dt><dd>{a.color}</dd>
                <dt>Size</dt><dd>{a.dimensions}</dd>
                <dt>Branch</dt><dd>{a.branch}</dd>
              </dl>
              <div className="item-card__foot">
                <strong>{pkr(a.price)}</strong>
                <button type="button" className="btn-sm" disabled={a.stock < 1} onClick={() => order(a)}>Order</button>
              </div>
            </div>
          ))}
        </div>
      </State>
      <Pagination page={page} total={data?.total} limit={limit} onChange={setPage} />
    </>
  )
}