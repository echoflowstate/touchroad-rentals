/**
 * The one fetch wrapper. JSON in, JSON out, typed errors.
 * Used by src/client/api.ts (public, BOOKING), src/owner/api.ts (OWNER) and
 * src/state/live.tsx. Never logs bodies: they can hold customer details.
 */
import { API_ERRORS, type ApiErrorBody, type ApiErrorCode } from '../shared/api'

export class ApiError extends Error {
  readonly code: ApiErrorCode | 'NETWORK'
  readonly status: number
  readonly field?: string
  constructor(code: ApiErrorCode | 'NETWORK', message: string, status: number, field?: string) {
    super(message)
    this.code = code
    this.status = status
    this.field = field
  }
}

function isErrorBody(value: unknown): value is ApiErrorBody {
  return (
    !!value &&
    typeof value === 'object' &&
    'error' in value &&
    !!(value as ApiErrorBody).error &&
    typeof (value as ApiErrorBody).error.code === 'string'
  )
}

export async function apiFetch<T>(
  path: string,
  init: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, {
      method: init.method ?? 'GET',
      headers: init.body === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      credentials: 'same-origin',
      cache: 'no-store',
      signal: init.signal,
    })
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error
    throw new ApiError('NETWORK', 'We could not reach the server.', 0)
  }
  let data: unknown = null
  const text = await response.text().catch(() => '')
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }
  if (!response.ok) {
    if (isErrorBody(data)) {
      const { code, message, field } = data.error
      throw new ApiError(code in API_ERRORS ? code : 'SERVER', message, response.status, field)
    }
    throw new ApiError('SERVER', 'Something went wrong on our side.', response.status)
  }
  if (data === null) throw new ApiError('SERVER', 'The server sent an empty answer.', response.status)
  return data as T
}
