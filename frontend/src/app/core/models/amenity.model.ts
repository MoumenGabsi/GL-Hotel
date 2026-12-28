export interface Amenity {
  id: number;
  name: string;
}

export interface AmenityUsage extends Amenity {
  /** How many rooms have it. */
  roomCount: number;
}
