import type { CanActivate, ExecutionContext } from '@nestjs/common';

import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

interface RateLimitRecord {
  count: number;
  resetTime: number;
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly ipRequests = new Map<string, RateLimitRecord>();

  private get limit(): number {
    return 10;
  }

  private get windowMs(): number {
    return 60 * 1000;
  }

  private get maxTrackedIps(): number {
    return 10_000;
  }

  private extractClientIp(req: any): string {
    if (typeof req.ip === 'string' && req.ip) {
      return req.ip;
    }

    const forwarded = req.headers?.['x-forwarded-for'];

    if (typeof forwarded === 'string' && forwarded.trim()) {
      return forwarded.split(',')[0].trim();
    }

    if (Array.isArray(forwarded) && forwarded[0]) {
      return String(forwarded[0]).split(',')[0].trim();
    }

    return req.socket?.remoteAddress ?? 'unknown';
  }

  private pruneExpired(now: number): void {
    for (const [key, entry] of this.ipRequests) {
      if (now > entry.resetTime) {
        this.ipRequests.delete(key);
      }
    }
  }

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const ip = this.extractClientIp(req);
    const now = Date.now();

    if (this.ipRequests.size >= this.maxTrackedIps) {
      this.pruneExpired(now);
    }

    const record = this.ipRequests.get(ip);

    if (!record || now > record.resetTime) {
      this.ipRequests.set(ip, {
        count: 1,
        resetTime: now + this.windowMs,
      });
      return true;
    }

    if (record.count >= this.limit) {
      throw new HttpException(
        'Too many requests. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    record.count += 1;
    return true;
  }
}
