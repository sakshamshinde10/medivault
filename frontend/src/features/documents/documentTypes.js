import { FileText, FlaskConical, Pill, Scan } from 'lucide-react'

/** Icon per document type. Labels come from the `health` namespace (eventType.*). */
export const documentTypeIcon = {
  bloodReport: FlaskConical,
  labResult: FlaskConical,
  prescription: Pill,
  dischargeSummary: FileText,
  imaging: Scan,
}

/** Tint per document type, from the shared tone palette. */
export const documentTypeTone = {
  bloodReport: 'blue',
  labResult: 'blue',
  prescription: 'teal',
  dischargeSummary: 'navy',
  imaging: 'navy',
}
