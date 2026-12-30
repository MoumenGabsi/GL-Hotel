import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Gives the reservations made before the check-in QR codes existed one of their own (GH-18). */
export class ReservationQrTokens1798722000000 implements MigrationInterface {
  name = 'ReservationQrTokens1798722000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Two random UUIDs: 64 characters, 244 random bits.
    await queryRunner.query(
      `UPDATE "reservations" SET "qr_token" = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') WHERE "qr_token" IS NULL AND "status" = 'confirmed'`,
    );
  }

  /** The column was there before, and the tokens do no harm in it. */
  public async down(): Promise<void> {}
}
