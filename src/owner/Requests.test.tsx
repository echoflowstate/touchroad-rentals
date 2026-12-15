import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DEPOSIT_LINKS, fill, siteConfig } from '../site.config'
import { moneyExact } from '../shared/format'
import { depositLink, mailtoHref, spotName } from '../shared/messages'
import { DELETE_QUESTION, emailSubject } from './Requests'
import { apiError, makeRequest, mockApi, renderOwner, signedInRoutes, stateFor, type Customer } from './test/kit'

const ALEX: Customer = { name: 'Alex Rivera', mobile: '(202) 555-0142', email: 'alex@example.com', note: 'Lands at 3' }
const SAM: Customer = { name: 'Sam Lee', mobile: '+44 7700 900123', email: 'sam@example.com', note: '' }

afterEach(() => {
  vi.unstubAllGlobals()
})

function group(name: RegExp) {
  return screen.findByRole('region', { name })
}

describe('requests', () => {
  it('lists requests newest first in each group, groups in order', async () => {
    const older = makeRequest(ALEX, { createdAt: '2027-02-18T10:00:00.000Z' })
    const newer = makeRequest(SAM, { createdAt: '2027-02-21T10:00:00.000Z' })
    const newest = makeRequest(ALEX, { createdAt: '2027-02-25T10:00:00.000Z' })
    const paid = makeRequest(SAM, { status: 'paid', createdAt: '2027-02-27T10:00:00.000Z' })
    const confirmed = makeRequest(ALEX, { status: 'confirmed', createdAt: '2027-02-10T10:00:00.000Z' })
    mockApi(signedInRoutes(stateFor(), [older, paid, newest, confirmed, newer]))
    renderOwner()
    const requested = await group(/^Requested/)
    expect(within(requested).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      newest.ref,
      newer.ref,
      older.ref,
    ])
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent?.replace(/\d+$/, ''))
    expect(headings).toEqual(['Requested', 'Confirmed', 'Deposit paid'])
  })

  it('shows what she needs on the card: ref, car, dates, total, deposit, customer', async () => {
    const r = makeRequest(ALEX)
    mockApi(signedInRoutes(stateFor(), [r]))
    renderOwner()
    const card = await screen.findByRole('article', { name: r.ref })
    expect(card).toHaveTextContent('2025 Ford Explorer ST-Line')
    expect(card).toHaveTextContent('Wed, Mar 10 to Sat, Mar 13')
    expect(card).toHaveTextContent('3 days')
    expect(r.quote.total).toBe(15660)
    expect(card).toHaveTextContent(`Total${moneyExact(r.quote.total)}`)
    expect(card).toHaveTextContent(`Deposit${moneyExact(15000)}`)
    expect(card).toHaveTextContent('3+ day discount')
    expect(card).toHaveTextContent('Venmo at pick-up')
    expect(card).toHaveTextContent(ALEX.name)
    expect(card).toHaveTextContent(ALEX.note)
    expect(within(card).getByRole('link', { name: `Call ${ALEX.name}` })).toHaveAttribute('href', 'tel:+12025550142')
    expect(within(card).getByRole('link', { name: ALEX.email })).toHaveAttribute('href', `mailto:${ALEX.email}`)
  })

  it('confirms, then Text customer is an sms: link with the approved text and the deposit link', async () => {
    const user = userEvent.setup()
    const r = makeRequest(ALEX)
    const api = mockApi({
      ...signedInRoutes(stateFor(), [r]),
      [`POST /api/owner/requests/${r.id}/confirm`]: { body: { request: { ...r, status: 'confirmed' } } },
    })
    renderOwner()
    expect(screen.queryByRole('link', { name: /Text customer/ })).toBeNull()
    await user.click(await screen.findByRole('button', { name: 'Confirm' }))
    const text = await screen.findByRole('link', { name: /Text customer/ })
    expect(api.sent('POST', `/api/owner/requests/${r.id}/confirm`)).toHaveLength(1)

    const expected = fill(siteConfig.copy.ownerText, {
      firstName: 'Alex',
      car: '2025 Ford Explorer ST-Line',
      start: 'Mar 10',
      end: 'Mar 13',
      spot: spotName('vps'),
      deposit: 150,
      link: depositLink(150, r.id, ALEX.email),
    })
    const href = text.getAttribute('href') ?? ''
    expect(href.startsWith('sms:+12025550142?&body=')).toBe(true)
    const body = decodeURIComponent(href.slice(href.indexOf('&body=') + 6))
    expect(body).toBe(expected)
    expect(body).toContain(DEPOSIT_LINKS[150])
    expect(body).toContain(`client_reference_id=${r.id}`)
    expect(text).toHaveFocus()

    const mail = screen.getByRole('link', { name: /Email customer/ })
    expect(mail.getAttribute('href')).toBe(mailtoHref(ALEX.email, emailSubject(r), expected))
    expect(mail.getAttribute('href')?.startsWith(`mailto:${ALEX.email}?subject=`)).toBe(true)
  })

  it('keeps Text customer and Email customer on every confirmed card', async () => {
    const a = makeRequest(ALEX, { status: 'confirmed' })
    const b = makeRequest(SAM, { status: 'confirmed' })
    mockApi(signedInRoutes(stateFor(), [a, b]))
    renderOwner()
    const confirmed = await group(/^Confirmed/)
    expect(within(confirmed).getAllByRole('link', { name: /Text customer/ })).toHaveLength(2)
    expect(within(confirmed).getAllByRole('link', { name: /Email customer/ })).toHaveLength(2)
    const samText = within(screen.getByRole('article', { name: b.ref })).getByRole('link', { name: /Text customer/ })
    expect(samText.getAttribute('href')?.startsWith('sms:+447700900123?&body=')).toBe(true)
  })

  it('gives no call or text links for a mobile that cannot take a text, and keeps Email customer', async () => {
    const odd = makeRequest({ ...ALEX, mobile: '12345' }, { status: 'confirmed' })
    mockApi(signedInRoutes(stateFor(), [odd]))
    renderOwner()
    const card = await screen.findByRole('article', { name: odd.ref })
    expect(within(card).getByText('12345')).toBeInTheDocument()
    expect(within(card).queryByRole('link', { name: `Call ${ALEX.name}` })).toBeNull()
    expect(within(card).queryByRole('link', { name: `Text ${ALEX.name}` })).toBeNull()
    expect(within(card).queryByRole('link', { name: /Text customer/ })).toBeNull()
    expect(within(card).getByRole('link', { name: /Email customer/ })).toBeInTheDocument()
  })

  it('shows the server message plainly when confirm clashes (409)', async () => {
    const user = userEvent.setup()
    const r = makeRequest(ALEX)
    const clash = 'Mar 11 is already taken by TR-00042.'
    mockApi({
      ...signedInRoutes(stateFor(), [r]),
      [`POST /api/owner/requests/${r.id}/confirm`]: apiError(409, 'DATES_TAKEN', clash),
    })
    renderOwner()
    await user.click(await screen.findByRole('button', { name: 'Confirm' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(clash)
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled()
    expect(screen.queryByRole('link', { name: /Text customer/ })).toBeNull()
  })

  it('asks before deleting, and Keep leaves the request alone', async () => {
    const user = userEvent.setup()
    const r = makeRequest(ALEX, { status: 'declined' })
    const api = mockApi({ ...signedInRoutes(stateFor(), [r]), [`DELETE /api/owner/requests/${r.id}`]: { body: { ok: true } } })
    renderOwner()
    await user.click(await screen.findByRole('button', { name: 'Delete' }))
    expect(screen.getByText(DELETE_QUESTION)).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Keep' }))
    expect(api.sent('DELETE', `/api/owner/requests/${r.id}`)).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByRole('article', { name: r.ref })).toBeNull())
    expect(api.sent('DELETE', `/api/owner/requests/${r.id}`)).toHaveLength(1)
    expect(screen.getByText('No requests yet.')).toBeInTheDocument()
  })

  it('marks a deposit paid on a confirmed request', async () => {
    const user = userEvent.setup()
    const r = makeRequest(ALEX, { status: 'confirmed' })
    const api = mockApi({
      ...signedInRoutes(stateFor(), [r]),
      [`POST /api/owner/requests/${r.id}/paid`]: { body: { request: { ...r, status: 'paid', paidBy: 'owner', paidAt: '2027-02-28T12:00:00.000Z' } } },
    })
    renderOwner()
    await user.click(await screen.findByRole('button', { name: 'Mark deposit paid' }))
    await user.click(screen.getByRole('button', { name: 'Mark paid' }))
    expect(await group(/^Deposit paid/)).toHaveTextContent(r.ref)
    expect(api.sent('POST', `/api/owner/requests/${r.id}/paid`)).toHaveLength(1)
  })

  it('declines a request after asking', async () => {
    const user = userEvent.setup()
    const r = makeRequest(SAM)
    const api = mockApi({
      ...signedInRoutes(stateFor(), [r]),
      [`POST /api/owner/requests/${r.id}/decline`]: { body: { request: { ...r, status: 'declined' } } },
    })
    renderOwner()
    await user.click(await screen.findByRole('button', { name: 'Decline' }))
    await user.click(screen.getByRole('button', { name: 'Decline' }))
    expect(await group(/^Declined/)).toHaveTextContent(r.ref)
    expect(api.sent('POST', `/api/owner/requests/${r.id}/decline`)).toHaveLength(1)
  })

  it('refreshes on the Refresh button', async () => {
    const user = userEvent.setup()
    const api = mockApi(signedInRoutes(stateFor(), []))
    renderOwner()
    await screen.findByText('No requests yet.')
    await user.click(screen.getByRole('button', { name: /Refresh/ }))
    await waitFor(() => expect(api.sent('GET', '/api/owner/requests')).toHaveLength(2))
  })
})
