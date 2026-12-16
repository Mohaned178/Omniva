import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { PrismaClient } from '../../generated/prisma/client.js';
import { AppConfig } from '../config/app-config.js';

/**
 * The role every connection switches to as it opens, created by the
 * `application_database_role` migration. It cannot bypass row-level security, so PostgreSQL
 * enforces workspace isolation on every query the application makes (ADR 0009).
 */
const APPLICATION_ROLE = 'omniva_app';

/** The Prisma client. It connects on first query, so nothing touches the database at import. */
@Injectable()
export class DatabaseClient extends PrismaClient implements OnModuleDestroy {
  private readonly pool: pg.Pool;

  constructor(config: AppConfig) {
    const pool = new pg.Pool({
      connectionString: config.databaseUrl,
      options: `-c role=${APPLICATION_ROLE}`,
      max: config.databasePoolSize,
    });
    // A connection pooler may drop the startup options above (Supabase's does), so each new
    // connection also switches by statement. A client runs its queries in order, so this runs
    // before any query of the application's. Should it fail, every scoped transaction refuses
    // (workspace-scoping.ts), so a connection that kept its login role never reads a row.
    pool.on('connect', (client) => {
      client.query(`SET ROLE ${APPLICATION_ROLE}`).catch(() => undefined);
    });
    super({ adapter: new PrismaPg(pool) });
    this.pool = pool;
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    await this.pool.end();
  }

  /** Resolves when PostgreSQL answers a trivial query; rejects otherwise. */
  async ping(): Promise<void> {
    await this.$queryRaw`SELECT 1`;
  }
}
