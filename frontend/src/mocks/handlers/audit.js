import { db } from '@/mocks/fixtures'

/** Appends to the doctor's audit trail (mirrors backend recordAudit). Append-only. */
export const audit = (doctorId, share, type, { label = null, refId = null } = {}) => {
  db.doctorAudit.push({
    id: `aud_${Math.random().toString(36).slice(2, 9)}`,
    doctorId,
    type,
    patientId: share.patientId,
    patientName: share.patientName,
    shareId: share.id,
    refId,
    label,
    at: new Date().toISOString(),
  })
}
