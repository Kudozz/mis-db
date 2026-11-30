// frontend/src/shared/Stat.jsx — KPI tile (put several inside <div className="stats">)
export default function Stat({ label, value, hot }) {
  return (
    <div className="card stat">
      <span className="muted">{label}</span>
      <b className={hot ? 'low' : ''}>{value}</b>
    </div>
  )
}