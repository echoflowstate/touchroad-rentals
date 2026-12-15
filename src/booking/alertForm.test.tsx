import { readFileSync } from 'node:fs'
import { ALERT_FIELDS } from '../shared/alert'
import { siteConfig } from '../site.config'

declare const process: { cwd(): string }

function staticForm(): HTMLFormElement | null {
  const html = readFileSync(`${process.cwd()}/index.html`, 'utf8')
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return doc.querySelector(`form[name="${siteConfig.alertForm.name}"]`)
}

describe('the hidden alert form in index.html', () => {
  it('is named booking-request and set up for Netlify Forms with the bot-field honeypot', () => {
    const form = staticForm()
    expect(form).not.toBeNull()
    expect(form?.getAttribute('name')).toBe('booking-request')
    expect(form?.getAttribute('data-netlify')).toBe('true')
    expect(form?.getAttribute('netlify-honeypot')).toBe('bot-field')
    expect(siteConfig.alertForm.honeypot).toBe('bot-field')
  })

  it('has exactly the fields in ALERT_FIELDS, in order, and nothing else', () => {
    const form = staticForm()
    const names = Array.from(form?.querySelectorAll('input, textarea, select') ?? []).map((el) => el.getAttribute('name'))
    expect(names).toEqual([...ALERT_FIELDS])
  })

  it('carries the form name as a hidden form-name value', () => {
    const hidden = staticForm()?.querySelector('input[name="form-name"]')
    expect(hidden?.getAttribute('value')).toBe(siteConfig.alertForm.name)
  })
})
