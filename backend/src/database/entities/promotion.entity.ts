import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  JoinTable,
  ManyToMany,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { DiscountType } from './enums.js';
import { Room, RoomType } from './room.entity.js';

@Entity('promotions')
@Check('promotions_dates_ordered', 'ends_on >= starts_on')
@Check(
  'promotions_discount_valid',
  `discount_value > 0 AND (discount_type <> 'percentage' OR discount_value < 100)`,
)
export class Promotion {
  @PrimaryGeneratedColumn('identity')
  id: number;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'enum', enum: DiscountType, enumName: 'discount_type' })
  discountType: DiscountType;

  /** Whole percent, or millimes off each night, depending on discountType. */
  @Column({ type: 'integer' })
  discountValue: number;

  /** First and last discounted nights, both included (YYYY-MM-DD). */
  @Column({ type: 'date' })
  startsOn: string;

  @Column({ type: 'date' })
  endsOn: string;

  @ManyToMany(() => Room)
  @JoinTable({
    name: 'promotion_rooms',
    joinColumn: { name: 'promotion_id' },
    inverseJoinColumn: { name: 'room_id' },
  })
  rooms: Relation<Room[]>;

  @ManyToMany(() => RoomType)
  @JoinTable({
    name: 'promotion_room_types',
    joinColumn: { name: 'promotion_id' },
    inverseJoinColumn: { name: 'room_type_id' },
  })
  roomTypes: Relation<RoomType[]>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
