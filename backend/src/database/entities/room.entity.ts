import {
  Check,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinTable,
  ManyToMany,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
  UpdateDateColumn,
} from 'typeorm';
import { RoomStatus } from './enums.js';

@Entity('room_types')
export class RoomType {
  @PrimaryGeneratedColumn('identity')
  id: number;

  @Column({ type: 'citext', unique: true })
  name: string;
}

@Entity('amenities')
export class Amenity {
  @PrimaryGeneratedColumn('identity')
  id: number;

  @Column({ type: 'citext', unique: true })
  name: string;
}

@Entity('rooms')
@Check('rooms_capacity_positive', 'capacity > 0')
@Check('rooms_price_positive', 'price_per_night_millimes > 0')
// A deleted room's number can be used again.
@Index('rooms_number_unique', ['number'], {
  unique: true,
  where: 'deleted_at IS NULL',
})
export class Room {
  @PrimaryGeneratedColumn('identity')
  id: number;

  @Column({ type: 'varchar', length: 20 })
  number: string;

  @Index()
  @Column({ type: 'integer' })
  typeId: number;

  @ManyToOne(() => RoomType, { onDelete: 'RESTRICT' })
  type: Relation<RoomType>;

  @Column({ type: 'integer' })
  capacity: number;

  @Column({ type: 'text', default: '' })
  description: string;

  /** 1 TND = 1000 millimes. */
  @Column({ type: 'integer' })
  pricePerNightMillimes: number;

  @Column({
    type: 'enum',
    enum: RoomStatus,
    enumName: 'room_status',
    default: RoomStatus.Free,
  })
  status: RoomStatus;

  @ManyToMany(() => Amenity)
  @JoinTable({
    name: 'room_amenities',
    joinColumn: { name: 'room_id' },
    inverseJoinColumn: { name: 'amenity_id' },
  })
  amenities: Relation<Amenity[]>;

  @OneToMany(() => RoomPhoto, (photo) => photo.room)
  photos: Relation<RoomPhoto[]>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  /** Soft delete: past reservations keep pointing at the room. */
  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null;
}

@Entity('room_photos')
export class RoomPhoto {
  @PrimaryGeneratedColumn('identity')
  id: number;

  @Index()
  @Column({ type: 'integer' })
  roomId: number;

  @ManyToOne(() => Room, (room) => room.photos, { onDelete: 'CASCADE' })
  room: Relation<Room>;

  /** File path or key; the storage itself is chosen in GH-7. */
  @Column({ type: 'varchar', length: 255 })
  path: string;

  @Column({ type: 'integer', default: 0 })
  position: number;
}
