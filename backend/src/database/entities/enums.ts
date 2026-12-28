export enum UserRole {
  Client = 'client',
  Receptionist = 'receptionist',
  Admin = 'admin',
}

export enum PasswordTokenPurpose {
  Reset = 'reset',
  /** First password of a staff account created by an administrator (GH-23). */
  Invite = 'invite',
}

/** State of the room right now. Never use it for availability on other dates. */
export enum RoomStatus {
  Free = 'free',
  Occupied = 'occupied',
  ToClean = 'to_clean',
}

export enum DiscountType {
  Percentage = 'percentage',
  Amount = 'amount',
}

export enum ReservationStatus {
  Confirmed = 'confirmed',
  CheckedIn = 'checked_in',
  CheckedOut = 'checked_out',
  Cancelled = 'cancelled',
}

export enum ReservationSource {
  Online = 'online',
  OnSite = 'on_site',
  Phone = 'phone',
}

export enum PaymentMethod {
  Cash = 'cash',
  Card = 'card',
}
