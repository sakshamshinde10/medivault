import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useLocation } from 'react-router-dom'
import {
  accessibilitySet,
  languageChanged,
  preferencesReset,
  selectAccessibility,
} from '@/app/store/uiSlice'
import { selectAuth } from '@/features/auth/authSlice'
import { profileApi } from '@/features/profile/profileApi'

const ATTRS = {
  largeText: 'data-a11y-large-text',
  highContrast: 'data-a11y-high-contrast',
  screenReader: 'data-a11y-screen-reader',
  hearingSupport: 'data-a11y-hearing-support',
  mobilitySupport: 'data-a11y-mobility-support',
}

/**
 * Centralized patient accessibility & language hydrator.
 * 1. Fetches saved preferences from MongoDB when a patient logs in.
 * 2. Applies data-a11y-* attributes on <html> ONLY inside the patient portal (/app/*),
 *    so the Doctor Panel and public routes are never unexpectedly altered.
 * 3. Clears attributes automatically on logout or role switch.
 */
export function AccessibilitySync() {
  const dispatch = useDispatch()
  const { user, verified } = useSelector(selectAuth)
  const accessibility = useSelector(selectAccessibility)
  const { pathname } = useLocation()
  const isPatient = verified && user?.role === 'patient'
  const inPatientPortal = pathname.startsWith('/app')

  const { data } = profileApi.endpoints.getPreferences.useQueryState()
  const prefs = isPatient ? data ?? user.preferences : null

  // Hydrate Redux from persisted DB preferences whenever patient session loads.
  useEffect(() => {
    if (!isPatient) {
      dispatch(preferencesReset())
      return
    }
    if (!prefs) return
    if (prefs.preferredLanguage) dispatch(languageChanged(prefs.preferredLanguage))
    dispatch(accessibilitySet(prefs.accessibility ?? []))
  }, [isPatient, prefs, dispatch])

  // Apply or clear DOM attributes strictly scoped to the patient portal.
  useEffect(() => {
    const root = document.documentElement
    const active = isPatient && inPatientPortal ? accessibility : []
    for (const [key, attr] of Object.entries(ATTRS)) {
      if (active.includes(key)) {
        root.setAttribute(attr, 'true')
      } else {
        root.removeAttribute(attr)
      }
    }
    return () => {
      for (const attr of Object.values(ATTRS)) root.removeAttribute(attr)
    }
  }, [isPatient, inPatientPortal, accessibility])

  return null
}
