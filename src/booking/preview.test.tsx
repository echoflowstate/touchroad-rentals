import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { siteConfig } from '../site.config'
import { findSent, mockFetch, planTrip, renderSheet } from './testkit'

/* The preview switch read live, so each test can turn it on or off. */
const preview = vi.hoisted(() => ({ on: true }))
vi.mock('../site.config', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../site.config')>()
  const config = new Proxy(actual.siteConfig, {
    get: (target, key, receiver) => (key === 'preview' ? preview.on : Reflect.get(target, key, receiver)),
  })
  return { ...actual, siteConfig: config }
})

async function sendOne() {
  planTrip()
  const api = mockFetch({})
  const user = userEvent.setup()
  renderSheet()
  await user.click(screen.getByRole('button', { name: 'Next' }))
  await user.type(screen.getByLabelText('Name'), 'Sam Rivers')
  await user.type(screen.getByLabelText('Mobile'), '2025550134')
  await user.type(screen.getByLabelText('Email'), 'sam@example.com')
  await user.click(screen.getByRole('radio', { name: 'Apple Pay' }))
  await user.click(screen.getByRole('button', { name: 'Next' }))
  await user.click(screen.getByRole('button', { name: 'Send request' }))
  await findSent()
  return new URLSearchParams(api.alerts()[0].body)
}

afterEach(() => {
  vi.unstubAllGlobals()
  window.localStorage.clear()
  window.sessionStorage.clear()
  preview.on = true
})

describe('the preview switch on the sent screen and the alert', () => {
  it('while preview is on: shows the test-request note and the subject starts with [Preview]', async () => {
    preview.on = true
    const form = await sendOne()
    expect(screen.getByText(siteConfig.copy.sentPreviewNote)).toBeInTheDocument()
    expect(form.get('subject')?.startsWith('[Preview] ')).toBe(true)
  })

  it('with preview off: no test-request note and no [Preview] in the subject', async () => {
    preview.on = false
    const form = await sendOne()
    expect(screen.queryByText(siteConfig.copy.sentPreviewNote)).toBeNull()
    expect(form.get('subject')).not.toContain('[Preview]')
    expect(form.get('subject')).toMatch(/^New request /)
  })
})
