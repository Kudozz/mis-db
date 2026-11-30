// frontend/src/pages/customer/Profile.jsx
import { useEffect, useState } from 'react'
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import { PageHeader, TextField, Notice, State } from '../../shared/ui.jsx'

export default function Profile({ user, onUserUpdate }) {
  const me = useFetch(api.getMe, [])
  const [form, setForm] = useState({ name: '', phone: '', email: '' })
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (me.data) setForm({ name: me.data.name ?? '', phone: me.data.phone ?? '', email: me.data.email ?? '' })
  }, [me.data])

  const save = async e => {
    e.preventDefault()
    setBusy(true); setMsg(null)
    try {
      const updated = await api.updateMe(form)
      setMsg({ type: 'ok', text: 'Profile updated.' })
      onUserUpdate?.({ ...user, name: updated.name })      // refresh the name shown in the nav bar
    } catch (err) {
      setMsg({ type: 'err', text: api.errMsg(err) })
    } finally { setBusy(false) }
  }

  return (
    <>
      <PageHeader title="My Profile" subtitle="Keep your contact details up to date" />
      <form className="card" onSubmit={save}>
        <h2>Account details</h2>
        <State loading={me.loading} error={me.error} isEmpty={!me.data}>
          <div className="form-grid">
            <TextField label="Full name" required minLength={2} maxLength={55} value={form.name} onChange={v => setForm(f => ({ ...f, name: v }))} />
            <TextField label="Phone" required value={form.phone} onChange={v => setForm(f => ({ ...f, phone: v }))} />
            <TextField label="Email" type="email" required maxLength={55} value={form.email} onChange={v => setForm(f => ({ ...f, email: v }))} />
            <TextField label="CNIC (cannot be changed)" className="readonly" value={me.data?.cnic ?? ''} readOnly disabled onChange={() => {}} />
            <TextField label="Account type" className="readonly" value={me.data?.role ?? ''} readOnly disabled onChange={() => {}} />
          </div>
          <div className="form-actions">
            <button className="btn-sm" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
          </div>
          <Notice type={msg?.type}>{msg?.text}</Notice>
        </State>
      </form>
    </>
  )
}