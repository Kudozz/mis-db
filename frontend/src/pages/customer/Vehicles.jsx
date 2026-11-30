// frontend/src/pages/customer/Vehicles.jsx
import { useNavigate } from 'react-router-dom'
import * as api from '../../api.js'
import { useFetch, useCatalog } from '../../hooks.js'
import { PageHeader, Filters, TextField, Select, Pagination, Badge, State } from '../../shared/ui.jsx'
import { pkr } from '../../format.js'

const INITIAL = { 
    search: '', branchId: '', make: '', model: '', variant: '', color: '', vehicleType: '', minPrice: '', maxPrice: '', sort: 'newest' 
}

const SORTS = [
  { value: 'newest', label: 'Newest first' }, { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' }, { value: 'name', label: 'Name A–Z' },
]

const uniq = a => [...new Set(a)].sort()

export default function Vehicles() {
  const nav = useNavigate()
  const opts = useFetch(api.getVehicleFilters, []).data
  const { f, set, reset, page, setPage, limit, data, loading, error } =
    useCatalog(api.browseVehicles, INITIAL, { limit: 12, pollMs: 20000 })   // polls: near real-time availability

  const combos = opts?.combos ?? []
  const models = uniq(combos.filter(c => !f.make || c.make === f.make).map(c => c.model))
  const variants = uniq(combos.filter(c => (!f.make || c.make === f.make) && (!f.model || c.model === f.model)).map(c => c.variant))
  const rows = data?.rows ?? []

  const book = v => nav(`/bookings?${new URLSearchParams({ type: 'Vehicle', itemId: v.id, price: v.basePrice, label: `${v.make} ${v.model} ${v.variant}` })}`)
  const enquire = v => nav(`/inquiries?${new URLSearchParams({ vehicleId: v.id, branchId: v.branchId, label: `${v.make} ${v.model} ${v.variant}` })}`)

  return (
    <>
      <PageHeader title="Browse Vehicles" subtitle="Cars currently available at our branches" />

      <Filters onReset={reset}>
        <TextField label="Search" placeholder="e.g. toyota corolla white" value={f.search} onChange={v => set({ search: v })} />
        <Select label="Branch" value={f.branchId} onChange={v => set({ branchId: v })}
          options={(opts?.branches ?? []).map(b => ({ value: b.id, label: b.name }))} />
        <Select label="Make" value={f.make} onChange={v => set({ make: v, model: '', variant: '' })} options={uniq(combos.map(c => c.make))} />
        <Select label="Model" value={f.model} onChange={v => set({ model: v, variant: '' })} options={models} />
        <Select label="Variant" value={f.variant} onChange={v => set({ variant: v })} options={variants} />
        <Select label="Color" value={f.color} onChange={v => set({ color: v })} options={opts?.colors ?? []} />
        <Select label="Type" value={f.vehicleType} onChange={v => set({ vehicleType: v })} options={opts?.types ?? []} />
        <TextField label="Min price (PKR)" type="number" min="0" value={f.minPrice} onChange={v => set({ minPrice: v })} />
        <TextField label="Max price (PKR)" type="number" min="0" value={f.maxPrice} onChange={v => set({ maxPrice: v })} />
      </Filters>

      <div className="results-head">
        <span className="muted">{data ? `${data.total} vehicles` : ''}</span>
        <Select label="Sort by" value={f.sort} onChange={v => set({ sort: v })} options={SORTS} placeholder={null} />
      </div>

      <State loading={loading} error={error} isEmpty={rows.length === 0} emptyText="No vehicles match these filters.">
        <div className="items-grid">
          {rows.map(v => (
            <div className="item-card" key={v.id}>
              <div className="item-card__top"><Badge value={v.vehicleType} /><span className="muted">{v.launchYear}</span></div>
              <h3>{v.make} {v.model}</h3>
              <p className="muted">{v.variant}</p>
              <dl className="specs">
                <dt>Color</dt><dd>{v.color}</dd>
                <dt>Branch</dt><dd>{v.branch}</dd>
                <dt>VIN</dt><dd>{v.vin}</dd>
              </dl>
              <div className="item-card__foot">
                <strong>{pkr(v.basePrice)}</strong>
                <div className="item-card__actions">
                  <button type="button" className="btn-sm btn-ghost" onClick={() => enquire(v)}>Enquire</button>
                  <button type="button" className="btn-sm" onClick={() => book(v)}>Book</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </State>
      <Pagination page={page} total={data?.total} limit={limit} onChange={setPage} />
    </>
  )
}