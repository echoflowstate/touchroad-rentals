/**
 * JSON responses, the one error shape, and reading request bodies.
 * Every answer is JSON with Cache-Control: no-store. Errors are exactly
 *   { error: { code, message, field? } }
 * with the status from API_ERRORS.
 * Owner: ENGINE-API.
 */
import { API_ERRORS, type ApiErrorBody, type ApiErrorCode } from '../shared/api'

const BASE_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
}

/** Bodies larger than this are refused before parsing. */
export const MAX_BODY_CHARS = 32 * 1024

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...BASE_HEADERS, ...headers } })
}

/** A refusal with a code from the API table. Routes throw it; the router answers it. */
export class ApiFailure extends Error {
  readonly code: ApiErrorCode
  readonly field: string | undefined
  readonly headers: Record<string, string>

  constructor(code: ApiErrorCode, message: string, field?: string, headers: Record<string, string> = {}) {
    super(message)
    this.name = 'ApiFailure'
    this.code = code
    this.field = field
    this.headers = headers
  }
}

export function errorResponse(
  code: ApiErrorCode,
  message: string,
  field?: string,
  headers: Record<string, string> = {},
): Response {
  const body: ApiErrorBody = { error: field === undefined ? { code, message } : { code, message, field } }
  return json(body, API_ERRORS[code], headers)
}

const UNREADABLE = 'We could not read that request.'

/** The body as parsed JSON. Too large or not JSON: 400 BAD_JSON. */
export async function readJSON(req: Request): Promise<unknown> {
  const declared = Number(req.headers.get('content-length') ?? '0')
  if (declared > MAX_BODY_CHARS) throw new ApiFailure('BAD_JSON', UNREADABLE)
  const text = await req.text()
  if (text.length > MAX_BODY_CHARS) throw new ApiFailure('BAD_JSON', UNREADABLE)
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw new ApiFailure('BAD_JSON', UNREADABLE)
  }
}

/** The value as a plain object, or null for arrays, primitives and null. */
export function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}
