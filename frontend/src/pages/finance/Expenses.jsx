// frontend/src/pages/finance/Expenses.jsx — expenses, workshop costs, transport, commissions, procurement
import { useState } from 'react'
import * as api from '../../api.js'
import { useFetch, useCatalog } from '../../hooks.js'
import { PageHeader, TextField, Select, Pagination, Badge, Notice, State } from '../../shared/ui.jsx'
import { pkr, fmtDate } from '../../format.js'

const TYPES = ['Expense', 'Transport', 'Staff Commission', 'Workshop Costs', 'Manufacture Procurement']

export default function Expenses() {
  const branches = useFetch(api.getVehicleFilters, []).data?.branches ?? []
  const [type, setType] = useState('Expense')
  const [branchId, setBranchId] = useState('')
  const [amount, setAmount] = useState('')
  const [jobId, setJobId] = useState('')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const list = useCatalog(api.listTransactions, { direction: 'Outbound', category: '' }, { limit: 15 })
  const rows = list.data?.rows ?? []

  const submit = async e => {
    e.preventDefault()
    setBusy(true); setMsg(null)
    try {
      const r = await api.createExpense({
        transactionType: type, branchId: Number(branchId), amount: Number(amount),
        ...(type === 'Workshop Costs' && jobId ? { jobId: Number(jobId) } : {}),
      })
      setMsg({ type: 'ok', text: r.status === 'Pending'
        ? `Recorded as transaction #${r.transactionId}, but it is a large procurement order so it is waiting for administrator approval (request #${r.approvalId}).`
        : `Recorded as transaction #${r.transactionId}.` })
      setAmount(''); setJobId(''); list.reload()
    } catch (err) { setMsg({ type: 'err', text: api.errMsg(err) }) }
    finally { setBusy(false) }
  }

  return (
    <>
      <PageHeader title="Expenses & Procurement" subtitle="Outbound money. Procurement of PKR 1,000,000 or more needs an administrator's approval." />

      <form className="card" onSubmit={submit}>
        <h2>New entry</h2>
        <div className="form-grid">
          <Select label="Type" value={type} onChange={setType} options={TYPES} placeholder={null} />
          <Select label="Branch" required value={branchId} onChange={setBranchId} placeholder="Choose a branch" options={branches.map(b => ({ value: b.id, label: b.name }))} />
          <TextField label="Amount (PKR)" type="number" min="1" required value={amount} onChange={setAmount} />
          {type === 'Workshop Costs' && <TextField label="Job # (optional)" type="number" min="1" value={jobId} onChange={setJobId} />}
        </div>
        <div className="form-actions"><button className="btn-sm" disabled={busy}>{busy ? 'Saving…' : 'Record entry'}</button></div>
        <Notice type={msg?.type}>{msg?.text}</Notice>
      </form>

      <div className="card">
        <div className="results-head">
          <h2>Recent outbound records</h2>
          <Select label="Category" value={list.f.category} onChange={v => list.set({ category: v })} options={['Expense', 'Procurement', 'Refund']} />
        </div>
        <State loading={list.loading} error={list.error} isEmpty={rows.length === 0} emptyText="Nothing recorded yet.">
          <table>
            <thead><tr><th>#</th><th>Date</th><th>Category</th><th>Description</th><th>Branch</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map(t => (
                <tr key={t.id}>
                  <td>{t.id}</td><td>{fmtDate(t.date)}</td><td>{t.type}</td><td>{t.description}</td><td>{t.branch ?? '—'}</td>
                  <td>{pkr(t.amount)}</td><td><Badge value={t.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>
      <Pagination page={list.page} total={list.data?.total} limit={list.limit} onChange={list.setPage} />
    </>
  )
}