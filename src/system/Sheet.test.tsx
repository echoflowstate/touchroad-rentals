import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Sheet } from './Sheet'

function Harness({ onClose }: { onClose?: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open request
      </button>
      <button type="button">Elsewhere on the page</button>
      <Sheet
        open={open}
        onClose={() => {
          onClose?.()
          setOpen(false)
        }}
        title="Request these dates"
        description="Three short steps"
        footer={<button type="button">Send request</button>}
      >
        <label>
          Name <input />
        </label>
      </Sheet>
    </>
  )
}

describe('Sheet', () => {
  it('is a modal dialog labelled by its title and described by its line', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open request' }))
    const dialog = screen.getByRole('dialog', { name: 'Request these dates' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAccessibleDescription('Three short steps')
    expect(dialog).toHaveFocus()
  })

  it('traps focus: Tab from the last control goes to the first, Shift+Tab from the first to the last', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open request' }))
    const close = screen.getByRole('button', { name: 'Close' })
    const field = screen.getByRole('textbox', { name: 'Name' })
    const send = screen.getByRole('button', { name: 'Send request' })

    await user.tab()
    expect(close).toHaveFocus()
    await user.tab()
    expect(field).toHaveFocus()
    await user.tab()
    expect(send).toHaveFocus()
    await user.tab()
    expect(close).toHaveFocus()
    await user.tab({ shift: true })
    expect(send).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Elsewhere on the page' })).not.toHaveFocus()
  })

  it('closes on Escape and returns focus to the opener', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    const opener = screen.getByRole('button', { name: 'Open request' })
    await user.click(opener)
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(opener).toHaveFocus()
  })

  it('closes from the close button and returns focus to the opener', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const opener = screen.getByRole('button', { name: 'Open request' })
    await user.click(opener)
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(opener).toHaveFocus()
  })

  it('closes when the scrim is pressed, and not when the panel is', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    await user.click(screen.getByRole('button', { name: 'Open request' }))
    const dialog = screen.getByRole('dialog')
    await user.click(dialog)
    expect(onClose).not.toHaveBeenCalled()
    const scrim = dialog.previousElementSibling as HTMLElement
    await user.click(scrim)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('locks page scroll while open and gives it back on close', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    expect(document.body.style.overflow).toBe('')
    await user.click(screen.getByRole('button', { name: 'Open request' }))
    expect(document.body.style.overflow).toBe('hidden')
    await user.keyboard('{Escape}')
    expect(document.body.style.overflow).toBe('')
  })

  it('renders nothing while closed', () => {
    render(
      <Sheet open={false} onClose={() => {}} title="Hidden">
        <p>Inside</p>
      </Sheet>,
    )
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText('Inside')).toBeNull()
  })

  it('lets only the top sheet answer Escape when two are open', async () => {
    const user = userEvent.setup()
    const outer = vi.fn()
    const inner = vi.fn()
    render(
      <>
        <Sheet open onClose={outer} title="Outer">
          <p>Outer body</p>
        </Sheet>
        <Sheet open onClose={inner} title="Inner">
          <p>Inner body</p>
        </Sheet>
      </>,
    )
    await user.keyboard('{Escape}')
    expect(inner).toHaveBeenCalledTimes(1)
    expect(outer).not.toHaveBeenCalled()
  })
})
