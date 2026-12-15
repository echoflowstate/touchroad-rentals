import { DEPOSIT_LINKS, fill, PHONES, siteConfig } from '../site.config'
import {
  alertSubject,
  carTitle,
  customerTextToOwner,
  DEPOSIT_AMOUNTS,
  depositAmountOf,
  depositLink,
  firstName,
  isDepositAmount,
  mailtoHref,
  ownerTextToCustomer,
  pushForNewRequest,
  pushForPaid,
  pushTest,
  smsHref,
  spotName,
  telHref,
} from './messages'
import { defaultState, quoteTrip } from './state'
import type { BookingRequest } from './types'

const REQUEST_ID = 'k3Q9-x_7Lm2pVw8RzT4yHn6B'
const { quote } = quoteTrip(defaultState('2027-03-01'), 'gladiator-2023', '2027-03-05', '2027-03-09')

const REQUEST: Pick<BookingRequest, 'id' | 'ref' | 'name' | 'email' | 'mobile' | 'note' | 'carId' | 'start' | 'end' | 'spot' | 'quote'> = {
  id: REQUEST_ID,
  ref: 'TR-7K3Q9',
  name: '  Jane   Doe',
  email: 'jane@example.com',
  mobile: '(555) 234-5678',
  note: 'Flight lands at 3pm',
  carId: 'gladiator-2023',
  start: '2027-03-05',
  end: '2027-03-09',
  spot: 'vps',
  quote,
}

describe('deposit links', () => {
  it('set the request id and the email on the link for the amount', () => {
    const url = new URL(depositLink(150, REQUEST_ID, 'jane@example.com'))
    expect(`${url.origin}${url.pathname}`).toBe(DEPOSIT_LINKS[150])
    expect(url.searchParams.get('client_reference_id')).toBe(REQUEST_ID)
    expect(url.searchParams.get('prefilled_email')).toBe('jane@example.com')
    expect(depositLink(100, REQUEST_ID, 'jane@example.com').startsWith(`${DEPOSIT_LINKS[100]}?`)).toBe(true)
  })

  it('leave the email off when there is none', () => {
    const url = new URL(depositLink(100, REQUEST_ID))
    expect(url.searchParams.get('client_reference_id')).toBe(REQUEST_ID)
    expect(url.searchParams.has('prefilled_email')).toBe(false)
  })

  it('know the amounts that have a link, from the links themselves', () => {
    expect(DEPOSIT_AMOUNTS).toEqual([100, 150])
    expect(depositAmountOf(10000)).toBe(100)
    expect(depositAmountOf(15000)).toBe(150)
    expect(depositAmountOf(12500)).toBeNull()
    expect(depositAmountOf(150)).toBeNull()
    expect(isDepositAmount(150)).toBe(true)
    expect(isDepositAmount('150')).toBe(false)
    expect(isDepositAmount(200)).toBe(false)
  })
})

describe('ready-made texts', () => {
  it('fill the owner text to the customer exactly', () => {
    const link = depositLink(150, REQUEST_ID, 'jane@example.com')
    const text = ownerTextToCustomer(REQUEST)
    expect(text).toBe(
      fill(siteConfig.copy.ownerText, {
        firstName: 'Jane',
        car: '2023 Jeep Gladiator Sport S',
        start: 'Mar 5',
        end: 'Mar 9',
        spot: 'Destin-Fort Walton Beach Airport (VPS)',
        deposit: 150,
        link,
      }),
    )
    expect(text).toBe(
      'Hi Jane, this is Touch Road Rentals. Your 2023 Jeep Gladiator Sport S is confirmed for Mar 5 to Mar 9. ' +
        `Pick-up: Destin-Fort Walton Beach Airport (VPS). Please pay your $150 deposit here: ${link}`,
    )
    expect(text).not.toMatch(/\{\w+\}/)
  })

  it('use the deposit frozen in the request', () => {
    const frozen = { ...REQUEST, spot: 'palm' as const, quote: { ...quote, deposit: 10000 } }
    const text = ownerTextToCustomer(frozen)
    expect(text).toContain('Pick-up: Palm Street, Destin.')
    expect(text).toContain(`Please pay your $100 deposit here: ${DEPOSIT_LINKS[100]}?`)
  })

  it('fill the customer text to the owners exactly', () => {
    const text = customerTextToOwner(REQUEST)
    expect(text).toBe(
      fill(siteConfig.copy.customerText, { car: '2023 Jeep Gladiator Sport S', start: 'Mar 5', end: 'Mar 9', ref: 'TR-7K3Q9' }),
    )
    expect(text).toBe('Hi, I just sent a request on your site: 2023 Jeep Gladiator Sport S, Mar 5 to Mar 9. Ref TR-7K3Q9.')
  })

  it('take the first name and the names of cars and spots', () => {
    expect(firstName('  Jane   Doe')).toBe('Jane')
    expect(firstName('Jane')).toBe('Jane')
    expect(carTitle('mirage-2023')).toBe('2023 Mitsubishi Mirage G4')
    expect(spotName('palm')).toBe('Palm Street, Destin')
  })
})

describe('links', () => {
  it('build sms, tel and mailto links', () => {
    expect(smsHref(PHONES[0].e164, 'Hi, Ref TR-1 & more')).toBe(`sms:${PHONES[0].e164}?&body=Hi%2C%20Ref%20TR-1%20%26%20more`)
    expect(smsHref(PHONES[0].e164)).toBe(`sms:${PHONES[0].e164}`)
    expect(telHref(PHONES[1].e164)).toBe(`tel:${PHONES[1].e164}`)
    expect(mailtoHref(siteConfig.email, 'Ref TR-1', 'Hello there')).toBe(
      `mailto:${siteConfig.email}?subject=Ref%20TR-1&body=Hello%20there`,
    )
    expect(mailtoHref(siteConfig.email)).toBe(`mailto:${siteConfig.email}`)
  })
})

describe('alerts and push', () => {
  it('start the alert subject with [Preview] exactly while the preview switch is on', () => {
    const subject = alertSubject(REQUEST)
    const prefix = siteConfig.preview ? siteConfig.alertForm.subjectPrefixPreview : ''
    expect(subject).toBe(`${prefix}New request TR-7K3Q9: 2023 Jeep Gladiator Sport S, Mar 5 to Mar 9`)
    expect(subject.startsWith('[Preview] ')).toBe(siteConfig.preview)
  })

  it('carry car, dates and reference only, never customer details', () => {
    const pushes = [pushForNewRequest(REQUEST), pushForPaid(REQUEST), pushTest()]
    expect(pushes[0]).toEqual({
      title: 'New request',
      body: '2023 Jeep Gladiator Sport S, Mar 5 to Mar 9. Ref TR-7K3Q9.',
      url: '/owner',
      tag: 'req-TR-7K3Q9',
    })
    expect(pushes[1]).toMatchObject({ title: 'Deposit paid', tag: 'paid-TR-7K3Q9' })
    for (const push of pushes) {
      const all = JSON.stringify(push)
      for (const detail of ['Jane', 'Doe', REQUEST.email, REQUEST.mobile, '234-5678', REQUEST.note, REQUEST_ID]) {
        expect(all).not.toContain(detail)
      }
      expect(push.url.startsWith('/owner')).toBe(true)
    }
  })
})
