/**
 * The request sheet. Owner: BOOKING. Props are the contract; SHOP's car page
 * mounts it. One sheet, three short steps: Trip, You, Send. Reads dates, spot
 * and add-ons from useTrip(); live prices from useLive().
 */
import type { CarId } from '../shared/types'
import { Sheet } from '../system/Sheet'

export interface RequestSheetProps {
  carId: CarId
  open: boolean
  onClose: () => void
  /** Called when the customer asks to change dates: close and take them to the calendar. */
  onChangeDates?: () => void
}

export function RequestSheet({ open, onClose }: RequestSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Request">
      <p>Placeholder</p>
    </Sheet>
  )
}
