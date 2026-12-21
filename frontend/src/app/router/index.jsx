import { createBrowserRouter } from 'react-router-dom'
import { RootLayout } from '@/components/layout/RootLayout'
import { ROLES } from '@/lib/constants'
import { GuestOnly, RequireAuth } from './guards'
import { RequireProfile } from './RequireProfile'
import {
  LegacyShareRedirect,
  AboutPage,
  AssistantPage,
  DashboardPage,
  DocumentReviewPage,
  DocumentsPage,
  PatientPrescriptionsPage,
  AuditPage,
  ClinicalDocPage,
  ClinicalDocsPage,
  ConsultationEditorPage,
  ConsultationsPage,
  DoctorDashboardPage,
  DoctorPatientsPage,
  DoctorProfilePage,
  FollowUpsPage,
  LabOrderPage,
  LabOrdersPage,
  PrescriptionEditorPage,
  PrescriptionsPage,
  DoctorSharePage,
  FeaturesPage,
  HomePage,
  HowItWorksPage,
  AuthLayout,
  AppShell,
  DoctorShell,
  PublicLayout,
  ForgotPasswordPage,
  ResetPasswordPage,
  LoginPage,
  RegisterPage,
  NotFoundPage,
  PassportPage,
  ProfilePage,
  SecurityPage,
  SettingsPage,
  SharePage,
  TimelinePage,
} from './lazyPages'

/*
 * Route groups are added step by step:
 *   public  (Step 2)    /features /how-it-works /security /about
 *   auth    (Step 3)    /login /register  + role guards
 *   patient (Steps 4-9) /app/*
 *   doctor  (Step 8)    /doctor/*
 */
export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      {
        element: <PublicLayout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'features', element: <FeaturesPage /> },
          { path: 'how-it-works', element: <HowItWorksPage /> },
          { path: 'security', element: <SecurityPage /> },
          { path: 'about', element: <AboutPage /> },
        ],
      },
      {
        element: <GuestOnly />,
        children: [
          {
            element: <AuthLayout />,
            children: [
              { path: 'login', element: <LoginPage /> },
              { path: 'register', element: <RegisterPage /> },
              { path: 'forgot-password', element: <ForgotPasswordPage /> },
            ],
          },
        ],
      },
      {
        element: <AuthLayout />,
        children: [{ path: 'reset-password', element: <ResetPasswordPage /> }],
      },
      {
        element: <RequireAuth role={ROLES.PATIENT} />,
        children: [
          {
            path: 'app',
            element: <AppShell />,
            children: [
              { path: 'profile', element: <ProfilePage /> },
              {
                element: <RequireProfile />,
                children: [
                  { index: true, element: <DashboardPage /> },
                  { path: 'passport', element: <PassportPage /> },
                  { path: 'assistant', element: <AssistantPage /> },
                  { path: 'share', element: <SharePage /> },
                  { path: 'settings', element: <SettingsPage /> },
                  { path: 'timeline', element: <TimelinePage /> },
                  { path: 'documents', element: <DocumentsPage /> },
                  { path: 'prescriptions', element: <PatientPrescriptionsPage /> },
                  { path: 'documents/:documentId', element: <DocumentReviewPage /> },
                ],
              },
            ],
          },
        ],
      },
      {
        element: <RequireAuth role={ROLES.DOCTOR} />,
        children: [
          {
            path: 'doctor',
            element: <DoctorShell />,
            children: [
              { index: true, element: <DoctorDashboardPage /> },
              { path: 'patients', element: <DoctorPatientsPage /> },
              { path: 'view/:sessionId', element: <DoctorSharePage /> },
              { path: 'shares/:shareId', element: <LegacyShareRedirect /> },
              { path: 'shares/:shareId/consultations/new', element: <ConsultationEditorPage /> },
              { path: 'consultations', element: <ConsultationsPage /> },
              { path: 'consultations/new', element: <ConsultationEditorPage /> },
              { path: 'consultations/:id', element: <ConsultationEditorPage /> },
              { path: 'prescriptions', element: <PrescriptionsPage /> },
              { path: 'prescriptions/new', element: <PrescriptionEditorPage /> },
              { path: 'prescriptions/:id', element: <PrescriptionEditorPage /> },
              { path: 'lab-orders', element: <LabOrdersPage /> },
              { path: 'lab-orders/:id', element: <LabOrderPage /> },
              { path: 'follow-ups', element: <FollowUpsPage /> },
              { path: 'documents', element: <ClinicalDocsPage /> },
              { path: 'documents/:id', element: <ClinicalDocPage /> },
              { path: 'audit', element: <AuditPage /> },
              { path: 'profile', element: <DoctorProfilePage /> },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
