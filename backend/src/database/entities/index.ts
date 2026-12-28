import { Invoice, Payment } from './billing.entity.js';
import { Promotion } from './promotion.entity.js';
import { Reservation, ReservationNight } from './reservation.entity.js';
import { Amenity, Room, RoomPhoto, RoomType } from './room.entity.js';
import { PasswordToken, Session, User } from './user.entity.js';

export * from './billing.entity.js';
export * from './enums.js';
export * from './promotion.entity.js';
export * from './reservation.entity.js';
export * from './room.entity.js';
export * from './user.entity.js';

/** Every table of the app. Add new entities here. */
export const entities = [
  User,
  Session,
  PasswordToken,
  RoomType,
  Amenity,
  Room,
  RoomPhoto,
  Promotion,
  Reservation,
  ReservationNight,
  Invoice,
  Payment,
];
