import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { siteConfig } from '../site.config'
import { SIGN_IN_TEXT } from './SignIn'
import { apiError, mockApi, renderOwner, signedInRoutes, stateFor } from './test/kit'

afterEach(() => {
  vi.unstubAllGlobals()
})

const OUT = { 'GET /api/owner/session': { body: { signedIn: false, configured: true } } }

describe('sign in', () => {
  it('says sign-in is closed when the passcode is not set, and shows no field', async () => {
    mockApi({ 'GET /api/owner/session': { body: { signedIn: false, configured: false } } })
    renderOwner()
    expect(await screen.findByText(SIGN_IN_TEXT.closed)).toBeInTheDocument()
    expect(SIGN_IN_TEXT.closed).toBe('Sign-in is closed: the owner passcode is not set on the site yet.')
    expect(screen.queryByLabelText('Passcode')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull()
  })

  it('offers one passcode field when sign-in is open', async () => {
    mockApi(OUT)
    renderOwner()
    const field = await screen.findByLabelText('Passcode')
    expect(field).toHaveAttribute('type', 'password')
    expect(field).toHaveAttribute('autocomplete', 'current-password')
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled()
  })

  it('says a wrong passcode plainly and stays on sign in', async () => {
    const user = userEvent.setup()
    const api = mockApi({ ...OUT, 'POST /api/owner/login': apiError(401, 'WRONG_PASSCODE', 'Wrong.') })
    renderOwner()
    await user.type(await screen.findByLabelText('Passcode'), 'not-it')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('That passcode is not right.')
    expect(api.sent('POST', '/api/owner/login')[0].body).toEqual({ passcode: 'not-it' })
    expect(screen.queryByRole('navigation', { name: 'Owner' })).toBeNull()
  })

  it('says too many tries plainly', async () => {
    const user = userEvent.setup()
    mockApi({ ...OUT, 'POST /api/owner/login': apiError(429, 'TOO_MANY_TRIES', 'Slow down.') })
    renderOwner()
    await user.type(await screen.findByLabelText('Passcode'), 'again')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many tries. Wait 15 minutes and try again.')
  })

  it('says when the server cannot be reached', async () => {
    const user = userEvent.setup()
    mockApi(OUT)
    renderOwner()
    const field = await screen.findByLabelText('Passcode')
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))))
    await user.type(field, 'code')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(SIGN_IN_TEXT.network)
  })

  it('signs in and opens on Requests with the tab bar', async () => {
    const user = userEvent.setup()
    let signedIn = false
    mockApi({
      ...signedInRoutes(stateFor(), []),
      'GET /api/owner/session': () => ({ body: { signedIn, configured: true } }),
      'POST /api/owner/login': () => {
        signedIn = true
        return { body: { signedIn: true, configured: true } }
      },
    })
    renderOwner()
    await user.type(await screen.findByLabelText('Passcode'), 'right')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Requests' })).toBeInTheDocument()
    const tabs = screen.getByRole('navigation', { name: 'Owner' })
    expect([...tabs.querySelectorAll('a')].map((a) => a.textContent)).toEqual([
      'Requests',
      'Calendar',
      'Cars',
      'Rules',
      'Reviews',
      'Alerts',
    ])
  })

  it('goes back to sign in when a later call answers 401', async () => {
    mockApi({
      ...signedInRoutes(stateFor(), []),
      'GET /api/owner/requests': apiError(401, 'UNAUTHORIZED', 'Sign in.'),
    })
    renderOwner()
    expect(await screen.findByLabelText('Passcode')).toBeInTheDocument()
    expect(screen.getByText(SIGN_IN_TEXT.expired)).toBeInTheDocument()
  })

  it('signs out with the server and returns to sign in', async () => {
    const user = userEvent.setup()
    const api = mockApi({ ...signedInRoutes(stateFor(), []), 'POST /api/owner/logout': { body: { ok: true } } })
    renderOwner()
    await user.click(await screen.findByRole('button', { name: 'Sign out' }))
    expect(await screen.findByLabelText('Passcode')).toBeInTheDocument()
    expect(api.sent('POST', '/api/owner/logout')).toHaveLength(1)
  })

  it('shows the logo twice in the shell: top bar and foot', async () => {
    mockApi(signedInRoutes(stateFor(), []))
    renderOwner()
    await screen.findByRole('heading', { level: 1, name: 'Requests' })
    expect(screen.getAllByRole('img', { name: siteConfig.name })).toHaveLength(2)
  })
})

describe('the page head while on /owner', () => {
  beforeEach(() => {
    document.head.innerHTML =
      '<link rel="manifest" href="/site.webmanifest"><link rel="apple-touch-icon" href="/apple-touch-icon.png">'
  })

  it('installs as its own app, says noindex, and puts everything back after', async () => {
    mockApi({ 'GET /api/owner/session': { body: { signedIn: false, configured: true } } })
    const view = renderOwner()
    await screen.findByLabelText('Passcode')
    const head = document.head
    expect(head.querySelector('link[rel="manifest"]')).toHaveAttribute('href', '/owner.webmanifest')
    expect(head.querySelector('link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/owner-apple-touch-icon.png')
    expect(head.querySelector('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes')
    expect(head.querySelector('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', siteConfig.ownerAppName)
    expect(head.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex')

    view.unmount()
    await waitFor(() => expect(head.querySelector('link[rel="manifest"]')).toHaveAttribute('href', '/site.webmanifest'))
    expect(head.querySelector('link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/apple-touch-icon.png')
    expect(head.querySelector('meta[name="robots"]')).toBeNull()
    expect(head.querySelector('meta[name="apple-mobile-web-app-title"]')).toBeNull()
  })
})
