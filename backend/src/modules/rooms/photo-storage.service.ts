import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

/**
 * Keeps the photo files on the local disk, in UPLOADS_DIR. The rest of the app
 * only knows the returned key, so another storage (S3...) only changes this class.
 */
@Injectable()
export class PhotoStorage {
  private readonly logger = new Logger(PhotoStorage.name);
  private readonly folder: string;

  constructor(config: ConfigService) {
    this.folder = resolve(config.get<string>('UPLOADS_DIR') || 'uploads');
  }

  /** Returns the key of the file: a random name, never the visitor's. */
  async save(content: Buffer, extension: string): Promise<string> {
    const key = `${randomUUID()}.${extension}`;
    await mkdir(this.folder, { recursive: true });
    await writeFile(join(this.folder, key), content, { flag: 'wx' });
    return key;
  }

  /** Null if the file is missing. */
  async read(key: string): Promise<Buffer | null> {
    try {
      return await readFile(join(this.folder, key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  /** Never fails: at worst an unused file stays on the disk. */
  async remove(key: string): Promise<void> {
    try {
      await rm(join(this.folder, key), { force: true });
    } catch (error) {
      this.logger.error(`Photo ${key} not removed: ${String(error)}`);
    }
  }
}
