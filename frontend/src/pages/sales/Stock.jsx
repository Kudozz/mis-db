// frontend/src/pages/sales/Stock.jsx — vehicles at the consultant's branch (no cost / margin shown)
import { useNavigate } from 'react-router-dom'
import * as api from '../../api.js'
import { useFetch, useCatalog } from '../../hooks.js'
import { PageHeader, Filters, TextField, Select, Pagination, Badge, State } from '../../shared/ui.jsx'
import { pkr } from '../../format.js'

const INITIAL = { search: '', status: '', make: '', model: '', variant: '', color: '', vehicleType: '', minPrice: '', maxPrice: '', sort: 'newest' }
const SORTS = [
  { value: 'newest', label: 'Newest first' }, { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' }, { value: 'name', label: 'Name A–Z' },
]
const uniq = a => [...new Set(a)].sort()

export default function Stock() {
  const nav = useNavigate()
  const me = useFetch(api.getSalesProfile, []).data
  const opts = useFetch(api.getVehicleFilters, []).data
  const { f, set, reset, page, setPage, limit, data, loading, error } =
    useCatalog(api.getBranchVehicles, INITIAL, { limit: 15, pollMs: 15000 })     // near real-time stock
  const combos = opts?.combos ?? []
  const models = uniq(combos.filter(c => !f.make || c.make === f.make).map(c => c.model))
  const variants = uniq(combos.filter(c => (!f.make || c.make === f.make) && (!f.model || c.model === f.model)).map(c => c.variant))
  const rows = data?.rows ?? []

  const book = v => nav(`/bookings?${new URLSearchParams({ type: 'Vehicle', itemId: v.id, price: v.basePrice, label: `${v.make} ${v.model} ${v.variant}` })}`)

  return (
    <>
      <PageHeader title="Branch Stock" subtitle={me ? `Vehicles at ${me.branch}` : ''} />
      <Filters onReset={reset}>
        <TextField label="Search" placeholder="make, model, color, VIN…" value={f.search} onChange={v => set({ search: v })} />
        <Select label="Status" value={f.status} onChange={v => set({ status: v })} options={['Available', 'Reserved', 'Sold', 'Delivered']} />
        <Select label="Make" value={f.make} onChange={v => set({ make: v, model: '', variant: '' })} options={uniq(combos.map(c => c.make))} />
        <Select label="Model" value={f.model} onChange={v => set({ model: v, variant: '' })} options={models} />
        <Select label="Variant" value={f.variant} onChange={v => set({ variant: v })} options={variants} />
        <Select label="Color" value={f.color} onChange={v => set({ color: v })} options={opts?.colors ?? []} />
        <Select label="Type" value={f.vehicleType} onChange={v => set({ vehicleType: v })} options={['New', 'Used', 'Trade-In']} />
        <TextField label="Min price" type="number" min="0" value={f.minPrice} onChange={v => set({ minPrice: v })} />
        <TextField label="Max price" type="number" min="0" value={f.maxPrice} onChange={v => set({ maxPrice: v })} />
      </Filters>

      <div className="results-head">
        <span className="muted">{data ? `${data.total} vehicles` : ''}</span>
        <Select label="Sort by" value={f.sort} onChange={v => set({ sort: v })} options={SORTS} placeholder={null} />
      </div>

      <div className="card">
        <State loading={loading} error={error} isEmpty={rows.length === 0} emptyText="No vehicles match these filters.">
          <table>
            <thead><tr><th>VIN</th><th>Vehicle</th><th>Color</th><th>Year</th><th>Type</th><th>Price</th><th>Status</th><th /></tr></thead>
            <tbody>
              {rows.map(v => (
                <tr key={v.id}>
                  <td>{v.vin}</td><td>{v.make} {v.model}<br /><span className="muted">{v.variant}</span></td>
                  <td>{v.color}</td><td>{v.launchYear}</td><td>{v.vehicleType}</td><td>{pkr(v.basePrice)}</td>
                  <td><Badge value={v.status} /></td>
                  <td>{v.status === 'Available' && <button type="button" className="btn-sm" onClick={() => book(v)}>Book</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>
      <Pagination page={page} total={data?.total} limit={limit} onChange={setPage} />
    </>
  )
}