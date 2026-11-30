// frontend/src/shared/DashboardCard.jsx
import { Link } from 'react-router-dom'

// items: [{ key, primary, secondary }]  (pass undefined while loading)
export default function DashboardCard({ to, title, subtitle, items, error, emptyText = 'Nothing here yet' }) {
  return (
    <Link to={to} className="dash-card" aria-label={`Open ${title}`}>
      <div className="dash-card__head">
        <div>
          <h3 className="dash-card__title">{title}</h3>
          {subtitle && <p className="dash-card__sub">{subtitle}</p>}
        </div>
        <span className="dash-card__cta">View all →</span>
      </div>
      <ul className="dash-card__list">
        {error && <li className="dash-card__empty">Could not load</li>}
        {!error && !items && <li className="dash-card__empty">Loading…</li>}
        {!error && items?.length === 0 && <li className="dash-card__empty">{emptyText}</li>}
        {!error && items?.map(i => (
          <li key={i.key} className="dash-item">
            <span className="dash-item__main">{i.primary}</span>
            {i.secondary && <span className="dash-item__sub">{i.secondary}</span>}
          </li>
        ))}
      </ul>
    </Link>
  )
}