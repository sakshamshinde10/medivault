import { useCallback } from 'react'
import { useDispatch } from 'react-redux'
import { toastAdded } from '@/app/store/uiSlice'

/** Short confirmation toasts for saved, signed and issued actions. */
export function useNotify() {
  const dispatch = useDispatch()
  return useCallback((title, tone = 'success') => dispatch(toastAdded({ title, tone })), [dispatch])
}
