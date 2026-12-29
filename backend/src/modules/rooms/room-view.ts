import type { Room } from '../../database/entities/index.js';

const { compare } = new Intl.Collator('en', { numeric: true });

/** What the API returns about a room. Needs its type, amenities and photos. */
export function toRoomView(room: Room) {
  return {
    id: room.id,
    number: room.number,
    type: room.type,
    capacity: room.capacity,
    description: room.description,
    pricePerNightMillimes: room.pricePerNightMillimes,
    amenities: [...room.amenities]
      .sort((a, b) => compare(a.name, b.name))
      .map(({ id, name }) => ({ id, name })),
    photos: [...room.photos]
      .sort((a, b) => a.position - b.position)
      .map(({ id }) => ({ id, url: `/api/rooms/${room.id}/photos/${id}` })),
  };
}
