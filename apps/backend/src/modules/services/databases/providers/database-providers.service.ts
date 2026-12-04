import { Injectable } from '@nestjs/common';
import type { DatabaseEngine, DatabaseProvider } from './database-provider';
import { PostgresDatabaseProvider } from './postgres.provider';
import { MysqlDatabaseProvider } from './mysql.provider';
import { MongoDatabaseProvider } from './mongo.provider';
@Injectable()
export class DatabaseProvidersService {
  private readonly providers: Record<DatabaseEngine, DatabaseProvider> = {
    postgresql: new PostgresDatabaseProvider(),
    mysql: new MysqlDatabaseProvider(),
    mariadb: new MysqlDatabaseProvider(),
    mongodb: new MongoDatabaseProvider(),
  };
  for(engine: DatabaseEngine): DatabaseProvider {
    return this.providers[engine];
  }
}
