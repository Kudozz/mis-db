// frontend/src/pages/finance/Budgets.jsx — budget tracking per branch (spent is computed live from the ledger)
import { useState } from 'react'
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import { PageHeader, Select, TextField, Notice, State } from '../../shared/ui.jsx'
import StackedBars from '../../shared/StackedBars.jsx'
import { pkr, fmtDate } from '../../format.js'

const Meter = ({ pct }) => <div className={`meter ${pct >= 90 ? 'is-hot' : ''}`}><span style={{ width: `${Math.min(pct, 100)}%` }} /></div>

export default function Budgets() {
  const [branchId, setBranchId] = useState('')
  const [currentOnly, setCurrentOnly] = useState(true)
  const branches = useFetch(api.getVehicleFilters, []).data?.branches ?? []
  const budgets = useFetch(() => api.getBudgets({ branchId, current: currentOnly ? 'true' : '' }), [branchId, currentOnly], { pollMs: 30000 })
  const rows = (budgets.data ?? []).map(b => ({ ...b, pct: Math.round((b.spent / b.budget) * 100) }))
  const [msg, setMsg] = useState(null)
  const [edit, setEdit] = useState(null)
  const [editAmount, setEditAmount] = useState('')
  const [nb, setNb] = useState({ branchId: '', amount: '', periodStart: '', periodEnd: '' })

  const save = async e => {
    e.preventDefault(); setMsg(null)
    try { await api.updateBudget(edit.branchId, edit.budgetNum, Number(editAmount)); setMsg({ type: 'ok', text: 'Budget updated.' }); setEdit(null); budgets.reload() }
    catch (err) { setMsg({ type: 'err', text: api.errMsg(err) }) }
  }
  const create = async e => {
    e.preventDefault(); setMsg(null)
    try {
      await api.createBudget({ ...nb, branchId: Number(nb.branchId), amount: Number(nb.amount) })
      setMsg({ type: 'ok', text: 'Budget created.' }); setNb({ branchId: '', amount: '', periodStart: '', periodEnd: '' }); budgets.reload()
    } catch (err) { setMsg({ type: 'err', text: api.errMsg(err) }) }     // e.g. overlapping period
  }

  const chart = currentOnly ? rows.map(b => ({ name: b.branch.replace('DriveLine ', ''), Budget: b.budget, Spent: b.spent })) : []

  return (
    <>
      <PageHeader title="Branch Budgets" subtitle="Spent = completed outbound expenses for the branch within the budget period">
        <div className="item-card__actions">
          <Select label="Branch" value={branchId} onChange={setBranchId} options={branches.map(b => ({ value: b.id, label: b.name }))} />
          <label className="field--check"><input type="checkbox" checked={currentOnly} onChange={e => setCurrentOnly(e.target.checked)} /><span>Current period only</span></label>
        </div>
      </PageHeader>
      <Notice type={msg?.type}>{msg?.text}</Notice>

      {chart.length > 0 && (
        <div className="card"><h2>Budget vs spent (current period)</h2><StackedBars data={chart} keys={['Budget', 'Spent']} colors={['#8aa4c8', '#14b8a6']} stacked={false} /></div>
      )}

      {edit && (
        <form className="card" onSubmit={save}>
          <div className="results-head"><h2>Adjust budget · {edit.branch} · {fmtDate(edit.periodStart)} to {fmtDate(edit.periodEnd)}</h2>
            <button type="button" className="btn-sm btn-ghost" onClick={() => setEdit(null)}>Close</button></div>
          <div className="form-grid"><TextField label="Budget amount (PKR)" type="number" min="1" required value={editAmount} onChange={setEditAmount} /></div>
          <div className="form-actions"><button className="btn-sm">Save</button></div>
        </form>
      )}

      <div className="card">
        <State loading={budgets.loading} error={budgets.error} isEmpty={rows.length === 0} emptyText="No budgets found.">
          <table>
            <thead><tr><th>Branch</th><th>Period</th><th>Budget</th><th>Spent</th><th>Remaining</th><th>Used</th><th /></tr></thead>
            <tbody>
              {rows.map(b => (
                <tr key={`${b.branchId}-${b.budgetNum}`}>
                  <td>{b.branch}</td><td>{fmtDate(b.periodStart)} – {fmtDate(b.periodEnd)}</td><td>{pkr(b.budget)}</td><td>{pkr(b.spent)}</td>
                  <td className={b.budget - b.spent < 0 ? 'low' : ''}>{pkr(b.budget - b.spent)}</td>
                  <td><Meter pct={b.pct} /> <span className={b.pct >= 90 ? 'low' : 'muted'}>{b.pct}%</span></td>
                  <td><button type="button" className="btn-sm btn-ghost" onClick={() => { setEdit(b); setEditAmount(String(b.budget)); setMsg(null) }}>Adjust</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>

      <form className="card" onSubmit={create}>
        <h2>New budget period</h2>
        <div className="form-grid">
          <Select label="Branch" required value={nb.branchId} onChange={v => setNb(s => ({ ...s, branchId: v }))} placeholder="Choose a branch" options={branches.map(b => ({ value: b.id, label: b.name }))} />
          <TextField label="Amount (PKR)" type="number" min="1" required value={nb.amount} onChange={v => setNb(s => ({ ...s, amount: v }))} />
          <TextField label="Period start" type="date" required value={nb.periodStart} onChange={v => setNb(s => ({ ...s, periodStart: v }))} />
          <TextField label="Period end" type="date" required value={nb.periodEnd} onChange={v => setNb(s => ({ ...s, periodEnd: v }))} />
        </div>
        <div className="form-actions"><button className="btn-sm">Create budget</button></div>
      </form>
    </>
  )
}