import { ROLES } from '@/lib/constants'

/** Where each role lands after signing in. */
export const homeForRole = (role) => (role === ROLES.DOCTOR ? '/doctor' : '/app')
