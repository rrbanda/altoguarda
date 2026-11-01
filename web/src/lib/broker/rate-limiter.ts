/**
 * Token-bucket rate limiter for IBKR API
 *
 * IBKR allows ~50 req/sec. We use a conservative 40 req/sec
 * with a burst capacity of 10. Overflow requests wait in queue.
 */

export class RateLimiter {
  private tokens: number;
  private readonly maxTokens: number;
  private readonly refillRate: number; // tokens per ms
  private lastRefill: number;
  private readonly queue: Array<() => void> = [];

  constructor(
    maxRequestsPerSecond: number = 40,
    burstCapacity: number = 10
  ) {
    this.maxTokens = burstCapacity;
    this.tokens = burstCapacity;
    this.refillRate = maxRequestsPerSecond / 1000;
    this.lastRefill = Date.now();
  }

  private refill(): void {
    const now = Date.now();
    const elapsed = now - this.lastRefill;
    this.tokens = Math.min(
      this.maxTokens,
      this.tokens + elapsed * this.refillRate
    );
    this.lastRefill = now;
  }

  async acquire(): Promise<void> {
    this.refill();

    if (this.tokens >= 1) {
      this.tokens -= 1;
      return;
    }

    // Wait for a token
    return new Promise<void>((resolve) => {
      this.queue.push(resolve);
      setTimeout(() => this.processQueue(), Math.ceil(1 / this.refillRate));
    });
  }

  private processQueue(): void {
    this.refill();
    while (this.queue.length > 0 && this.tokens >= 1) {
      this.tokens -= 1;
      const resolve = this.queue.shift()!;
      resolve();
    }

    if (this.queue.length > 0) {
      setTimeout(() => this.processQueue(), Math.ceil(1 / this.refillRate));
    }
  }
}
