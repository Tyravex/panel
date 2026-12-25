#!/bin/sh
set -eu

# Each upstream repository is verified by APT against its dedicated signing key.
apt-get update
apt-get install -y --no-install-recommends ca-certificates curl gnupg openssl
install -d -m 0755 /usr/share/keyrings
curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | gpg --dearmor -o /usr/share/keyrings/tyravex-postgresql.gpg
curl -fsSL https://pgp.mongodb.com/server-8.0.asc | gpg --dearmor -o /usr/share/keyrings/tyravex-mongodb.gpg
curl -fsSL https://repo.mysql.com/RPM-GPG-KEY-mysql-2025 | gpg --dearmor -o /usr/share/keyrings/tyravex-mysql.gpg
printf '%s\n' 'deb [signed-by=/usr/share/keyrings/tyravex-postgresql.gpg] https://apt.postgresql.org/pub/repos/apt bookworm-pgdg main' > /etc/apt/sources.list.d/tyravex-postgresql.list
printf '%s\n' 'deb [signed-by=/usr/share/keyrings/tyravex-mongodb.gpg] https://repo.mongodb.org/apt/debian bookworm/mongodb-org/8.0 main' > /etc/apt/sources.list.d/tyravex-mongodb.list
printf '%s\n' 'deb [signed-by=/usr/share/keyrings/tyravex-mysql.gpg] https://repo.mysql.com/apt/debian/ bookworm mysql-8.4-lts' > /etc/apt/sources.list.d/tyravex-mysql.list
apt-get update
apt-get install -y --no-install-recommends postgresql-client-15 postgresql-client-16 postgresql-client-17 postgresql-client-18 mongodb-database-tools mysql-community-client-core mysql-community-client-plugins

# MySQL and MariaDB ship conflicting /usr/bin names. Keep the actual MySQL client
# separately; substituting MariaDB's compatibility symlink breaks MySQL options.
install -d /opt/tyravex-mysql/bin /opt/tyravex-mysql/lib
cp /usr/bin/mysql /usr/bin/mysqldump /opt/tyravex-mysql/bin/
cp -a /usr/lib/mysql /opt/tyravex-mysql/lib/
apt-get remove -y mysql-community-client-core mysql-community-client-plugins
apt-get install -y --no-install-recommends mariadb-client
cp -a /opt/tyravex-mysql/lib/mysql /usr/lib/

pg_dump --version
pg_restore --version
/opt/tyravex-mysql/bin/mysql --version
/opt/tyravex-mysql/bin/mysqldump --version
mariadb --version
mariadb-dump --version
mongodump --version
mongorestore --version
rm -rf /var/lib/apt/lists/*
