import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDateTime } from '@/lib/date/format'

const escapeXml = (text) => String(text).replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`)

/**
 * A faint diagonal pattern across the whole viewport that names who is looking, at whom, and when.
 * It is fixed, so it stays in view while the records scroll. It deters casual photographing and
 * lets a leaked image be traced; it cannot stop a screenshot.
 */
export function Watermark({ doctorName, patientName }) {
  const { t, i18n } = useTranslation('clinic')
  const [stamp, setStamp] = useState(() => new Date().toISOString())
  useEffect(() => {
    const timer = setInterval(() => setStamp(new Date().toISOString()), 30_000)
    return () => clearInterval(timer)
  }, [])

  const image = useMemo(() => {
    const lines = [
      `${doctorName} → ${patientName}`,
      formatDateTime(stamp, i18n.language),
      t('viewer.watermark'),
    ]
    const text = lines
      .map(
        (line, i) =>
          `<text x="0" y="${i * 18}" font-family="sans-serif" font-size="13" font-weight="600" fill="#0b2a4a">${escapeXml(line)}</text>`,
      )
      .join('')
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="220"><g transform="translate(40 150) rotate(-24)">${text}</g></svg>`
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
  }, [doctorName, patientName, stamp, i18n.language, t])

  return (
    <div
      aria-hidden="true"
      data-testid="watermark"
      className="pointer-events-none fixed inset-0 z-40 opacity-[0.11] select-none print:hidden"
      style={{ backgroundImage: image, backgroundSize: '420px 220px' }}
    />
  )
}
