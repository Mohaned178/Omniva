import { Injectable } from '@nestjs/common';
import { DatabaseClient } from '../platform/database/database-client.js';

/** Whether a user has two-factor sign-in on. */
@Injectable()
export class TwoFactorStatus {
  constructor(private readonly database: DatabaseClient) {}

  async isOn(userId: string): Promise<boolean> {
    const user = await this.database.user.findUnique({
      where: { id: userId },
      select: { twoFactorEnabled: true },
    });
    return user?.twoFactorEnabled === true;
  }
}
