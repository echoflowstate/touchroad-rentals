import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sendNotification } = vi.hoisted(() => ({ sendNotification: vi.fn() }))

vi.mock('web-push', async (importOriginal) => {
  const actual = await importOriginal<typeof import('web-push')>()
  return { ...actual, sendNotification }
})

import { WebPushError } from 'web-push'
import { pushTest } from '../shared/messages'
import { webPushSender } from './push'

const subscription = {
  endpoint: 'https://push.example.test/send/phone-a',
  expirationTime: null,
  keys: { p256dh: 'BPhoneA_key-0001', auth: 'authA_0001' },
}
const vapid = { subject: 'mailto:owner', publicKey: 'public-key', privateKey: 'private-key' }

describe('the web-push sender', () => {
  beforeEach(() => sendNotification.mockReset())

  it('sends the payload as JSON with the VAPID details and answers the status', async () => {
    sendNotification.mockResolvedValueOnce({ statusCode: 201, body: '', headers: {} })
    expect(await webPushSender.send(subscription, pushTest(), vapid)).toEqual({ statusCode: 201 })
    const [sentTo, body, options] = sendNotification.mock.calls[0]
    expect(sentTo).toEqual(subscription)
    expect(JSON.parse(body)).toEqual(pushTest())
    expect(options).toMatchObject({ vapidDetails: vapid, urgency: 'high' })
    expect(options.TTL).toBeGreaterThan(0)
    expect(options.timeout).toBeGreaterThan(0)
  })

  it('answers the status the push service refused with (410 means the device is gone)', async () => {
    sendNotification.mockRejectedValueOnce(new WebPushError('Gone', 410, {}, '', subscription.endpoint))
    expect(await webPushSender.send(subscription, pushTest(), vapid)).toEqual({ statusCode: 410 })
  })

  it('passes on a failure to reach the push service', async () => {
    sendNotification.mockRejectedValueOnce(new Error('ECONNRESET'))
    await expect(webPushSender.send(subscription, pushTest(), vapid)).rejects.toThrow('ECONNRESET')
  })
})
