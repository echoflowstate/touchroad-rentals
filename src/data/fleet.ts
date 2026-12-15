/**
 * The five cars. Locked facts: change them here and nowhere else.
 *
 * Prices and deposits are starting values. The owner changes the live ones in
 * the owner app; these are what the bundle paints with before live state lands.
 */
import type { AddOnId, CarClass, CarId, CarSettings, DepositAmount } from '../shared/types'

export interface Car {
  id: CarId
  year: number
  make: string
  model: string
  /** '2024 Ford Explorer ST-Line' */
  title: string
  carClass: CarClass
  seats: number
  largeBags: number
  mpg: number
  transmission: 'Automatic'
  fuel: 'Gas'
  /** Starting base day price, whole dollars. */
  basePriceDollars: number
  /** Starting deposit, whole dollars. */
  depositDollars: DepositAmount
  /** The one line, as written. */
  line: string
  features: readonly string[]
  /** Add-ons this car offers, in display order. */
  addOns: readonly AddOnId[]
  /** Refuel price in whole dollars when offered. */
  refuelDollars: number | null
  /**
   * Average rating and how many ratings. Fixed figures as of 15 Dec 2026.
   */
  rating: { average: number; count: number; asOf: '2026-12-15' }
  /** Photo files in src/assets/cars/<id>/, lead first. See scripts/media.mjs. */
  photoOrder: readonly string[]
}

/** Floor default: 45% of the base price. */
export const FLOOR_DEFAULT_PCT = 45

const EXPLORER_FEATURES = [
  'Adaptive cruise control',
  'Backup camera',
  'Blind spot warning',
  'Brake assist',
  'Lane departure warning',
  'Lane keeping assist',
  'Apple CarPlay',
  'Android Auto',
  'Bluetooth',
  'USB charger',
  'USB input',
  'GPS',
  'Keyless entry',
  'Heated seats',
] as const

const COMMON_ADD_ONS = ['cooler-38', 'cooler-12', 'booster-black', 'booster-pink'] as const

// Ratings below are fixed figures as of 15 Dec 2026.
export const FLEET: readonly Car[] = [
  {
    id: 'explorer-2024',
    year: 2024,
    make: 'Ford',
    model: 'Explorer ST-Line',
    title: '2024 Ford Explorer ST-Line',
    carClass: 'SUV',
    seats: 6,
    largeBags: 2,
    mpg: 24,
    transmission: 'Automatic',
    fuel: 'Gas',
    basePriceDollars: 54,
    depositDollars: 150,
    line: 'Three rows and six seats, with heated seats and Apple CarPlay.',
    features: EXPLORER_FEATURES,
    addOns: COMMON_ADD_ONS,
    refuelDollars: null,
    rating: { average: 4.96, count: 71, asOf: '2026-12-15' },
    photoOrder: ['2c', '3c'],
  },
  {
    id: 'explorer-2025',
    year: 2025,
    make: 'Ford',
    model: 'Explorer ST-Line',
    title: '2025 Ford Explorer ST-Line',
    carClass: 'SUV',
    seats: 7,
    largeBags: 2,
    mpg: 24,
    transmission: 'Automatic',
    fuel: 'Gas',
    basePriceDollars: 58,
    depositDollars: 150,
    line: 'Three rows and seven seats, with massaging front seats.',
    features: [...EXPLORER_FEATURES, 'Massaging driver and passenger seats'],
    addOns: COMMON_ADD_ONS,
    refuelDollars: null,
    rating: { average: 5.0, count: 78, asOf: '2026-12-15' },
    photoOrder: ['4d', '8d', '3d', '1d', '5d', '6d', '7d', '2d'],
  },
  {
    id: 'mustang-2021',
    year: 2021,
    make: 'Ford',
    model: 'Mustang EcoBoost',
    title: '2021 Ford Mustang EcoBoost',
    carClass: 'Car',
    seats: 4,
    largeBags: 1,
    mpg: 24,
    transmission: 'Automatic',
    fuel: 'Gas',
    basePriceDollars: 67,
    depositDollars: 150,
    line: 'Four seats, automatic, with Apple CarPlay and Android Auto.',
    features: [
      'Backup camera',
      'Blind spot warning',
      'Brake assist',
      'Lane departure warning',
      'Lane keeping assist',
      'Apple CarPlay',
      'Android Auto',
      'Bluetooth',
      'USB charger',
      'USB input',
      'GPS',
    ],
    addOns: [...COMMON_ADD_ONS, 'refuel'],
    refuelDollars: 50,
    rating: { average: 4.97, count: 144, asOf: '2026-12-15' },
    photoOrder: ['3g', '1g', '2g', '4g'],
  },
  {
    id: 'mirage-2023',
    year: 2023,
    make: 'Mitsubishi',
    model: 'Mirage G4',
    title: '2023 Mitsubishi Mirage G4',
    carClass: 'Car',
    seats: 5,
    largeBags: 1,
    mpg: 38,
    transmission: 'Automatic',
    fuel: 'Gas',
    basePriceDollars: 32,
    depositDollars: 100,
    line: 'A small sedan that gets 38 MPG.',
    features: ['Backup camera', 'Blind spot warning', 'Brake assist', 'AUX input', 'USB charger'],
    addOns: [...COMMON_ADD_ONS, 'refuel'],
    refuelDollars: 37,
    rating: { average: 4.97, count: 104, asOf: '2026-12-15' },
    photoOrder: ['2f', '1f'],
  },
  {
    id: 'gladiator-2023',
    year: 2023,
    make: 'Jeep',
    model: 'Gladiator Sport S',
    title: '2023 Jeep Gladiator Sport S',
    carClass: 'Truck',
    seats: 5,
    largeBags: 4,
    mpg: 20,
    transmission: 'Automatic',
    fuel: 'Gas',
    basePriceDollars: 76,
    depositDollars: 150,
    line: 'A five-seat Jeep truck with an open bed and all-wheel drive.',
    features: [
      'All-wheel drive',
      'Backup camera',
      'Blind spot warning',
      'Brake assist',
      'Apple CarPlay',
      'Android Auto',
      'Bluetooth',
      'USB charger',
      'USB input',
      'Sunroof',
    ],
    addOns: [...COMMON_ADD_ONS, 'refuel'],
    refuelDollars: 55,
    rating: { average: 4.97, count: 38, asOf: '2026-12-15' },
    photoOrder: ['1e', '6e', '2e', '3e', '4e', '5e', '7e'],
  },
] as const

