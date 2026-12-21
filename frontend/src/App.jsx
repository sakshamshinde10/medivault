import { Suspense } from 'react'
import { RouterProvider } from 'react-router-dom'
import { AppProviders } from '@/app/providers/AppProviders'
import { router } from '@/app/router'

export default function App() {
  return (
    <AppProviders>
      <Suspense fallback={<div role="status" aria-busy="true" className="mx-auto mt-20 h-40 max-w-md rounded-xl bg-surface" />}>
        <RouterProvider router={router} />
      </Suspense>
    </AppProviders>
  )
}
