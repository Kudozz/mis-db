// frontend/src/pages/finance/Billing.jsx — service billing for finished jobs, and trade-in valuation payouts
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import * as api from '../../api.js'
import { useFetch, useCatalog } from '../../hooks.js'
import { PageHeader, Filters, TextField, Select, Pagination, Badge, Notice, State } from '../../shared/ui.jsx'
import { pkr, fmtDate } from '../../format.js'

function ServiceJobs() {
  const nav = useNavigate()
  const branches = useFetch(api.getVehicleFilters, []).data?.branches ?? []
  const c = useCatalog(api.listUnbilledJobs, { search: '', branchId: '', type: '' }, { limit: 12 })
  const { f, set, reset, data } = c
  const rows = data?.rows ?? []
  const [job, setJob] = useState(null)
  const [labour, setLabour] = useState('')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)

  const total = job ? job.partsTotal + Number(labour || 0) : 0
  const bill = job && job.type !== 'Warranty' && job.customer

  const settle = async e => {
    e.preventDefault()
    setBusy(true); setMsg(null)
    try {
      const r = await api.settleJob({ jobId: job.id, labour: Number(labour || 0) })
      setMsg({ type: 'ok', text: r.kind === 'billing'
        ? `Customer billed ${pkr(r.amount)} (transaction #${r.transactionId}, invoice #${r.invoiceId}).`
        : `Recorded as a workshop cost of ${pkr(r.amount)} (transaction #${r.transactionId}).` })
      setJob(null); setLabour(''); c.reload()
    } catch (err) { setMsg({ type: 'err', text: api.errMsg(err) }) }
    finally { setBusy(false) }
  }

  return (
    <>
      <Filters onReset={reset}>
        <TextField label="Search" placeholder="VIN, make, model, job #" value={f.search} onChange={v => set({ search: v })} />
        <Select label="Branch" value={f.branchId} onChange={v => set({ branchId: v })} options={branches.map(b => ({ value: b.id, label: b.name }))} />
        <Select label="Job type" value={f.type} onChange={v => set({ type: v })} options={['Normal', 'Urgent', 'Warranty']} />
      </Filters>

      {job && (
        <form className="card" onSubmit={settle}>
          <div className="results-head">
            <h2>Settle job #{job.id} · {job.vehicle}</h2>
            <button type="button" className="btn-sm btn-ghost" onClick={() => setJob(null)}>Close</button>
          </div>
          <p className="muted">
            {bill ? `The owner (${job.customer}) will be billed and an invoice generated.`
              : job.type === 'Warranty' ? 'Warranty job: recorded as a workshop cost, not billed to the customer.'
              : 'No delivered owner on record: recorded as a workshop cost.'}
          </p>
          <div className="form-grid">
            <TextField label="Parts used (PKR)" value={pkr(job.partsTotal)} readOnly disabled onChange={() => {}} />
            <TextField label="Labour charge (PKR)" type="number" min="0" value={labour} onChange={setLabour} />
          </div>
          <div className="form-actions">
            <button className="btn-sm" disabled={busy || total <= 0}>{busy ? 'Saving…' : bill ? 'Bill customer' : 'Record workshop cost'}</button>
            <span className="muted">Total: {pkr(total)}</span>
          </div>
        </form>
      )}
      <Notice type={msg?.type}>{msg?.text}</Notice>

      <div className="card">
        <p className="muted">{data ? `${data.total} finished jobs have no financial record yet` : ''}</p>
        <State loading={c.loading} error={c.error} isEmpty={rows.length === 0} emptyText="Every finished job has been settled.">
          <table>
            <thead><tr><th>Job</th><th>Vehicle</th><th>Branch</th><th>Type</th><th>Owner</th><th>Parts</th><th>Finished</th><th /></tr></thead>
            <tbody>
              {rows.map(j => (
                <tr key={j.id}>
                  <td>#{j.id}</td><td>{j.vehicle}<br /><span className="muted">{j.vin}</span></td><td>{j.branch}</td>
                  <td><Badge value={j.type} /></td><td>{j.customer ?? <span className="muted">Internal</span>}</td>
                  <td>{pkr(j.partsTotal)}</td><td>{fmtDate(j.dueDate)}</td>
                  <td><div className="item-card__actions">
                    <button type="button" className="btn-sm" onClick={() => { setJob(j); setLabour(''); setMsg(null) }}>Settle</button>
                    <button type="button" className="btn-sm btn-ghost" onClick={() => nav('/transactions')}>Ledger</button>
                  </div></td>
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

function TradeIns() {
  const { data, loading, error, reload } = useFetch(api.getPendingTradeIns, [])
  const rows = data ?? []
  const [sel, setSel] = useState(null)
  const [amount, setAmount] = useState('')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)

  const pay = async e => {
    e.preventDefault()
    if (!window.confirm(`Pay out ${pkr(Number(amount))} for ${sel.vehicle}?`)) return
    setBusy(true); setMsg(null)
    try {
      const r = await api.recordTradeInPayout({ vehicleId: sel.id, amount: Number(amount) })
      setMsg({ type: 'ok', text: `Valuation of ${pkr(r.amount)} paid out (transaction #${r.transactionId}).` })
      setSel(null); reload()
    } catch (err) { setMsg({ type: 'err', text: api.errMsg(err) }) }
    finally { setBusy(false) }
  }

  return (
    <>
      {sel && (
        <form className="card" onSubmit={pay}>
          <div className="results-head">
            <h2>Pay trade-in valuation · {sel.vehicle}</h2>
            <button type="button" className="btn-sm btn-ghost" onClick={() => setSel(null)}>Close</button>
          </div>
          <div className="form-grid"><TextField label="Agreed valuation (PKR)" type="number" min="1" required value={amount} onChange={setAmount} /></div>
          <div className="form-actions"><button className="btn-sm" disabled={busy}>{busy ? 'Saving…' : 'Record payout'}</button></div>
        </form>
      )}
      <Notice type={msg?.type}>{msg?.text}</Notice>
      <div className="card">
        <p className="muted">Trade-in vehicles taken into stock whose valuation has not been paid out yet.</p>
        <State loading={loading} error={error} isEmpty={rows.length === 0} emptyText="No trade-in valuations are waiting.">
          <table>
            <thead><tr><th>Vehicle</th><th>VIN</th><th>Branch</th><th>Received</th><th>Recorded valuation</th><th /></tr></thead>
            <tbody>
              {rows.map(v => (
                <tr key={v.id}>
                  <td>{v.vehicle}<br /><span className="muted">{v.color}, {v.launchYear}</span></td><td>{v.vin}</td><td>{v.branch}</td>
                  <td>{fmtDate(v.dateAcquired)}</td><td>{pkr(v.valuation)}</td>
                  <td><button type="button" className="btn-sm" onClick={() => { setSel(v); setAmount(String(v.valuation)); setMsg(null) }}>Pay out</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>
    </>
  )
}

export default function Billing() {
  const [tab, setTab] = useState('service')
  return (
    <>
      <PageHeader title="Service & Trade-ins" subtitle="Bill finished jobs and pay out trade-in valuations" />
      <div className="tabs">
        {[['service', 'Service billing'], ['trade', 'Trade-in valuations']].map(([k, label]) => (
          <button key={k} type="button" className={`btn-sm btn-ghost ${tab === k ? 'is-active' : ''}`} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>
      {tab === 'service' ? <ServiceJobs /> : <TradeIns />}
    </>
  )
}