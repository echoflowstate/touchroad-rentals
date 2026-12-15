import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { money } from '../shared/format'
import { siteConfig } from '../site.config'
import { DealDiamond, ExitSign, FactPlate, FeePlate, GuideSign, MarkerPlate, PricePlate, splitPlate } from './signs'

describe('GuideSign', () => {
  it('names its heading with the title, at the level asked for', () => {
    render(<GuideSign title="Cars" sub="Pick your dates" as="h3" />)
    expect(screen.getByRole('heading', { level: 3, name: 'Cars' })).toBeInTheDocument()
    expect(screen.getByText('Pick your dates')).toBeInTheDocument()
  })

  it('is a heading level 2 by default and not a link', () => {
    render(<GuideSign title="Pick-up" />)
    expect(screen.getByRole('heading', { level: 2, name: 'Pick-up' })).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('becomes one link with the title as its name when given a path', () => {
    render(
      <MemoryRouter>
        <GuideSign to="/#cars" as="span" title="Cars" sub="Pick your dates" arrow="right" />
      </MemoryRouter>,
    )
    const link = screen.getByRole('link')
    expect(link).toHaveAttribute('href', '/#cars')
    expect(link).toHaveAccessibleName('Cars Pick your dates')
  })

  it('draws the arrow as a hidden glyph, never as text', () => {
    const { container } = render(<GuideSign title="Destin" arrow="up-right" />)
    const svg = container.querySelector('svg')
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByRole('heading')).toHaveAccessibleName('Destin')
  })

  it('carries content mounted on the sign', () => {
    render(
      <GuideSign title="Trip">
        <button type="button">Show cars</button>
      </GuideSign>,
    )
    expect(screen.getByRole('button', { name: 'Show cars' })).toBeInTheDocument()
  })
})

describe('ExitSign', () => {
  it('reads as the area name; the EXIT tab is hidden from assistive tech', () => {
    render(
      <ul>
        <ExitSign name="Destin" />
      </ul>,
    )
    const item = screen.getByRole('listitem')
    expect(within(item).getByText('Destin')).toBeVisible()
    expect(within(item).getByText('EXIT')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('PricePlate', () => {
  it('shows the label and the amount as text', () => {
    render(<PricePlate label="PER DAY" amount={5400} />)
    expect(screen.getByText('PER DAY')).toBeInTheDocument()
    expect(screen.getByText(money(5400))).toBeInTheDocument()
  })

  it('reads an old amount as "Was" and crosses it out', () => {
    render(<PricePlate label="TOTAL" amount={16200} was={18000} foot="3 days" />)
    const old = screen.getByText(money(18000))
    expect(old.tagName).toBe('S')
    expect(old.parentElement).toHaveTextContent(`Was ${money(18000)}`)
    expect(screen.getByText('3 days')).toBeInTheDocument()
  })

  it('shows no old amount when none is given', () => {
    render(<PricePlate label="TOTAL" amount={16200} />)
    expect(screen.queryByText(/Was/)).toBeNull()
  })

  it('rolls through an odometer when asked, and still reads the amount', () => {
    const { container } = render(<PricePlate label="TOTAL" amount={123450} roll size="lg" />)
    expect(screen.getByText(money(123450))).toBeInTheDocument()
    expect(container.querySelector('.odo')).not.toHaveClass('odo-still')
  })
})

describe('FeePlate', () => {
  it('reads the fee text from site.config', () => {
    render(<FeePlate />)
    expect(screen.getByText(siteConfig.copy.feePlate)).toBeInTheDocument()
  })

  it('splits the text into a label and an amount, and keeps text with no amount whole', () => {
    expect(splitPlate('BOOKING FEE $0')).toEqual({ label: 'BOOKING FEE', amount: '$0' })
    expect(splitPlate('NO FEE')).toEqual({ label: 'NO FEE', amount: '' })
  })
})

describe('DealDiamond', () => {
  it('is an image named by its label at every size', () => {
    render(
      <>
        <DealDiamond size="xs" label="Gap deal" />
        <DealDiamond size="sm" />
        <DealDiamond size="md" label="Deal day" />
      </>,
    )
    expect(screen.getByRole('img', { name: 'Gap deal' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Deal' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Deal day' })).toBeInTheDocument()
  })

  it('writes DEAL on the larger sizes and nothing on the smallest', () => {
    const { container } = render(<DealDiamond size="md" />)
    expect(container.querySelector('text')?.textContent).toBe('DEAL')
    const small = render(<DealDiamond size="xs" />)
    expect(small.container.querySelector('text')).toBeNull()
  })
})

describe('FactPlate and MarkerPlate', () => {
  it('reads a fact plate as label and value', () => {
    render(<FactPlate label="SEATS" value={6} tone="dark" />)
    const label = screen.getByText('SEATS')
    expect(label.parentElement).toHaveTextContent('SEATS 6')
  })

  it('keeps the marker numeral out of the reading order (the list numbers itself)', () => {
    const { container } = render(<MarkerPlate n={3} />)
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
    expect(container.firstElementChild).toHaveTextContent('3')
  })
})
