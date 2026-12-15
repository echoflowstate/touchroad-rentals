/**
 * The one function: every /api/* route. Owner: ENGINE-API.
 * Thin wrapper: builds the stores for this deploy context and hands the
 * request to the router in src/server.
 */
import type { Config, Context } from '@netlify/functions'
import { blobStores } from '../../src/server/blobs'
import { webPushSender } from '../../src/server/push'
import { handle } from '../../src/server/router'

function env(name: string): string | undefined {
  const value = typeof Netlify === 'undefined' ? undefined : Netlify.env.get(name)
  return value ?? process.env[name]
}

export default async (req: Request, context: Context): Promise<Response> =>
  handle(req, {
    stores: blobStores(context.deploy?.context),
    env,
    ip: context.ip,
    now: () => new Date(),
    push: webPushSender,
  })

export const config: Config = {
  path: '/api/*',
}
