import { Client } from 'pg';
import { createConnection } from 'mysql2/promise';
import { MongoClient, ObjectId, Decimal128, Long, Binary } from 'mongodb';
import * as os from 'node:os';
import { isIP } from 'node:net';
import type { DatabaseObject, DatabaseRows } from '@shared/types';
import {
  databaseIdentifier,
  type DatabaseHostConnection,
} from '../providers/database-provider';

export interface DatabaseTenant extends DatabaseHostConnection {
  database: string;
  sourceDatabase?: string;
}
export function objectName(value: string) {
  if (
    !value ||
    value.length > 255 ||
    Array.from(value).some((char) => char.charCodeAt(0) < 32)
  )
    throw new Error('DATABASE_OBJECT_INVALID');
  return value;
}
const pgQuote = (value: string) =>
  '"' + objectName(value).replace(/"/g, '""') + '"';
const myQuote = (value: string) =>
  '`' + objectName(value).replace(/`/g, '``') + '`';

/** Values are bounded before returning them; binary data and deeply nested documents are not expanded. */
export function publicCell(value: unknown, depth = 0): unknown {
  if (value === null || typeof value === 'boolean' || typeof value === 'number')
    return value;
  if (value === undefined) return null;
  if (Buffer.isBuffer(value) || ArrayBuffer.isView(value)) return '[binary]';
  if (value instanceof Date) return value.toISOString();
  if (value instanceof ObjectId) return value.toHexString();
  if (value instanceof Decimal128 || value instanceof Long)
    return value.toString();
  if (value instanceof Binary) return '[binary]';
  if (typeof value === 'string') return value.slice(0, 2048);
  if (typeof value === 'bigint') return value.toString();
  if (typeof value !== 'object') return '[unsupported]';
  if (depth >= 3) return '[nested]';
  if (Array.isArray(value))
    return value.slice(0, 16).map((item) => publicCell(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value)
      .slice(0, 16)
      .map(([key, item]) => [key, publicCell(item, depth + 1)]),
  );
}
export class DatabaseBrowser {
  async session<T>(
    target: DatabaseTenant,
    run: (
      client:
        Client | Awaited<ReturnType<typeof createConnection>> | MongoClient,
    ) => Promise<T>,
  ): Promise<T> {
    databaseIdentifier(target.database, 'database');
    databaseIdentifier(target.username, 'user');
    if (target.engine === 'postgresql') {
      const client = new Client({
        host: target.hostname,
        port: target.port,
        user: target.username,
        password: target.password,
        database: target.database,
        ssl: target.tls ? { rejectUnauthorized: true } : false,
        connectionTimeoutMillis: 5000,
        statement_timeout: 5000,
        query_timeout: 6000,
      });
      try {
        await client.connect();
        await client.query('BEGIN READ ONLY');
        return await run(client);
      } finally {
        await client.end().catch(() => undefined);
      }
    }
    if (target.engine === 'mysql' || target.engine === 'mariadb') {
      const client = await createConnection({
        host: target.hostname,
        port: target.port,
        user: target.username,
        password: target.password,
        database: target.database,
        ssl: target.tls ? { rejectUnauthorized: true } : undefined,
        serverPublicKey: target.serverPublicKey,
        multipleStatements: false,
        connectTimeout: 5000,
      });
      try {
        await client.query({
          sql:
            target.engine === 'mariadb'
              ? 'SET SESSION max_statement_time=5'
              : 'SET SESSION max_execution_time=5000',
          timeout: 5000,
        });
        await client.query('START TRANSACTION READ ONLY');
        return await run(client);
      } finally {
        client.destroy();
      }
    }
    const host =
      isIP(target.hostname) === 6 ? `[${target.hostname}]` : target.hostname;
    const client = new MongoClient(`mongodb://${host}:${target.port}`, {
      runtimeAdapters: { os },
      auth: { username: target.username, password: target.password },
      authSource: target.database,
      tls: target.tls,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 6000,
      maxPoolSize: 1,
    });
    try {
      await client.connect();
      return await run(client);
    } finally {
      await client.close();
    }
  }
  async objects(target: DatabaseTenant): Promise<DatabaseObject[]> {
    return this.session(target, async (client) => {
      if (client instanceof Client) {
        const result = await client.query<{
          schema: string;
          name: string;
          kind: string;
        }>(
          "SELECT table_schema AS schema, table_name AS name, table_type AS kind FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema') ORDER BY table_schema,table_name LIMIT 200",
        );
        return result.rows;
      }
      if (client instanceof MongoClient) {
        const cursor = client
          .db(target.database)
          .listCollections(
            {},
            { nameOnly: true, authorizedCollections: true, maxTimeMS: 5000 },
          );
        const rows: Array<{ name: string }> = [];
        try {
          for await (const row of cursor) {
            rows.push(row);
            if (rows.length >= 200) break;
          }
        } finally {
          await cursor.close();
        }
        return rows
          .filter((row) => !row.name.startsWith('system.'))
          .map((row) => ({
            schema: target.database,
            name: row.name,
            kind: 'collection',
          }));
      }
      const [rows] = await client.query(
        {
          sql: 'SELECT TABLE_SCHEMA AS `schema`,TABLE_NAME AS name,TABLE_TYPE AS kind FROM information_schema.TABLES WHERE TABLE_SCHEMA=? ORDER BY TABLE_NAME LIMIT 200',
          timeout: 5000,
        },
        [target.database],
      );
      return rows as DatabaseObject[];
    });
  }
  async rows(
    target: DatabaseTenant,
    schema: string,
    name: string,
    page = 0,
    search = '',
  ): Promise<DatabaseRows> {
    if (
      !Number.isInteger(page) ||
      page < 0 ||
      page > 1000 ||
      search.length > 100
    )
      throw new Error('DATABASE_QUERY_INVALID');
    objectName(schema);
    objectName(name);
    // Enumerate with the tenant credentials before quoting identifiers, preventing namespace escalation.
    if (
      !(await this.objects(target)).some(
        (item) => item.schema === schema && item.name === name,
      )
    )
      throw new Error('DATABASE_OBJECT_INVALID');
    return this.session(target, async (client) => {
      let columns: string[];
      let raw: Record<string, unknown>[];
      if (client instanceof Client) {
        columns = (
          await client.query<{ name: string }>(
            'SELECT column_name AS name FROM information_schema.columns WHERE table_schema=$1 AND table_name=$2 ORDER BY ordinal_position LIMIT 64',
            [schema, name],
          )
        ).rows.map((row) => row.name);
        if (!columns.length)
          return { columns: [], rows: [], page, hasMore: false };
        const projection = columns
          .map((col) => `left(${pgQuote(col)}::text,2048) AS ${pgQuote(col)}`)
          .join(',');
        const filter = search
          ? ' WHERE ' +
            columns.map((col) => `${pgQuote(col)}::text ILIKE $1`).join(' OR ')
          : '';
        const params = search
          ? [`%${search}%`, 51, page * 50]
          : [51, page * 50];
        raw = (
          await client.query(
            `SELECT ${projection} FROM ${pgQuote(schema)}.${pgQuote(name)}${filter} LIMIT $${params.length - 1} OFFSET $${params.length}`,
            params,
          )
        ).rows as Record<string, unknown>[];
      } else if (client instanceof MongoClient) {
        if (schema !== target.database)
          throw new Error('DATABASE_OBJECT_INVALID');
        // Field-specific filtering uses literal regular expressions, never user-supplied query operators.
        const filter = search
          ? {
              name: {
                $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
                $options: 'i',
              },
            }
          : {};
        const cursor = client
          .db(target.database)
          .collection(name)
          .find(filter, { maxTimeMS: 5000 })
          .skip(page * 50)
          .limit(51)
          .batchSize(1);
        raw = [];
        let documentBytes = 0;
        try {
          for await (const row of cursor) {
            const item = publicCell(row) as Record<string, unknown>;
            documentBytes += Buffer.byteLength(JSON.stringify(item));
            if (documentBytes > 2 * 1024 ** 2)
              throw new Error('DATABASE_RESULT_TOO_LARGE');
            raw.push(item);
          }
        } finally {
          await cursor.close();
        }
        columns = [...new Set(raw.flatMap((row) => Object.keys(row)))].slice(
          0,
          64,
        );
      } else {
        if (schema !== target.database)
          throw new Error('DATABASE_OBJECT_INVALID');
        const [fields] = await client.query(
          {
            sql: 'SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME=? ORDER BY ORDINAL_POSITION LIMIT 64',
            timeout: 5000,
          },
          [schema, name],
        );
        columns = (fields as Array<{ name: string }>).map((row) => row.name);
        if (!columns.length)
          return { columns: [], rows: [], page, hasMore: false };
        const projection = columns
          .map(
            (col) =>
              `LEFT(CAST(${myQuote(col)} AS CHAR),2048) AS ${myQuote(col)}`,
          )
          .join(',');
        const filter = search
          ? ' WHERE ' +
            columns
              .map((col) => `CAST(${myQuote(col)} AS CHAR) LIKE ?`)
              .join(' OR ')
          : '';
        const [rows] = await client.query(
          {
            sql: `SELECT ${projection} FROM ${myQuote(schema)}.${myQuote(name)}${filter} LIMIT 51 OFFSET ${page * 50}`,
            timeout: 5000,
          },
          search ? columns.map(() => `%${search}%`) : [],
        );
        raw = rows as Record<string, unknown>[];
      }
      const rows: Record<string, unknown>[] = [];
      let bytes = 0;
      for (const row of raw.slice(0, 50)) {
        const item = Object.fromEntries(
          columns.map((col) => [col, publicCell(row[col])]),
        );
        bytes += Buffer.byteLength(JSON.stringify(item));
        if (bytes > 2 * 1024 * 1024)
          throw new Error('DATABASE_RESULT_TOO_LARGE');
        rows.push(item);
      }
      return { columns, rows, page, hasMore: raw.length > rows.length };
    });
  }
}
