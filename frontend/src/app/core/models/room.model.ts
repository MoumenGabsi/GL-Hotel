import { Amenity } from './amenity.model';

export interface RoomType {
  id: number;
  name: string;
}

export interface RoomPhoto {
  id: number;
  url: string;
}

/** Tonight's price when a promotion lowers it. */
export interface CurrentOffer {
  name: string;
  /** Last discounted night, YYYY-MM-DD. */
  endsOn: string;
  priceMillimes: number;
}

export interface Room {
  id: number;
  number: string;
  type: RoomType;
  capacity: number;
  description: string;
  /** 1 TND = 1000 millimes. */
  pricePerNightMillimes: number;
  currentOffer: CurrentOffer | null;
  amenities: Amenity[];
  photos: RoomPhoto[];
}

export interface RoomPayload {
  number: string;
  typeId: number;
  capacity: number;
  description: string;
  pricePerNightMillimes: number;
  amenityIds: number[];
}
