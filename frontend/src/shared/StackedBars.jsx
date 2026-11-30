// frontend/src/shared/StackedBars.jsx — stacked bar chart in the app's colours
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts'

// data: [{ name: 'Lahore', Available: 5, Sold: 3 }]   keys: ['Available', 'Sold']   colors: ['#14b8a6', '#8aa4c8']
export default function StackedBars({ data, keys, colors, height = 260, stacked = true }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data}>
        <XAxis dataKey="name" stroke="#8aa4c8" />
        <YAxis stroke="#8aa4c8" allowDecimals={false} />
        <Tooltip contentStyle={{ background: '#10233f', border: '1px solid #1c3a63' }} />
        <Legend />
        {keys.map((k, i) => <Bar key={k} dataKey={k} stackId={stacked ? 'a' : undefined} fill={colors[i]} />)}
      </BarChart>
    </ResponsiveContainer>
  )
}