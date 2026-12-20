import { register } from './router'
import './auth.handlers'
import './health.handlers'
import './documents.handlers'
import './passport.handlers'
import './sharing.handlers'
import './viewing'
import './doctor.handlers'
import './profile.handlers'

/* Further handler modules are imported here as features are built. */

register('GET', '/system/ping', () => ({
  ok: true,
  service: 'mock-api',
  time: new Date().toISOString(),
}))
