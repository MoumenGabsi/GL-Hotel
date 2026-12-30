import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Each invoice keeps the tax rate it was issued with (GH-19). Those already there had no tax. */
export class InvoiceTaxRate1798635600000 implements MigrationInterface {
  name = 'InvoiceTaxRate1798635600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD "tax_basis_points" integer NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD CONSTRAINT "invoices_tax_rate_valid" CHECK (tax_basis_points BETWEEN 0 AND 10000)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "invoices" DROP CONSTRAINT "invoices_tax_rate_valid"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" DROP COLUMN "tax_basis_points"`,
    );
  }
}
