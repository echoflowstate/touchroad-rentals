import { beforeEach, describe, expect, it, vi } from 'vitest'

const fake = vi.hoisted(() => {
  const opened: { name: string; consistency?: string }[] = []
  const data = new Map<string, Map<string, string>>()
  const getStore = vi.fn((options: { name: string; consistency?: string }) => {
    opened.push({ ...options })
    const bucket = data.get(options.name) ?? new Map<string, string>()
    data.set(options.name, bucket)
    return {
      get: async (key: string) => (bucket.has(key) ? JSON.parse(bucket.get(key) as string) : null),
      setJSON: async (key: string, value: unknown) => {
        bucket.set(key, JSON.stringify(value))
        return { modified: true }
      },
      delete: async (key: string) => {
        bucket.delete(key)
      },
      list: async ({ prefix = '' }: { prefix?: string } = {}) => ({
        blobs: [...bucket.keys()].filter((key) => key.startsWith(prefix)).map((key) => ({ key, etag: 'e' })),
        directories: [],
      }),
    }
  })
  return { opened, data, getStore }
})

vi.mock('@netlify/blobs', () => ({ getStore: fake.getStore }))

import { blobStores } from './blobs'

describe('the Netlify Blobs adapter', () => {
  beforeEach(() => {
    fake.opened.length = 0
    fake.data.clear()
    fake.getStore.mockClear()
  })

  it('opens each store under the deploy context with strong consistency, once, on first use', async () => {
    const stores = blobStores('deploy-preview')
    expect(fake.getStore).not.toHaveBeenCalled()
    await stores.requests.setJSON('req/x', { a: 1 })
    await stores.requests.getJSON('req/x')
    await stores.fleet.getJSON('rules')
    await stores.private.list('push/')
    expect(fake.opened).toEqual([
      { name: 'tr-deploy-preview-requests', consistency: 'strong' },
      { name: 'tr-deploy-preview-fleet', consistency: 'strong' },
      { name: 'tr-deploy-preview-private', consistency: 'strong' },
    ])
  })

  it('keeps production, previews and local runs apart', async () => {
    await blobStores('production').requests.setJSON('req/live', { live: true })
    await blobStores('deploy-preview').requests.setJSON('req/preview', { live: false })
    await blobStores(undefined).requests.setJSON('req/local', { live: false })
    expect([...fake.data.keys()].sort()).toEqual(['tr-deploy-preview-requests', 'tr-dev-requests', 'tr-production-requests'])
    expect(await blobStores('production').requests.list('req/')).toEqual(['req/live'])
    expect(await blobStores('deploy-preview').requests.getJSON('req/live')).toBeNull()
  })

  it('reads JSON, answers null for a missing key, lists a prefix in order and deletes', async () => {
    const { fleet } = blobStores('dev')
    expect(await fleet.getJSON('rules')).toBeNull()
    await fleet.setJSON('car/b', { n: 2 })
    await fleet.setJSON('car/a', { n: 1 })
    await fleet.setJSON('rules', { gap: 1 })
    expect(await fleet.getJSON('car/a')).toEqual({ n: 1 })
    expect(await fleet.list('car/')).toEqual(['car/a', 'car/b'])
    await fleet.delete('car/a')
    expect(await fleet.list('car/')).toEqual(['car/b'])
  })
})