export const CAR_IDS: readonly CarId[] = FLEET.map((car) => car.id)

export function getCar(id: string): Car | undefined {
  return FLEET.find((car) => car.id === id)
}

export function isCarId(id: string): id is CarId {
  return CAR_IDS.indexOf(id as CarId) !== -1
}

/** The classes the fleet actually has, in fleet order. Drives the filter chips. */
export const FLEET_CLASSES: readonly CarClass[] = FLEET.reduce<CarClass[]>(
  (out, car) => (out.indexOf(car.carClass) === -1 ? [...out, car.carClass] : out),
  [],
)

/** Default live settings for a car, from the facts above. */
export function defaultCarSettings(car: Car): CarSettings {
  const basePrice = car.basePriceDollars * 100
  return {
    basePrice,
    floor: Math.round((basePrice * FLOOR_DEFAULT_PCT) / 100),
    deposit: car.depositDollars,
    paused: false,
  }
}

/* ------------------------------------------------------------------ */
/* Add-ons                                                              */
/* ------------------------------------------------------------------ */

export interface AddOn {
  id: AddOnId
  name: string
  /** Whole dollars per trip. For 'refuel' the price is per car (see refuelDollars). */
  priceDollars: number | null
  /** One short line, factual. */
  detail: string | null
}

export const ADD_ONS: readonly AddOn[] = [
  { id: 'cooler-38', name: 'Igloo 38-qt cooler with wheels', priceDollars: 25, detail: null },
  { id: 'cooler-12', name: 'Igloo 12-qt cooler', priceDollars: 20, detail: null },
  { id: 'booster-black', name: 'Black Chicco booster seat', priceDollars: 25, detail: null },
  { id: 'booster-pink', name: 'Pink Cosco booster seat', priceDollars: 10, detail: null },
  {
    id: 'refuel',
    name: 'Prepaid refuel',
    priceDollars: null,
    detail: 'Return the car at any fuel level.',
  },
] as const

export function getAddOn(id: string): AddOn | undefined {
  return ADD_ONS.find((addOn) => addOn.id === id)
}

/** Price in cents of an add-on on a given car, or null if the car does not offer it. */
export function addOnPriceCents(car: Car, id: AddOnId): number | null {
  if (car.addOns.indexOf(id) === -1) return null
  if (id === 'refuel') return car.refuelDollars === null ? null : car.refuelDollars * 100
  const addOn = getAddOn(id)
  return addOn && addOn.priceDollars !== null ? addOn.priceDollars * 100 : null
}

/* ------------------------------------------------------------------ */
/* Rules of the road (every car, as written)                            */
/* ------------------------------------------------------------------ */

export const ROAD_RULES = [
  { title: 'No smoking allowed.', body: 'Smoking in any vehicle will result in a $150 fine.' },
  { title: 'Keep the vehicle tidy.', body: 'Unreasonably dirty vehicles may result in a $150 fine.' },
  { title: 'Refuel the vehicle.', body: 'Missing fuel may result in an additional fee.' },
  { title: 'No off-roading.', body: null },
] as const
