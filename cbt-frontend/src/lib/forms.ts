import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { ApiError } from '@/api/http'

/**
 * Puts server validation messages on the matching fields.
 * Returns a message for a form-level alert, or null when the fields already say it all.
 */
export function applyServerError<T extends FieldValues>(error: unknown, setError: UseFormSetError<T>): string | null {
  if (error instanceof ApiError) {
    if (error.fieldErrors && Object.keys(error.fieldErrors).length) {
      for (const [field, message] of Object.entries(error.fieldErrors)) setError(field as Path<T>, { type: 'server', message })
      return null
    }
    return error.message
  }
  return 'Something went wrong. Please try again.'
}

export const errorMessage = (error: unknown) => (error instanceof ApiError ? error.message : 'Something went wrong. Please try again.')
