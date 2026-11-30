// frontend/src/pages/admin/Users.jsx — staff and customer accounts
import { useState } from 'react'
import * as api from '../../api.js'
import { useFetch, useCatalog } from '../../hooks.js'
import { PageHeader, Filters, TextField, Select, Pagination, Badge, Notice, State } from '../../shared/ui.jsx'
import { pkr } from '../../format.js'

const STAFF = ['Administrator', 'Sales Consultant', 'Workshop Manager', 'Inventory Manager', 'Finance Officer']
const SPECS = ['New Cars', 'Used Cars', 'Commercial Vehicles', 'Car Financing']

function AddStaff({ branches, onDone, onClose }) {
  const [v, setV] = useState({ name: '', email: '', phone: '', cnic: '', role: 'Sales Consultant', password: '', specialisation: 'New Cars', discountLimit: '50000', branchId: '' })
  const bind = k => ({ value: v[k], onChange: val => setV(s => ({ ...s, [k]: val })) })
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const consultant = v.role === 'Sales Consultant'

  const submit = async e => {
    e.preventDefault(); setBusy(true); setMsg(null)
    try {
      const r = await api.createUser({ ...v, branchId: consultant ? Number(v.branchId) : undefined, discountLimit: consultant ? Number(v.discountLimit) : undefined })
      setMsg({ type: 'ok', text: `Account created (user #${r.id}). Give the person their email and the password you set.` })
      onDone()
    } catch (err) { setMsg({ type: 'err', text: api.errMsg(err) }) }
    finally { setBusy(false) }
  }

  return (
    <form className="card" onSubmit={submit}>
      <div className="results-head"><h2>Add staff member</h2><button type="button" className="btn-sm btn-ghost" onClick={onClose}>Close</button></div>
      <div className="form-grid">
        <TextField label="Full name" required {...bind('name')} />
        <TextField label="Email" type="email" required {...bind('email')} />
        <TextField label="Phone" {...bind('phone')} />
        <TextField label="CNIC (13 digits)" required {...bind('cnic')} />
        <Select label="Role" {...bind('role')} options={STAFF} placeholder={null} />
        <TextField label="Initial password (min 8)" type="password" required minLength={8} {...bind('password')} />
        {consultant && (
          <>
            <Select label="Specialisation" {...bind('specialisation')} options={SPECS} placeholder={null} />
            <TextField label="Discount limit (PKR)" type="number" min="0" {...bind('discountLimit')} />
            <Select label="Branch" required {...bind('branchId')} placeholder="Choose a branch" options={branches.map(b => ({ value: b.id, label: b.name }))} />
          </>
        )}
      </div>
      <div className="form-actions"><button className="btn-sm" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button></div>
      <Notice type={msg?.type}>{msg?.text}</Notice>
    </form>
  )
}

function EditUser({ u, branches, onDone, onClose }) {
  const [v, setV] = useState({ name: u.name ?? '', phone: u.phone ?? '', email: u.email ?? '', specialisation: u.specialisation ?? 'New Cars', discountLimit: String(u.discountLimit ?? 0), branchId: String(u.branchId ?? '') })
  const bind = k => ({ value: v[k], onChange: val => setV(s => ({ ...s, [k]: val })) })
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const consultant = u.role === 'Sales Consultant'

  const submit = async e => {
    e.preventDefault(); setBusy(true); setMsg(null)
    try {
      await api.updateUser(u.id, { name: v.name, phone: v.phone, email: v.email })
      if (consultant) await api.updateConsultant(u.id, { specialisation: v.specialisation, discountLimit: Number(v.discountLimit), branchId: Number(v.branchId) })
      setMsg({ type: 'ok', text: 'Saved.' }); onDone()
    } catch (err) { setMsg({ type: 'err', text: api.errMsg(err) }) }
    finally { setBusy(false) }
  }

  return (
    <form className="card" onSubmit={submit}>
      <div className="results-head"><h2>Edit {u.name} · {u.role}</h2><button type="button" className="btn-sm btn-ghost" onClick={onClose}>Close</button></div>
      <div className="form-grid">
        <TextField label="Full name" required {...bind('name')} />
        <TextField label="Phone" {...bind('phone')} />
        <TextField label="Email" type="email" required {...bind('email')} />
        {consultant && (
          <>
            <Select label="Specialisation" {...bind('specialisation')} options={SPECS} placeholder={null} />
            <TextField label="Discount limit (PKR)" type="number" min="0" {...bind('discountLimit')} />
            <Select label="Branch" {...bind('branchId')} options={branches.map(b => ({ value: b.id, label: b.name }))} placeholder={null} />
          </>
        )}
      </div>
      <div className="form-actions"><button className="btn-sm" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></div>
      <Notice type={msg?.type}>{msg?.text}</Notice>
    </form>
  )
}

