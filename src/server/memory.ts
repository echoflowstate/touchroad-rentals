/**
 * In-memory stores with the same KV surface as Netlify Blobs. Values go
 * through JSON on the way in and out, as they do in Blobs, so a caller never
 * shares an object with the store. Used by the tests.
 * Owner: ENGINE-API.
 */
import type { KV, Stores } from './storage'

export function memoryKV(): KV {
  const data = new Map<string, string>()
  return {
    async getJSON<T>(key: string): Promise<T | null> {
      const text = data.get(key)
      return text === undefined ? null : (JSON.parse(text) as T)
    },
    async setJSON(key: string, value: unknown): Promise<void> {
      data.set(key, JSON.stringify(value))
    },
    async delete(key: string): Promise<void> {
      data.delete(key)
    },
    async list(prefix: string): Promise<string[]> {
      return [...data.keys()].filter((key) => key.startsWith(prefix)).sort()
    },
  }
}

export function memoryStores(): Stores {
  return { requests: memoryKV(), fleet: memoryKV(), private: memoryKV() }
}
