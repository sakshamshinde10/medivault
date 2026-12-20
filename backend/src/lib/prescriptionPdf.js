import PDFDocument from 'pdfkit'

const NAVY = '#0C2540'
const TEAL = '#0D9488'
const MUTED = '#5B6B7B'

/**
 * Renders a prescription to a PDF buffer. Only a signed prescription reads as valid: anything else
 * is stamped, and a cancelled or superseded one says so on every page.
 */
export function renderPrescriptionPdf(rx) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: { Title: `Prescription ${rx.number}` },
    })
    const chunks = []
    doc.on('data', (c) => chunks.push(c))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)

    const valid = rx.status === 'signed'
    const stamp =
      {
        signed: null,
        cancelled: 'CANCELLED',
        superseded: 'SUPERSEDED BY A NEWER PRESCRIPTION',
      }[rx.status] ?? 'DRAFT - NOT A VALID PRESCRIPTION'

    doc.rect(0, 0, doc.page.width, 70).fill(NAVY)
    doc.fillColor('#fff').font('Helvetica-Bold').fontSize(20).text('MediVault', 48, 26)
    doc
      .font('Helvetica')
      .fontSize(10)
      .text('Digital prescription', 0, 32, { align: 'right', width: doc.page.width - 48 })

    doc
      .fillColor(NAVY)
      .font('Helvetica-Bold')
      .fontSize(13)
      .text(rx.doctorName ?? '', 48, 92)
    doc.font('Helvetica').fontSize(10).fillColor(MUTED)
    if (rx.qualifications) doc.text(rx.qualifications)
    if (rx.specialty) doc.text(rx.specialty)
    if (rx.clinicName) doc.text(rx.clinicName)
    if (rx.clinicAddress) doc.text(rx.clinicAddress)
    doc.text(`Registration no. ${rx.registrationNumber || 'not recorded'}`)

    const meta = [
      ['Prescription no.', rx.number],
      ['Date', rx.signedAt ? new Date(rx.signedAt).toISOString().slice(0, 10) : 'Not signed'],
      ['Patient', rx.patientName],
      ...(rx.patientCode ? [['Patient ID', rx.patientCode]] : []),
    ]
    let y = 92
    for (const [k, v] of meta) {
      doc.fillColor(MUTED).font('Helvetica').fontSize(9).text(k, 340, y, { width: 85 })
      doc
        .fillColor(NAVY)
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(String(v ?? ''), 425, y - 1, { width: 123 })
      y += 17
    }

    const lineY = Math.max(182, y + 10)
    doc
      .moveTo(48, lineY)
      .lineTo(doc.page.width - 48, lineY)
      .strokeColor(TEAL)
      .lineWidth(1.5)
      .stroke()
    doc.fillColor(MUTED).font('Helvetica').fontSize(9).text('DIAGNOSIS', 48, lineY + 12)
    doc
      .fillColor(NAVY)
      .font('Helvetica-Bold')
      .fontSize(12)
      .text(rx.diagnosis || '-', 48, lineY + 25)

    const meds = rx.medicines ?? []
    if (meds.length > 0) {
      doc.moveDown(1.1)
      doc.fillColor(MUTED).font('Helvetica').fontSize(9).text('MEDICINES')
      meds.forEach((m, i) => {
        doc.moveDown(0.5)
        const name = [m.name, m.strength, m.form].filter(Boolean).join(' ')
        const extraNames = [
          m.genericName ? `Generic: ${m.genericName}` : null,
          m.brandName ? `Brand: ${m.brandName}` : null,
        ]
          .filter(Boolean)
          .join(' · ')
        doc
          .fillColor(NAVY)
          .font('Helvetica-Bold')
          .fontSize(11)
          .text(`${i + 1}. ${name}`)
        if (extraNames) doc.fillColor(MUTED).font('Helvetica').fontSize(9).text(extraNames, { indent: 14 })
        const schedule = [m.dose, m.route, m.frequency, m.duration, m.quantity ? `Qty: ${m.quantity}` : null]
          .filter(Boolean)
          .join('  |  ')
        if (schedule)
          doc.fillColor('#222').font('Helvetica').fontSize(10).text(schedule, { indent: 14 })
        if (m.instructions) doc.fillColor(MUTED).text(m.instructions, { indent: 14 })
      })
    }

    const labTests = rx.laboratoryTests ?? []
    if (labTests.length > 0) {
      doc.moveDown(1.1)
      doc.fillColor(MUTED).font('Helvetica').fontSize(9).text('LABORATORY INVESTIGATIONS')
      labTests.forEach((t, i) => {
        doc.moveDown(0.45)
        const flags = [
          t.category || null,
          t.priority === 'urgent' ? 'URGENT' : null,
          t.fastingRequired ? 'Fasting required' : null,
        ]
          .filter(Boolean)
          .join(' · ')
        doc
          .fillColor(NAVY)
          .font('Helvetica-Bold')
          .fontSize(10.5)
          .text(`${i + 1}. ${t.testName}${flags ? ` (${flags})` : ''}`)
        if (t.reason) doc.fillColor('#222').font('Helvetica').fontSize(9.5).text(`Reason: ${t.reason}`, { indent: 14 })
        if (t.instructions) doc.fillColor(MUTED).font('Helvetica').fontSize(9.5).text(t.instructions, { indent: 14 })
      })
    }

    if (rx.advice) {
      doc.moveDown(1)
      doc.fillColor(MUTED).font('Helvetica').fontSize(9).text('ADVICE')
      doc.fillColor('#222').fontSize(10).text(rx.advice)
    }
    if (rx.followUpDate) {
      doc.moveDown(0.8)
      doc.fillColor(MUTED).font('Helvetica').fontSize(9).text('FOLLOW-UP DATE')
      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(10).text(rx.followUpDate)
    }
    if (rx.cancelReason) {
      doc.moveDown(1)
      doc.fillColor('#B42318').fontSize(10).text(`Cancelled: ${rx.cancelReason}`)
    }

    const bottom = doc.page.height - 120
    doc
      .moveTo(360, bottom)
      .lineTo(doc.page.width - 48, bottom)
      .strokeColor('#999')
      .lineWidth(0.5)
      .stroke()
    doc
      .fillColor(NAVY)
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(
        valid ? `Digitally signed by ${rx.signedBy || rx.doctorName}` : 'Not signed',
        360,
        bottom + 6,
        { width: doc.page.width - 408 },
      )
    if (valid && rx.signedAt)
      doc
        .fillColor(MUTED)
        .font('Helvetica')
        .fontSize(8)
        .text(new Date(rx.signedAt).toISOString(), 360)
    doc
      .fillColor(MUTED)
      .font('Helvetica')
      .fontSize(8)
      .text(
        'Issued through MediVault. Verify the prescription number in the patient account. This document supports, and does not replace, the prescriber’s clinical judgement.',
        48,
        doc.page.height - 70,
        { width: doc.page.width - 96 },
      )

    if (stamp) {
      doc
        .save()
        .rotate(-30, { origin: [300, 420] })
        .fillColor('#B42318')
        .opacity(0.18)
        .font('Helvetica-Bold')
        .fontSize(34)
        .text(stamp, 48, 400, { width: 500, align: 'center' })
        .restore()
    }
    doc.end()
  })
}