export default function Users({ user }) {
  const branches = useFetch(api.getVehicleFilters, []).data?.branches ?? []
  const c = useCatalog(api.listAdminUsers, { search: '', role: '', active: '', sort: 'newest' }, { limit: 15 })
  const { f, set, reset, data } = c
  const rows = data?.rows ?? []
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(null)
  const [msg, setMsg] = useState(null)

  const toggle = async u => {
    if (!window.confirm(`${u.isActive ? 'Deactivate' : 'Activate'} ${u.name}?${u.isActive ? ' They will no longer be able to log in.' : ''}`)) return
    setMsg(null)
    try { await api.updateUser(u.id, { isActive: !u.isActive }); c.reload() }
    catch (err) { setMsg({ type: 'err', text: api.errMsg(err) }) }
  }
  const reset_ = async u => {
    const pw = window.prompt(`New password for ${u.name} (at least 8 characters):`)
    if (!pw) return
    setMsg(null)
    try { await api.resetPassword(u.id, pw); setMsg({ type: 'ok', text: `Password reset for ${u.name}.` }) }
    catch (err) { setMsg({ type: 'err', text: api.errMsg(err) }) }
  }

  return (
    <>
      <PageHeader title="Users & Staff" subtitle="Create staff accounts, adjust consultant limits, deactivate or reset passwords">
        <button type="button" className="btn-sm" onClick={() => { setAdding(true); setEditing(null) }}>Add staff member</button>
      </PageHeader>
      {adding && <AddStaff branches={branches} onDone={c.reload} onClose={() => setAdding(false)} />}
      {editing && <EditUser key={editing.id} u={editing} branches={branches} onDone={c.reload} onClose={() => setEditing(null)} />}
      <Notice type={msg?.type}>{msg?.text}</Notice>

      <Filters onReset={reset}>
        <TextField label="Search" placeholder="name, email or role" value={f.search} onChange={v => set({ search: v })} />
        <Select label="Role" value={f.role} onChange={v => set({ role: v })} options={[...STAFF, 'Customer']} />
        <Select label="Status" value={f.active} onChange={v => set({ active: v })} options={[{ value: '1', label: 'Active' }, { value: '0', label: 'Inactive' }]} />
        <Select label="Sort by" value={f.sort} onChange={v => set({ sort: v })} placeholder={null}
          options={[{ value: 'newest', label: 'Newest first' }, { value: 'name', label: 'Name A–Z' }, { value: 'role', label: 'Role' }]} />
      </Filters>

      <div className="card">
        <p className="muted">{data ? `${data.total} accounts` : ''}</p>
        <State loading={c.loading} error={c.error} isEmpty={rows.length === 0} emptyText="No users match.">
          <table>
            <thead><tr><th>#</th><th>Name</th><th>Role</th><th>Contact</th><th>CNIC</th><th>Consultant</th><th>Status</th><th /></tr></thead>
            <tbody>
              {rows.map(u => (
                <tr key={u.id}>
                  <td>{u.id}</td><td>{u.name}</td><td>{u.role}</td>
                  <td>{u.email}<br /><span className="muted">{u.phone}</span></td><td>{u.cnic}</td>
                  <td>{u.role === 'Sales Consultant' ? <>{u.branch}<br /><span className="muted">{u.specialisation} · limit {pkr(u.discountLimit)}</span></> : '—'}</td>
                  <td><Badge value={u.isActive ? 'Active' : 'Inactive'} /></td>
                  <td>
                    <div className="item-card__actions">
                      {u.role !== 'Customer' && <button type="button" className="btn-sm btn-ghost" onClick={() => { setEditing(u); setAdding(false) }}>Edit</button>}
                      <button type="button" className="btn-sm btn-ghost" onClick={() => reset_(u)}>Reset password</button>
                      {u.id !== user.id && <button type="button" className="btn-sm btn-ghost" onClick={() => toggle(u)}>{u.isActive ? 'Deactivate' : 'Activate'}</button>}
                    </div>
                  </td>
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