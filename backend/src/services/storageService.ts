import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export interface StorageProvider {
  savePdf(userId: string, buffer: Buffer): Promise<{ storageKey: string; sha256: string }>;
  readPdf(storageKey: string): Promise<Buffer>;
  deleteFile(storageKey: string): Promise<void>;
  exists(storageKey: string): Promise<boolean>;
}

class LocalStorageService implements StorageProvider {
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = path.resolve(baseDir);
  }

  private resolveSafePath(storageKey: string): string {
    const normalized = storageKey.replace(/^[/\\]+/, '');
    const resolved = path.resolve(this.baseDir, normalized);
    const baseWithSep = this.baseDir.endsWith(path.sep)
      ? this.baseDir
      : this.baseDir + path.sep;

    if (!resolved.startsWith(baseWithSep)) {
      throw new AppError('Invalid storage path', 400, 'INVALID_STORAGE_KEY');
    }
    return resolved;
  }

  async savePdf(userId: string, buffer: Buffer): Promise<{ storageKey: string; sha256: string }> {
    const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, '');
    if (!safeUserId) {
      throw new AppError('Invalid user id for storage', 400, 'INVALID_USER_ID');
    }

    const fileId = crypto.randomUUID();
    const storageKey = `${safeUserId}/${fileId}.pdf`;
    const targetPath = this.resolveSafePath(storageKey);

    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, buffer);

    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    return { storageKey, sha256 };
  }

  async readPdf(storageKey: string): Promise<Buffer> {
    const targetPath = this.resolveSafePath(storageKey);
    return fs.readFile(targetPath);
  }

  async deleteFile(storageKey: string): Promise<void> {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      await fs.unlink(targetPath);
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code !== 'ENOENT') {
        throw err;
      }
    }
  }

  async exists(storageKey: string): Promise<boolean> {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      await fs.access(targetPath);
      return true;
    } catch {
      return false;
    }
  }
}

export const storageService: StorageProvider = new LocalStorageService(env.RESOLVED_UPLOAD_DIR);

export function createStorageService(baseDir: string): StorageProvider {
  return new LocalStorageService(baseDir);
}
