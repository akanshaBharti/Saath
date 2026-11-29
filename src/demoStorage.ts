import type { ActivityRecord } from './types'

export const activityStorageKey = 'saath_activity'

const demoStorageKeys = [
  'saath_setup_complete',
  'saath_authenticated',
  'saath_contacts_imported',
  activityStorageKey,
  'saath_language',
  'saath_contacts',
]

export function clearDemoState() {
  demoStorageKeys.forEach((key) => localStorage.removeItem(key))
}

export function readSavedActivity(): ActivityRecord[] {
  try {
    const saved = localStorage.getItem(activityStorageKey)
    if (!saved) return []

    const parsed = JSON.parse(saved) as ActivityRecord[]
    return Array.isArray(parsed)
      ? parsed.filter((item) => (
        item
        && typeof item.id === 'number'
        && typeof item.title === 'string'
        && typeof item.detail === 'string'
      ))
      : []
  } catch {
    return []
  }
}
