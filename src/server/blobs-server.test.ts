/**
 * The Blobs adapter against a local Netlify Blobs server and the real client,
 * the way a deployed function reaches its stores.
 * Owner: ENGINE-API.
 */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { getStore } from '@netlify/blobs'
import { BlobsServer } from '@netlify/blobs/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { blobStores } from './blobs'

const TOKEN = 'blobs-server-test-token'
const savedContext = process.env.NETLIFY_BLOBS_CONTEXT
let server: BlobsServer
let directory: string

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'tr-engine-api-blobs-'))
  server = new BlobsServer({ directory, token: TOKEN })
  const { port } = await server.start()
  const url = `http://127.0.0.1:${port}`
  const context = { edgeURL: url, uncachedEdgeURL: url, siteID: 'blobs-server-test', token: TOKEN }
  process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify(context)).toString('base64')
})

afterAll(async () => {
  if (savedContext === undefined) delete process.env.NETLIFY_BLOBS_CONTEXT
  else process.env.NETLIFY_BLOBS_CONTEXT = savedContext
  await server.stop()
  await rm(directory, { recursive: true, force: true })
})

describe('the Blobs adapter on a Blobs server', () => {
  it('round-trips JSON, answers null for a missing key, lists one prefix across slashes, and deletes', async () => {
    const { requests } = blobStores('deploy-preview')
    expect(await requests.getJSON('req/missing')).toBeNull()
    await requests.setJSON('req/b', { n: 2 })
    await requests.setJSON('req/a', { n: 1, inner: { ok: true } })
    await requests.setJSON('rate/login/abc', { count: 1 })
    expect(await requests.getJSON('req/a')).toEqual({ n: 1, inner: { ok: true } })
    expect(await requests.list('req/')).toEqual(['req/a', 'req/b'])
    await requests.delete('req/a')
    await requests.delete('req/never-there')
    expect(await requests.list('req/')).toEqual(['req/b'])
    expect(await requests.getJSON('req/a')).toBeNull()
  })

  it('names each store for its deploy context, so production data stays in tr-production-*', async () => {
    await blobStores('production').fleet.setJSON('rules', { live: true })
    await blobStores('deploy-preview').fleet.setJSON('rules', { live: false })
    const read = (name: string) => getStore({ name, consistency: 'strong' }).get('rules', { type: 'json' })
    expect(await read('tr-production-fleet')).toEqual({ live: true })
    expect(await read('tr-deploy-preview-fleet')).toEqual({ live: false })
    expect(await blobStores('branch-deploy').fleet.getJSON('rules')).toBeNull()
  })
})
