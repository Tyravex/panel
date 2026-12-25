import { ServiceUnavailableException } from '@nestjs/common';

/** Bound expensive reads and multipart buffers independently of connection-pool admission. */
export class DatabaseAdmission {
  private readonly held = new Set<string>();
  enter(key: string) {
    if (this.held.has(key) || this.held.size >= 4)
      throw new ServiceUnavailableException('DATABASE_BUSY');
    this.held.add(key);
    let released = false;
    return () => {
      if (!released) {
        released = true;
        this.held.delete(key);
      }
    };
  }
}
