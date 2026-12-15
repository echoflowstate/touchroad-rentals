/**
 * The one function: every /api/* route. Owner: ENGINE-API.
 * Thin wrapper: builds the stores for this deploy context and hands the
 * request to the router in src/server.
 */
import type { Config, Context } from '@netlify/functions'

export default async (_req: Request, _context: Context): Promise<Response> => {
  return new Response(JSON.stringify({ error: { code: 'SERVER', message: 'Not built yet.' } }), {
    status: 500,
    headers: { 'Content-Type': 'application/json' },
  })
}

export const config: Config = {
  path: '/api/*',
}
