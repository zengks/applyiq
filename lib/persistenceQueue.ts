export interface SyncStatus {
  pending: number;
  saving: boolean;
  error: string;
}

const STALE_MESSAGE = 'This change could not be saved because the item changed or was removed elsewhere. Reload saved data to see the latest version.';

/**
 * Errors the database will return again on every retry. They are reported and dropped
 * so one refused write never blocks the writes queued after it. Network and server
 * failures stay retryable.
 */
function finalMessage(error: unknown): string | null {
  if (!error || typeof error !== 'object' || !('code' in error) || typeof error.code !== 'string') return null;
  const { code } = error;
  // P0001: a raise_exception from our own functions (plan limits, revision conflicts).
  if (code === 'P0001' && 'message' in error) return String(error.message);
  // PGRST116: an update matched no row. 22/23: invalid data or a broken reference. 42501: refused by RLS.
  if (code === 'PGRST116' || code === '42501' || code.startsWith('22') || code.startsWith('23')) return STALE_MESSAGE;
  return null;
}

/** Keep writes ordered and retain retryable failures until the user retries them. */
export class PersistenceQueue {
  private jobs: Array<{
    run: () => Promise<void>;
    resolve?: (saved: boolean) => void;
    onRejected?: (message: string) => void;
  }> = [];
  private running = false;
  private error = '';

  constructor(private readonly onChange: (status: SyncStatus) => void) {}

  get pending() { return this.jobs.length; }

  discard() {
    if (this.running) return;
    for (const job of this.jobs) job.resolve?.(false);
    this.jobs = [];
    this.error = '';
    this.publish();
  }

  enqueue(run: () => Promise<void>, onRejected?: (message: string) => void): Promise<boolean> {
    return new Promise(resolve => {
      this.jobs.push({ run, resolve, onRejected });
      this.publish();
      if (this.error) {
        resolve(false);
        this.jobs[this.jobs.length - 1].resolve = undefined;
      } else void this.flush();
    });
  }

  async retry() {
    this.error = '';
    await this.flush();
  }

  private publish() {
    this.onChange({ pending: this.jobs.length, saving: this.running, error: this.error });
  }

  private async flush() {
    if (this.running || this.error) return;
    this.running = true;
    this.publish();
    try {
      while (this.jobs.length) {
        const job = this.jobs[0];
        try {
          await job.run();
          this.jobs.shift();
          job.resolve?.(true);
        } catch (error) {
          const final = finalMessage(error);
          if (final) {
            console.error('Database refused save:', error);
            this.jobs.shift();
            job.resolve?.(false);
            job.onRejected?.(final);
            this.publish();
            continue;
          }
          console.error('Database save failed:', error);
          this.error = 'Your changes could not be saved. Keep this page open and retry.';
          for (const pending of this.jobs) {
            pending.resolve?.(false);
            pending.resolve = undefined;
          }
          break;
        }
        this.publish();
      }
    } finally {
      this.running = false;
      this.publish();
    }
  }
}
