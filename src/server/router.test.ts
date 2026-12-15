import { describe, expect, it, vi } from 'vitest'
import { API } from '../shared/api'
import { CUSTOMER, errorOf, kit } from './test/kit'

describe('the router', () => {
  it('an unknown path is 404 NOT_FOUND in the error shape', async () => {
    const t = kit()
    for (const path of ['/api', '/api/nothing', '/api/owner', '/api/state/extra', '/api/owner/requests/a/b/c', '/elsewhere']) {
      const res = await t.call('GET', path)
      expect(res.status).toBe(404)
      expect(res.headers.get('content-type')).toBe('application/json')
      expect(await res.json()).toEqual({ error: { code: 'NOT_FOUND', message: expect.any(String) } })
    }
  })

  it('a known path with the wrong method is 405 and names the methods it takes', async () => {
    const t = kit()
    const res = await t.call('POST', API.state)
    expect(await errorOf(res.clone())).toMatchObject({ status: 405, code: 'METHOD_NOT_ALLOWED' })
    expect(res.headers.get('allow')).toBe('GET')
    expect((await t.call('GET', API.requests)).headers.get('allow')).toBe('POST')
    expect((await t.call('GET', API.ownerRequest('E'.repeat(43)))).headers.get('allow')).toBe('DELETE')
    expect((await t.call('GET', API.stripeWebhook)).status).toBe(405)
    expect((await t.call('HEAD', API.state)).status).toBe(405)
  })

  it('takes a trailing slash as the same route', async () => {
    const t = kit()
    expect((await t.call('GET', '/api/state/')).status).toBe(200)
  })

  it('a thrown error is 500 SERVER with a plain message: no stack, and no customer details in the log', async () => {
    const t = kit()
    const input = await t.input()
    t.stores.requests.setJSON = async () => {
      throw new TypeError(`could not write ${CUSTOMER.email}`)
    }
    const logged: string[] = []
    const spy = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      logged.push(args.map(String).join(' '))
    })
    const res = await t.call('POST', API.requests, { body: input })
    spy.mockRestore()

    expect(res.status).toBe(500)
    const text = await res.text()
    expect(JSON.parse(text)).toEqual({ error: { code: 'SERVER', message: expect.any(String) } })
    expect(text).not.toContain('could not write')
    expect(text).not.toContain('TypeError')
    expect(logged).toEqual(['[api] SERVER POST /api/requests TypeError'])
    for (const detail of Object.values(CUSTOMER)) expect(logged.join('\n')).not.toContain(detail)
  })

  it('a failing store on the owner gate also answers 500, never a pass', async () => {
    const t = kit()
    const cookie = await t.signIn()
    t.stores.private.getJSON = async () => {
      throw new Error('store offline')
    }
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await t.call('GET', API.ownerRequests, { cookie })
    spy.mockRestore()
    expect(await errorOf(res)).toMatchObject({ status: 500, code: 'SERVER' })
  })
})
