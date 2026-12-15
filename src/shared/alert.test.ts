import { siteConfig } from '../site.config'
import { ALERT_FIELDS, alertFormFields, encodeForm } from './alert'
import { alertSubject } from './messages'
import { defaultState, quoteTrip } from './state'
import type { BookingRequest } from './types'

const { quote } = quoteTrip(defaultState('2027-03-01'), 'mirage-2023', '2027-03-05', '2027-03-08', ['refuel', 'cooler-12'])

const REQUEST: Pick<
  BookingRequest,
  'ref' | 'carId' | 'start' | 'end' | 'spot' | 'addOns' | 'quote' | 'payRest' | 'name' | 'mobile' | 'email' | 'note'
> = {
  ref: 'TR-7K3Q9',
  carId: 'mirage-2023',
  start: '2027-03-05',
  end: '2027-03-08',
  spot: 'palm',
  addOns: ['refuel', 'cooler-12'],
  quote,
  payRest: 'applepay',
  name: 'Jane Doe',
  mobile: '(555) 234-5678',
  email: 'jane@example.com',
  note: 'Two kids & a dog',
}

describe('the email alert', () => {
  it('sends exactly the alert fields, in order, with the honeypot empty', () => {
    const fields = alertFormFields(REQUEST)
    expect(Object.keys(fields)).toEqual([...ALERT_FIELDS])
    expect(ALERT_FIELDS).toContain(siteConfig.alertForm.honeypot)
    expect(fields['form-name']).toBe(siteConfig.alertForm.name)
    expect(fields[siteConfig.alertForm.honeypot as 'bot-field']).toBe('')
  })

  it('writes the request the way the owner reads it', () => {
    expect(quote.total).toBe(8640 + 2000 + 3700)
    expect(alertFormFields(REQUEST)).toEqual({
      'form-name': 'booking-request',
      'bot-field': '',
      subject: alertSubject(REQUEST),
      ref: 'TR-7K3Q9',
      car: '2023 Mitsubishi Mirage G4',
      dates: 'March 5, 2027 to March 8, 2027',
      days: '3',
      spot: 'Palm Street, Destin',
      'add-ons': 'Igloo 12-qt cooler ($20), Prepaid refuel ($37)',
      total: '$143.40',
      deposit: '$100',
      'pay-rest': 'Apple Pay',
      name: 'Jane Doe',
      mobile: '(555) 234-5678',
      email: 'jane@example.com',
      note: 'Two kids & a dog',
    })
  })

  it('says None when there are no add-ons', () => {
    const bare = quoteTrip(defaultState('2027-03-01'), 'mirage-2023', '2027-03-05', '2027-03-06').quote
    expect(alertFormFields({ ...REQUEST, addOns: [], quote: bare })['add-ons']).toBe('None')
  })

  it('encodes the form body', () => {
    expect(encodeForm({ 'form-name': 'booking-request', note: 'Two kids & a dog', 'add-ons': 'a=b' })).toBe(
      'form-name=booking-request&note=Two%20kids%20%26%20a%20dog&add-ons=a%3Db',
    )
  })
})
