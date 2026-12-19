import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useTranslation } from 'react-i18next'
import { formatDate } from '@/lib/date/format'

const TEAL = '#0D9488'
const BAND = '#E6F6F4'
const GRID = '#E2E8F0'
const MUTED = '#5B6B80'

/** Round tick steps (1, 2, 2.5, 5 x 10^n) so the shaded range lines up with the axis. */
function axisFor(readings, reference) {
  const values = [...readings.map((r) => r.value), reference.low, reference.high]
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const raw = Math.max((hi - lo) / 4, 0.1)
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].find((n) => n * power >= raw) * power
  const round = (n) => Number(n.toFixed(4))
  const min = round(Math.floor((lo - step / 2) / step) * step)
  const max = round(Math.ceil((hi + step / 2) / step) * step)
  const ticks = []
  for (let t = min; t <= max + step / 1000; t += step) ticks.push(round(t))
  return { min, max, ticks }
}

/** Lab trend with the reference range shaded, so a value is always read against its range. */
export function LabChart({ readings, reference, unit, label }) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const data = readings.map((r) => ({ ...r, tick: formatDate(r.date, lang) }))
  const { min, max, ticks } = axisFor(readings, reference)

  return (
    <div role="img" aria-label={label} className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <ReferenceArea y1={reference.low} y2={reference.high} fill={BAND} fillOpacity={1} />
          <XAxis
            dataKey="tick"
            tick={{ fill: MUTED, fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: GRID }}
            padding={{ left: 24, right: 24 }}
          />
          <YAxis
            domain={[min, max]}
            ticks={ticks}
            tick={{ fill: MUTED, fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            width={44}
          />
          <Tooltip
            formatter={(value) => [`${value} ${unit}`, '']}
            labelFormatter={(l) => l}
            separator=""
            contentStyle={{ borderRadius: 8, border: `1px solid ${GRID}`, fontSize: 13 }}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke={TEAL}
            strokeWidth={2.5}
            dot={{ r: 4, fill: '#fff', stroke: TEAL, strokeWidth: 2 }}
            activeDot={{ r: 5 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
