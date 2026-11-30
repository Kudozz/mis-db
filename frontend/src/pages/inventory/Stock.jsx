// frontend/src/pages/inventory/Stock.jsx — vehicles, spare parts and accessories with cost
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import * as api from '../../api.js'
import { useFetch, useCatalog } from '../../hooks.js'
import { PageHeader, Filters, TextField, Select, Pagination, Badge, State } from '../../shared/ui.jsx'
import RestockForm from './RestockForm.jsx'
import { pkr, fmtDate } from '../../format.js'

const TABS = [['vehicles', 'Vehicles'], ['parts', 'Spare parts'], ['accessories', 'Accessories']]
const uniq = a => [...new Set(a)].sort()
const branchOpts = list => (list ?? []).map(b => ({ value: b.id, label: b.name }))
const STOCK_SORTS = [
  { value: 'name', label: 'Name A–Z' }, { value: 'stock_asc', label: 'Stock: low to high' }, { value: 'stock_desc', label: 'Stock: high to low' },
  { value: 'price_asc', label: 'Price: low to high' }, { value: 'price_desc', label: 'Price: high to low' },
]

function VehicleStock() {
  const nav = useNavigate()
  const opts = useFetch(api.getVehicleFilters, []).data
  const c = useCatalog(api.listInventoryVehicles,
    { search: '', branchId: '', status: '', make: '', model: '', variant: '', color: '', vehicleType: '', minPrice: '', maxPrice: '', sort: 'newest' },
    { limit: 15, pollMs: 15000 })
  const { f, set, reset, data } = c
  const combos = opts?.combos ?? []
  const models = uniq(combos.filter(x => !f.make || x.make === f.make).map(x => x.model))
  const variants = uniq(combos.filter(x => (!f.make || x.make === f.make) && (!f.model || x.model === f.model)).map(x => x.variant))
  const rows = data?.rows ?? []

  return (
    <>
      <Filters onReset={reset}>
        <TextField label="Search" placeholder="make, model, color, VIN…" value={f.search} onChange={v => set({ search: v })} />
        <Select label="Branch" value={f.branchId} onChange={v => set({ branchId: v })} options={branchOpts(opts?.branches)} />
        <Select label="Status" value={f.status} onChange={v => set({ status: v })} options={['Available', 'Reserved', 'Sold', 'Delivered']} />
        <Select label="Make" value={f.make} onChange={v => set({ make: v, model: '', variant: '' })} options={uniq(combos.map(x => x.make))} />
        <Select label="Model" value={f.model} onChange={v => set({ model: v, variant: '' })} options={models} />
        <Select label="Variant" value={f.variant} onChange={v => set({ variant: v })} options={variants} />
        <Select label="Color" value={f.color} onChange={v => set({ color: v })} options={opts?.colors ?? []} />
        <Select label="Type" value={f.vehicleType} onChange={v => set({ vehicleType: v })} options={['New', 'Used', 'Trade-In']} />
        <TextField label="Min price" type="number" min="0" value={f.minPrice} onChange={v => set({ minPrice: v })} />
        <TextField label="Max price" type="number" min="0" value={f.maxPrice} onChange={v => set({ maxPrice: v })} />
        <Select label="Sort by" value={f.sort} onChange={v => set({ sort: v })} placeholder={null}
          options={[{ value: 'newest', label: 'Newest stock' }, { value: 'oldest', label: 'Oldest stock' }, { value: 'price_asc', label: 'Price: low to high' }, { value: 'price_desc', label: 'Price: high to low' }, { value: 'name', label: 'Name A–Z' }]} />
      </Filters>
      <div className="card">
        <p className="muted">{data ? `${data.total} vehicles` : ''}</p>
        <State loading={c.loading} error={c.error} isEmpty={rows.length === 0} emptyText="No vehicles match these filters.">
          <table>
            <thead><tr><th>VIN</th><th>Vehicle</th><th>Branch</th><th>Year · type</th><th>Color</th><th>Cost</th><th>Price</th><th>Held</th><th>Status</th><th /></tr></thead>
            <tbody>
              {rows.map(v => (
                <tr key={v.id}>
                  <td>{v.vin}</td><td>{v.make} {v.model}<br /><span className="muted">{v.variant}</span></td><td>{v.branch}</td>
                  <td>{v.launchYear} · {v.vehicleType}</td><td>{v.color}</td><td>{pkr(v.purchaseCost)}</td><td>{pkr(v.basePrice)}</td>
                  <td className={v.status === 'Available' && v.ageDays > 180 ? 'low' : ''}>{v.ageDays} d<br /><span className="muted">{fmtDate(v.dateAcquired)}</span></td>
                  <td><Badge value={v.status} /></td>
                  <td>{v.status === 'Available' && (
                    <button type="button" className="btn-sm btn-ghost"
                      onClick={() => nav(`/transfers?${new URLSearchParams({ vehicleId: v.id, label: `${v.make} ${v.model} ${v.variant}` })}`)}>Transfer</button>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>
      <Pagination page={c.page} total={data?.total} limit={c.limit} onChange={c.setPage} />
    </>
  )
}

function PartStock({ low }) {
  const opts = useFetch(api.getSparePartFilters, []).data
  const c = useCatalog(api.listInventoryParts,
    { search: '', branchId: '', type: '', model: '', maxStock: low ? '4' : '', sort: low ? 'stock_asc' : 'name' }, { limit: 15, pollMs: 15000 })
  const { f, set, reset, data } = c
  const rows = data?.rows ?? []
  const [item, setItem] = useState(null)

  return (
    <>
      <Filters onReset={reset}>
        <TextField label="Search" placeholder="part name, type, model…" value={f.search} onChange={v => set({ search: v })} />
        <Select label="Branch" value={f.branchId} onChange={v => set({ branchId: v })} options={branchOpts(opts?.branches)} />
        <Select label="Type" value={f.type} onChange={v => set({ type: v })} options={opts?.types ?? []} />
        <Select label="Fits model" value={f.model} onChange={v => set({ model: v })} options={opts?.models ?? []} />
        <label className="field--check">
          <input type="checkbox" checked={f.maxStock === '4'} onChange={e => set({ maxStock: e.target.checked ? '4' : '' })} />
          <span>Low stock only</span>
        </label>
        <Select label="Sort by" value={f.sort} onChange={v => set({ sort: v })} options={STOCK_SORTS} placeholder={null} />
      </Filters>
      {item && <RestockForm item={item} onDone={c.reload} onClose={() => setItem(null)} />}
      <div className="card">
        <p className="muted">{data ? `${data.total} part lines` : ''} · Issued = on unfinished jobs, consumed = on finished jobs</p>
        <State loading={c.loading} error={c.error} isEmpty={rows.length === 0} emptyText="No parts match these filters.">
          <table>
            <thead><tr><th>Part</th><th>Type</th><th>Fits</th><th>Branch</th><th>Stock</th><th>Issued</th><th>Consumed</th><th>Sold</th><th>Cost</th><th>Price</th><th /></tr></thead>
            <tbody>
              {rows.map(p => (
                <tr key={p.id}>
                  <td>{p.name}</td><td>{p.type}</td><td>{p.model}</td><td>{p.branch}</td>
                  <td className={p.stock < 5 ? 'low' : ''}>{p.stock}</td><td>{p.issued}</td><td>{p.consumed}</td><td>{p.sold}</td>
                  <td>{pkr(p.purchaseCost)}</td><td>{pkr(p.price)}</td>
                  <td><button type="button" className="btn-sm" onClick={() => setItem(p)}>Restock</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>
      <Pagination page={c.page} total={data?.total} limit={c.limit} onChange={c.setPage} />
    </>
  )
}

function AccessoryStock({ low }) {
  const opts = useFetch(api.getAccessoryFilters, []).data
  const c = useCatalog(api.listInventoryAccessories,
    { search: '', branchId: '', type: '', color: '', maxStock: low ? '9' : '', sort: low ? 'stock_asc' : 'name' }, { limit: 15, pollMs: 15000 })
  const { f, set, reset, data } = c
  const rows = data?.rows ?? []
  const [item, setItem] = useState(null)

  return (
    <>
      <Filters onReset={reset}>
        <TextField label="Search" placeholder="name, type, color…" value={f.search} onChange={v => set({ search: v })} />
        <Select label="Branch" value={f.branchId} onChange={v => set({ branchId: v })} options={branchOpts(opts?.branches)} />
        <Select label="Type" value={f.type} onChange={v => set({ type: v })} options={opts?.types ?? []} />
        <Select label="Color" value={f.color} onChange={v => set({ color: v })} options={opts?.colors ?? []} />
        <label className="field--check">
          <input type="checkbox" checked={f.maxStock === '9'} onChange={e => set({ maxStock: e.target.checked ? '9' : '' })} />
          <span>Low stock only</span>
        </label>
        <Select label="Sort by" value={f.sort} onChange={v => set({ sort: v })} options={STOCK_SORTS} placeholder={null} />
      </Filters>
      {item && <RestockForm item={item} onDone={c.reload} onClose={() => setItem(null)} />}
      <div className="card">
        <p className="muted">{data ? `${data.total} accessory lines` : ''}</p>
        <State loading={c.loading} error={c.error} isEmpty={rows.length === 0} emptyText="No accessories match these filters.">
          <table>
            <thead><tr><th>Accessory</th><th>Type</th><th>Color</th><th>Branch</th><th>Stock</th><th>Sold</th><th>Cost</th><th>Price</th><th /></tr></thead>
            <tbody>
              {rows.map(a => (
                <tr key={a.id}>
                  <td>{a.name}</td><td>{a.type}</td><td>{a.color}</td><td>{a.branch}</td>
                  <td className={a.stock < 10 ? 'low' : ''}>{a.stock}</td><td>{a.sold}</td><td>{pkr(a.purchaseCost)}</td><td>{pkr(a.price)}</td>
                  <td><button type="button" className="btn-sm" onClick={() => setItem(a)}>Restock</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>
      <Pagination page={c.page} total={data?.total} limit={c.limit} onChange={c.setPage} />
    </>
  )
}

export default function Stock() {
  const nav = useNavigate()
  const [sp, setSp] = useSearchParams()
  const tab = TABS.some(t => t[0] === sp.get('tab')) ? sp.get('tab') : 'vehicles'
  const low = sp.get('low') === '1'

  return (
    <>
      <PageHeader title="Stock" subtitle="Inventory across all branches, with purchase cost">
        <button type="button" className="btn-sm" onClick={() => nav('/add')}>Add stock</button>
      </PageHeader>
      <div className="tabs">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" className={`btn-sm btn-ghost ${tab === k ? 'is-active' : ''}`} onClick={() => setSp({ tab: k })}>{label}</button>
        ))}
      </div>
      {tab === 'vehicles' && <VehicleStock />}
      {tab === 'parts' && <PartStock key={String(low)} low={low} />}
      {tab === 'accessories' && <AccessoryStock key={String(low)} low={low} />}
    </>
  )
}