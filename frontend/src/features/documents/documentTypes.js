import { FileText, FlaskConical, Pill } from 'lucide-react'

/** Icon per document type. Labels come from the `health` namespace (eventType.*). */
export const documentTypeIcon = {
  bloodReport: FlaskConical,
  labResult: FlaskConical,
  prescription: Pill,
  dischargeSummary: FileText,
}
