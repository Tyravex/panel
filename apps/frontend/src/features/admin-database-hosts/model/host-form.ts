import type {
  AdminDatabaseHostDetails,
  DatabaseHostConfiguration,
  ServiceDatabaseEngine,
} from "@shared/types";
export const databaseEngines = [
  { value: "postgresql", label: "PostgreSQL", port: 5432 },
  { value: "mysql", label: "MySQL", port: 3306 },
  { value: "mariadb", label: "MariaDB", port: 3306 },
  { value: "mongodb", label: "MongoDB", port: 27017 },
] as const;
export const engineLabel = (engine: string) =>
  databaseEngines.find((item) => item.value === engine)?.label ?? engine;
export interface HostForm extends DatabaseHostConfiguration {
  password: string;
  authDatabase: string;
  serverPublicKey: string;
}
export const emptyHostForm = (): HostForm => ({
  name: "",
  engine: "postgresql",
  hostname: "",
  port: 5432,
  tls: true,
  enabled: false,
  maxDatabases: 100,
  username: "",
  password: "",
  authDatabase: "",
  serverPublicKey: "",
});
export function hostEditForm(host: AdminDatabaseHostDetails): HostForm {
  return {
    name: host.name,
    engine: host.engine,
    hostname: host.hostname,
    port: host.port,
    tls: host.tls,
    enabled: host.enabled,
    maxDatabases: host.maxDatabases,
    username: host.username,
    password: "",
    authDatabase: host.authDatabase ?? "",
    serverPublicKey: host.serverPublicKey ?? "",
  };
}
/** An untouched password is omitted, so it cannot overwrite an existing encrypted value. */
export function hostInput(form: HostForm): DatabaseHostConfiguration {
  return {
    name: form.name.trim(),
    engine: form.engine,
    hostname: form.hostname.trim(),
    port: form.port,
    tls: form.tls,
    enabled: form.enabled,
    maxDatabases: form.maxDatabases,
    username: form.username.trim(),
    ...(form.password ? { password: form.password } : {}),
    ...(form.authDatabase ? { authDatabase: form.authDatabase.trim() } : {}),
    ...(form.serverPublicKey
      ? { serverPublicKey: form.serverPublicKey.trim() }
      : {}),
  };
}
export function selectHostEngine(
  form: HostForm,
  engine: ServiceDatabaseEngine,
): HostForm {
  return {
    ...form,
    engine,
    port: databaseEngines.find((item) => item.value === engine)!.port,
    authDatabase: engine === "mongodb" ? "admin" : "",
    serverPublicKey: "",
  };
}
