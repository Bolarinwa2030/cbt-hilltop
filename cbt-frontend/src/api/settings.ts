import type { SchoolSettings } from '@/types/domain'
import { http } from './http'

export const settingsApi = {
  get: () => http<SchoolSettings>('/settings'),
  update: (input: SchoolSettings) => http<SchoolSettings>('/settings', { method: 'PUT', json: input }),
}
