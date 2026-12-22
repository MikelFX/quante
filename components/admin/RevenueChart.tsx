'use client'

import { useEffect, useState } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer,
} from 'recharts'

interface DayPoint { date: string; revenue: number; orders: number }

interface Props { projectId: string }

export function RevenueChart({ projectId }: Props) {
  const [data, setData] = useState<DayPoint[]>([])
  const [currency, setCurrency] = useState('CZK')
  const [days, setDays] = useState(30)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch(`/api/projects/${projectId}/revenue?days=${days}`)
      .then(r => r.json())
      .then(d => { setData(d.chartData ?? []); setCurrency(d.currency ?? 'CZK') })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [projectId, days])

  const hasData = data.some(d => d.revenue > 0)
  const total = data.reduce((sum, d) => sum + d.revenue, 0)

  return (
    <section className="st-card">
      <div className="q-row">
        <div>
          <h2 className="q-h3">Paid sales</h2>
          <p className="st-addr" style={{ margin: '3px 0 0' }}>{total.toLocaleString('en-US', { maximumFractionDigits: 2 })} {currency}</p>
        </div>
        <div className="q-seg" role="radiogroup" aria-label="How many days">
          {([7, 30, 90] as const).map(d => (
            <button key={d} role="radio" aria-checked={days === d} onClick={() => { setLoading(true); setDays(d) }}>{d} days</button>
          ))}
        </div>
      </div>

      {loading || !hasData ? (
        <div style={{ height: 170, display: 'grid', placeItems: 'center' }}>
          <p className="st-dim">{loading ? 'Loading…' : 'No paid order in this time.'}</p>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={190}>
          <BarChart data={data} margin={{ top: 6, right: 0, left: -14, bottom: 0 }}>
            <CartesianGrid stroke="var(--q-line)" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={v => { const d = new Date(v); return `${d.getDate()}. ${d.getMonth() + 1}.` }}
              tick={{ fill: 'var(--q-fg3)', fontSize: 13 }}
              axisLine={{ stroke: 'var(--q-edge)', strokeWidth: 2 }} tickLine={false}
              interval={Math.max(0, Math.floor(data.length / 6))}
            />
            <YAxis tick={{ fill: 'var(--q-fg3)', fontSize: 13 }} axisLine={false} tickLine={false} />
            <Tooltip
              cursor={{ fill: 'var(--q-s3)' }}
              contentStyle={{ background: 'var(--q-s1)', border: '2px solid var(--q-edge)', borderRadius: 14, fontSize: 14.5, padding: '9px 13px' }}
              labelStyle={{ color: 'var(--q-fg3)' }}
              itemStyle={{ color: 'var(--q-fg)', fontWeight: 600 }}
              formatter={(v) => [`${Number(v).toLocaleString('en-US')} ${currency}`, 'Sales']}
              labelFormatter={v => new Date(v as string).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}
            />
            <Bar dataKey="revenue" fill="var(--q-acc)" radius={[6, 6, 0, 0]} maxBarSize={34} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </section>
  )
}
