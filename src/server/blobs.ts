/**
 * The Netlify Blobs adapter: the three stores of ./storage.ts, named for the
 * deploy context and read with strong consistency, wrapped as KV. Production
 * data only ever lives in tr-production-*.
 * A store is opened on first use, so a missing Blobs environment surfaces
 * inside the router (a JSON 500), not before it.
 * Owner: ENGINE-API.
 */
import { getStore, type Store } from '@netlify/blobs'
import { storeName, type KV, type StoreName, type Stores } from './storage'

function blobKV(name: StoreName, deployContext: string | undefined): KV {
  let store: Store | null = null
  const open = (): Store => (store ??= getStore({ name: storeName(name, deployContext), consistency: 'strong' }))
  return {
    async getJSON<T>(key: string): Promise<T | null> {
      const value: unknown = await open().get(key, { type: 'json' })
      return value === null || value === undefined ? null : (value as T)
    },
    async setJSON(key: string, value: unknown): Promise<void> {
      await open().setJSON(key, value)
    },
    async delete(key: string): Promise<void> {
      await open().delete(key)
    },
    async list(prefix: string): Promise<string[]> {
      const { blobs } = await open().list({ prefix })
      return blobs.map((blob) => blob.key).sort()
    },
  }
}

export function blobStores(deployContext: string | undefined): Stores {
  return {
    requests: blobKV('requests', deployContext),
    fleet: blobKV('fleet', deployContext),
    private: blobKV('private', deployContext),
  }
}
