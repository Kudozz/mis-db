// frontend/src/shared/ui.jsx
import { Link } from 'react-router-dom'

export const PageHeader = ({ title, subtitle, children }) => (
  <div className="page-head">
    <Link to="/" className="back">← Dashboard</Link>
    <div className="page-head__row">
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {children}
    </div>
  </div>
)

export const TextField = ({ label, onChange, ...rest }) => (
  <label className="field">
    <span>{label}</span>
    <input onChange={e => onChange(e.target.value)} {...rest} />
  </label>
)

// options: ['a','b'] or [{ value, label }]. placeholder={null} removes the empty option (e.g. for sort).
export const Select = ({ label, value, onChange, options = [], placeholder = 'All', ...rest }) => (
  <label className="field">
    <span>{label}</span>
    <select value={value} onChange={e => onChange(e.target.value)} {...rest}>
      {placeholder !== null && <option value="">{placeholder}</option>}
      {options.map(o => typeof o === 'object'
        ? <option key={o.value} value={o.value}>{o.label}</option>
        : <option key={o} value={o}>{o}</option>)}
    </select>
  </label>
)

export const Filters = ({ children, onReset }) => (
  <div className="card filters">
    <div className="filters__grid">{children}</div>
    <div><button type="button" className="btn-sm btn-ghost" onClick={onReset}>Reset filters</button></div>
  </div>
)

export const Pagination = ({ page, total, limit, onChange }) => {
  const pages = Math.max(1, Math.ceil((total || 0) / limit))
  return (
    <div className="pager">
      <button type="button" className="btn-sm btn-ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}>← Prev</button>
      <span className="muted">Page {page} of {pages} · {total ?? 0} results</span>
      <button type="button" className="btn-sm btn-ghost" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next →</button>
    </div>
  )
}

export const Badge = ({ value }) => (
  <span className={`badge badge--${String(value).toLowerCase().replace(/[^a-z]+/g, '-')}`}>{value}</span>
)

export const Notice = ({ type = 'ok', children }) =>
  children ? <p className={`notice notice--${type}`}>{children}</p> : null

// Loading / error / empty handling in one place
export const State = ({ loading, error, isEmpty, emptyText = 'Nothing found.', children }) => {
  if (error) return <Notice type="err">{error}</Notice>
  if (isEmpty) return <p className="muted">{loading ? 'Loading…' : emptyText}</p>
  return children
}