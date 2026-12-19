import { createBrowserRouter } from 'react-router-dom'
import { RootLayout } from '@/components/layout/RootLayout'
import { AppShell } from '@/components/layout/AppShell'
import { DoctorShell } from '@/components/layout/DoctorShell'
import { PublicLayout } from '@/components/layout/PublicLayout'
import { ROLES } from '@/lib/constants'
import { GuestOnly, RequireAuth } from './guards'
import { RequireProfile } from './RequireProfile'
import {
  AboutPage,
  AssistantPage,
  DashboardPage,
  DesignSystemPage,
  DocumentReviewPage,
  DocumentsPage,
  DoctorHomePage,
  DoctorSharePage,
  FeaturesPage,
  HomePage,
  HowItWorksPage,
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
          { path: 'login', element: <LoginPage /> },
          { path: 'register', element: <RegisterPage /> },
        ],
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
              { index: true, element: <DoctorHomePage /> },
              { path: 'shares/:shareId', element: <DoctorSharePage /> },
            ],
          },
        ],
      },
      // Internal reference page, development builds only.
      ...(import.meta.env.DEV ? [{ path: 'design', element: <DesignSystemPage /> }] : []),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
