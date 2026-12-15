/**
 * Reviews, word for word, typos included. Never edit, trim or tidy one.
 * Show name, date and words. No stars per review.
 * The owner can hide a review in the owner app; hidden ids come with live state.
 */
import type { CarId, ISODate } from '../shared/types'

export interface Review {
  /** Stable id: '<carId>-<n>'. */
  id: string
  carId: CarId
  name: string
  date: ISODate
  text: string
}

type Row = [name: string, date: ISODate, text: string]

const ROWS: Record<CarId, Row[]> = {
  'explorer-2024': [
    ['George', '2026-11-23', 'Very Nice, clean car.'],
    ['Holly', '2026-11-09', 'Loved this Explorer- in great shape and overall beautiful car- thank you for making available!'],
    ['Jessica', '2026-10-02', 'It was wonderful to drive! Very clean! Will definitely rent again!'],
    ['Gerald', '2026-09-04', 'The car was great! It drove just like a brand new car. Great gas mileage, all the features you could ask for! The host was amazing, even met me at the gate and explained everything to us. It was excellent for my vacation and fit my family perfectly with the third row. I couldn’t have asked for anything better from this host and the experience I’ve had. Thank you!!!'],
    ['STEVEN', '2026-08-24', 'Small rear air issue but the vehicle was perfect for our needs!'],
    ['Edmund', '2026-08-17', 'Easy pick up at the airport and great car! Thanks again!'],
    ['Matt', '2026-07-24', "We had a fantastic trip, and this rental car made it even better! The vehicle was in excellent condition, spotless, comfortable, and drove perfectly the entire time. It was reliable and made getting around completely stress-free. Our experience was phenomenal from start to finish, and we wouldn't hesitate to rent from you again. Highly recommended to anyone looking for a top-notch rental experience. Thank you for helping make our vacation even more enjoyable!"],
    ['Richard', '2026-07-18', 'Great communication'],
  ],
  'explorer-2025': [
    ['Nina', '2026-12-03', 'Car was beautiful, drove very nicely, no mechanical issues at all.. Hosts were wonderful as well..'],
    ['Destry', '2026-10-08', 'Great car and host'],
    ['Gevin', '2026-09-27', 'Nice and clean!'],
    ['Jake', '2026-09-05', 'Car was clean pick up was supper easy'],
    ['Sarah', '2026-08-27', 'The car was clean, drove nicely and host was friendly and checked in with us during trip. Thank you'],
    ['Lee', '2026-08-15', 'Fantastic car and great company/people to rent from. They answered any questions immediately and were always helpful. Would definitely use again'],
    ['Andrew', '2026-06-21', 'The rental was phenomenal and everything went perfectly. Will definitely use again!'],
    ['Mitchell', '2026-06-11', 'Great! Definitely would recommend'],
  ],
  'mustang-2021': [
    ['Kara', '2026-11-26', 'Very responsive! Great experience :) Would book again! Nice little car, drives well'],
    ['Benjamin', '2026-11-16', 'Fun car to drive! Had a great time and host was great!'],
    ['Joseph', '2026-11-05', 'Great hosts, highly recommend!'],
    ['Geoff', '2026-11-01', 'Everything was great'],
    ['Steven', '2026-10-18', 'Amazing host, even with the hurricane they came through without canceling. 10/10 experience.'],
    ['Kyall', '2026-10-01', 'Car was amazing. Host was easy to deal with. Answered all my questions promptly. My son and I had the best time driving around in this awesome car.'],
    ['Lucas', '2026-09-27', 'Great experience. This is my 2nd time renting from them and both times were very smooth. Loved the mustang. Thanks again!'],
    ['Christopher', '2026-09-21', 'Simple and easy!'],
  ],
  'mirage-2023': [
    ['Joseph', '2026-11-16', 'Great Experience. Would rent again.'],
    ['Rachelle', '2026-10-26', 'Great host! Great car with amazing gas mileage'],
    ['Gregory', '2026-09-25', 'Car was great. The host communicated well and the car was easy to find.'],
    ['Brandy', '2026-07-29', 'Great and perfect for what we needed!'],
    ['Karly', '2026-07-17', 'Great car for our trip and great communication.'],
    ['Jordan', '2026-07-09', 'Awesome rental. Recommended.'],
    ['Nicole', '2026-03-26', 'Great little car. Super good gas mileage.'],
    ['Jacob', '2026-02-07', 'cost effective, very basic car but it was just want we need for our trip in FL. Would book again if back in the area!'],
  ],
  'gladiator-2023': [
    ['Scott', '2026-11-01', 'Car was great and the host was awesome. No issues at all'],
    ['Angela', '2026-10-26', 'Awesome truck good for the beach'],
    ['Ryan', '2026-09-16', 'Great trip and easy connection.'],
    ['Bradley', '2026-08-27', 'Great vehicle and service'],
    ['Blake', '2026-08-08', 'Everything was great. Jeep was clean.'],
    ['Trevor', '2026-07-26', 'Car quality was amazing and as described! Clear and easy pickup at the airport. Great host, highly recommend! The Jeep gladiator was perfect for our vacating.'],
    ['AARON', '2026-07-13', 'Everything was great'],
    ['Thomas', '2026-06-16', 'Great car ! Host was super easy to work with. Highly recommended!!'],
  ],
}

export const REVIEWS: readonly Review[] = (Object.keys(ROWS) as CarId[]).flatMap((carId) =>
  ROWS[carId].map(([name, date, text], index) => ({
    id: `${carId}-${index + 1}`,
    carId,
    name,
    date,
    text,
  })),
)

export function reviewsFor(carId: CarId): Review[] {
  return REVIEWS.filter((review) => review.carId === carId)
}

/** 'November 23, 2026', as the reviews were given. */
export function reviewDateLabel(date: ISODate): string {
  const [y, m, d] = date.split('-').map(Number)
  const month = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ][m - 1]
  return `${month} ${d}, ${y}`
}
