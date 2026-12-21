import { createElement, lazy } from 'react'

// A protected reload can warm its matched shell and page while the server verifies the session.
// The wrapper reuses a resolved module directly, so it doesn't suspend a second time.
function preloadable(load) {
  let Module
  let promise
  const preload = () => {
    promise ??= load().then((module) => {
      Module = module.default
      return module
    }).catch((error) => {
      promise = undefined
      throw error
    })
    return promise
  }
  const LazyPage = lazy(preload)
  function Page(props) {
    return createElement(Module ?? LazyPage, props)
  }
  return Object.assign(Page, { preload })
}

// Every page is code-split. Later steps add their pages here.
export const HomePage = lazy(() => import('@/pages/public/HomePage'))
export const HowItWorksPage = lazy(() => import('@/pages/public/HowItWorksPage'))
export const FeaturesPage = lazy(() => import('@/pages/public/FeaturesPage'))
export const SecurityPage = lazy(() => import('@/pages/public/SecurityPage'))
export const AboutPage = lazy(() => import('@/pages/public/AboutPage'))
export const NotFoundPage = lazy(() => import('@/pages/public/NotFoundPage'))
export const AuthLayout = lazy(() => import('@/components/layout/AuthLayout'))
export const LoginPage = lazy(() => import('@/pages/public/LoginPage'))
export const RegisterPage = lazy(() => import('@/pages/public/RegisterPage'))
export const ForgotPasswordPage = lazy(() => import('@/pages/public/ForgotPasswordPage'))
export const ResetPasswordPage = lazy(() => import('@/pages/public/ResetPasswordPage'))
export const AppShell = preloadable(() => import('@/components/layout/AppShell').then((m) => ({ default: m.AppShell })))
export const DoctorShell = preloadable(() => import('@/components/layout/DoctorShell').then((m) => ({ default: m.DoctorShell })))
export const PublicLayout = lazy(() => import('@/components/layout/PublicLayout').then((m) => ({ default: m.PublicLayout })))
export const DashboardPage = preloadable(() => import('@/pages/patient/DashboardPage'))
export const DocumentsPage = lazy(() => import('@/pages/patient/DocumentsPage'))
export const PatientPrescriptionsPage = lazy(() => import('@/pages/patient/PrescriptionsPage'))
export const DocumentReviewPage = lazy(() => import('@/pages/patient/DocumentReviewPage'))
export const TimelinePage = lazy(() => import('@/pages/patient/TimelinePage'))
export const PassportPage = lazy(() => import('@/pages/patient/PassportPage'))
export const AssistantPage = lazy(() => import('@/pages/patient/AssistantPage'))
export const SharePage = lazy(() => import('@/pages/patient/SharePage'))
export const DoctorSharePage = lazy(() => import('@/pages/doctor/DoctorSharePage'))
export const SettingsPage = lazy(() => import('@/pages/patient/SettingsPage'))
export const DoctorDashboardPage = preloadable(() => import('@/pages/doctor/DoctorDashboardPage'))
export const DoctorPatientsPage = lazy(() => import('@/pages/doctor/DoctorPatientsPage'))
export const ConsultationsPage = lazy(() => import('@/pages/doctor/ConsultationsPage'))
export const ConsultationEditorPage = lazy(() => import('@/pages/doctor/ConsultationEditorPage'))
export const PrescriptionsPage = lazy(() => import('@/pages/doctor/PrescriptionsPage'))
export const PrescriptionEditorPage = lazy(() => import('@/pages/doctor/PrescriptionEditorPage'))
export const LabOrdersPage = lazy(() => import('@/pages/doctor/LabOrdersPage'))
export const LabOrderPage = lazy(() => import('@/pages/doctor/LabOrderPage'))
export const FollowUpsPage = lazy(() => import('@/pages/doctor/FollowUpsPage'))
export const ClinicalDocsPage = lazy(() => import('@/pages/doctor/ClinicalDocsPage'))
export const ClinicalDocPage = lazy(() => import('@/pages/doctor/ClinicalDocPage'))
export const AuditPage = lazy(() => import('@/pages/doctor/AuditPage'))
export const DoctorProfilePage = lazy(() => import('@/pages/doctor/DoctorProfilePage'))
export const ProfilePage = lazy(() => import('@/pages/patient/ProfilePage'))
export const LegacyShareRedirect = lazy(() => import('@/features/viewing/LegacyShareRedirect'))
