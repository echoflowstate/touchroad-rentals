/**
 * The storage layout. Netlify Blobs, three stores, names carrying the deploy
 * context so deploy previews, branch deploys and local runs never touch
 * production data.
 * Owner: ENGINE-API.
 *
 *   tr-<context>-requests   (strong consistency)
 *     req/<id>              BookingRequest JSON. Customer details live only here.
 *
 *   tr-<context>-fleet      (strong consistency)
 *     car/<carId>           CarSettings JSON (absent = defaults from src/data/fleet.ts)
 *     days/<carId>          DayMarks JSON { taken: ISODate[], prices: { [date]: cents } }
 *     rules                 DiscountRules JSON (absent = DEFAULT_RULES)
 *     reviews-hidden        string[] of review ids
 *
 *   tr-<context>-private    (strong consistency; never served)
 *     cookie-secret         { secret: base64url } created on first use
 *     vapid                 { publicKey, privateKey } created on first use
 *     push/<sha256(endpoint)>  PushSubscriptionJSONShape + { createdAt }
 *     rate/<bucket>/<sha256(ip)>  { count, resetAt } for login tries and public writes
 *
 * <context> is context.deploy.context ('production', 'deploy-preview',
 * 'branch-deploy', 'dev'), lower-cased and reduced to [a-z0-9-]; 'dev' when
 * unknown. Production data is only ever in tr-production-*.
 */

/** The minimal key-value surface the server needs. Blobs in production, memory in tests. */
export interface KV {
  getJSON<T>(key: string): Promise<T | null>
  setJSON(key: string, value: unknown): Promise<void>
  delete(key: string): Promise<void>
  /** Keys with this prefix. */
  list(prefix: string): Promise<string[]>
}

export interface Stores {
  requests: KV
  fleet: KV
  private: KV
}

export type StoreName = keyof Stores

export function storeName(name: StoreName, deployContext: string | undefined): string {
  const ctx = (deployContext || 'dev').toLowerCase().replace(/[^a-z0-9-]/g, '') || 'dev'
  return `tr-${ctx}-${name}`
}

export const KEYS = {
  request: (id: string) => `req/${id}`,
  requestPrefix: 'req/',
  car: (carId: string) => `car/${carId}`,
  days: (carId: string) => `days/${carId}`,
  rules: 'rules',
  reviewsHidden: 'reviews-hidden',
  cookieSecret: 'cookie-secret',
  vapid: 'vapid',
  push: (endpointHash: string) => `push/${endpointHash}`,
  pushPrefix: 'push/',
  rate: (bucket: string, ipHash: string) => `rate/${bucket}/${ipHash}`,
} as const
