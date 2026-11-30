// frontend/src/format.js
export const pkr = n => (n === null || n === undefined || n === '' ? '—' : `PKR ${Number(n).toLocaleString('en-US')}`)
export const fmtDate = d =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

export const fmtDateTime = d =>
  d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'