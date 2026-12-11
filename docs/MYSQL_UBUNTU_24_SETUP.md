# Guía de Instalación de MySQL y Migración en Ubuntu 24.04 LTS

Esta guía cubre la instalación de **MySQL Server 8.0** en el servidor de producción (**Ubuntu 24.04 LTS**), la creación de un **usuario exclusivo de base de datos** (sin usar `root` en la aplicación), la ejecución de las migraciones idempotentes de esquema y la migración de los datos existentes desde SQLite (`prisma/dev.db`).

---

## 1. Instalar y asegurar MySQL Server 8.0 en Ubuntu 24.04 LTS

Conéctate por SSH al servidor (`ssh goberti@38.191.221.12`) y ejecuta:

```bash
# 1. Actualizar índices e instalar MySQL Server 8.0
sudo apt update
sudo apt install -y mysql-server

# 2. Verificar que el servicio esté activo y habilitado al arranque
sudo systemctl enable --now mysql
sudo systemctl status mysql --no-pager
```

### Asegurar la instalación (opcional pero recomendado)

```bash
sudo mysql_secure_installation
```

Recomendaciones al responder el asistente:
- **VALIDATE PASSWORD COMPONENT:** `Y` (nivel `MEDIUM` o `STRONG`).
- **Remove anonymous users:** `Y`
- **Disallow root login remotely:** `Y`
- **Remove test database:** `Y`
- **Reload privilege tables now:** `Y`

> **Seguridad de red:** Por defecto en Ubuntu 24.04 LTS, MySQL escucha únicamente en `127.0.0.1` (`bind-address = 127.0.0.1` en `/etc/mysql/mysql.conf.d/mysqld.cnf`). Mantén esa configuración para que el puerto `3306` **no** quede expuesto a Internet.

---

## 2. Crear la base de datos y el usuario exclusivo de aplicación

En producción **nunca** se debe usar `root` en `.env`. Crea un usuario exclusivo (`asistencia_app`) con privilegios totales **únicamente** sobre la base de datos `asistencia_eventos`.

Reemplaza `TU_CLAVE_SEGURA_AQUI` por una contraseña fuerte (sin caracteres que requieran escape URL como `@`, `#`, `:`, `/` o `%`, o codifícalos si los usas):

```bash
sudo mysql <<'SQL'
CREATE DATABASE IF NOT EXISTS `asistencia_eventos`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'asistencia_app'@'localhost'
  IDENTIFIED BY 'TU_CLAVE_SEGURA_AQUI';

CREATE USER IF NOT EXISTS 'asistencia_app'@'127.0.0.1'
  IDENTIFIED BY 'TU_CLAVE_SEGURA_AQUI';

GRANT ALL PRIVILEGES ON `asistencia_eventos`.* TO 'asistencia_app'@'localhost';
GRANT ALL PRIVILEGES ON `asistencia_eventos`.* TO 'asistencia_app'@'127.0.0.1';

FLUSH PRIVILEGES;
SQL
```

### Probar la conexión con el usuario exclusivo

```bash
mysql -u asistencia_app -p -h 127.0.0.1 asistencia_eventos -e "SELECT DATABASE(), CURRENT_USER();"
```

---

## 3. Respaldar SQLite y actualizar el proyecto en el servidor

Antes de migrar, saca una copia de seguridad de la base de datos SQLite actual en producción:

```bash
cd /var/www/asistenciaeventos
cp prisma/dev.db ~/backup_dev_$(date +%F_%H%M).db
```

Sube el paquete actualizado desde tu equipo Windows (usando `empaquetar-seguro.bat` + `scp` o `git pull origin main` si ya subiste los cambios a GitHub) y luego en el servidor:

```bash
cd /var/www/asistenciaeventos
npm install
```

---

## 4. Configurar `.env` en producción

Edita `/var/www/asistenciaeventos/.env` y configura `DATABASE_URL` apuntando al usuario exclusivo creado en el paso 2:

```env
DATABASE_URL="mysql://asistencia_app:TU_CLAVE_SEGURA_AQUI@127.0.0.1:3306/asistencia_eventos"
```

Protege los permisos del archivo `.env`:

```bash
chmod 600 /var/www/asistenciaeventos/.env
```

---

## 5. Ejecutar migración de esquema, migración de datos y compilar

```bash
cd /var/www/asistenciaeventos

# 1. Generar el cliente de Prisma para MySQL
npm run db:generate

# 2. Crear tablas, índices y tabla de control `_schema_migrations` (idempotente)
npm run db:migrate

# 3. Verificar estado de las migraciones
npm run db:status

# 4. Migrar los datos existentes desde SQLite a MySQL (idempotente)
npm run db:migrate:data -- --sqlite /var/www/asistenciaeventos/prisma/dev.db

# 5. Compilar Next.js y recargar PM2
npm run build
pm2 reload asistencia-eventos
pm2 logs asistencia-eventos --lines 30 --nostream
```

---

## 6. Cómo funcionan las migraciones futuras (idempotentes)

El proyecto cuenta con la tabla de control `_schema_migrations` que registra:
- `filename`: nombre ordenado del archivo SQL (ej. `001_initial_schema.sql`).
- `checksum`: huella SHA-256 del archivo aplicado.
- `appliedAt`: fecha y hora de ejecución.
- `executionMs`: duración en milisegundos.

### Para agregar un nuevo cambio de esquema en el futuro:
1. Actualiza `prisma/schema.prisma`.
2. Crea un nuevo archivo secuencial en `migrations/`, por ejemplo `migrations/002_agregar_campo_ejemplo.sql`, escribiendo SQL **idempotente** (usando `CREATE TABLE IF NOT EXISTS` o comprobación en `INFORMATION_SCHEMA.COLUMNS` / `INFORMATION_SCHEMA.STATISTICS` antes de un `ALTER TABLE`).
3. Ejecuta:
   ```bash
   npm run db:migrate
   npm run db:generate
   ```
El ejecutor (`scripts/run-migrations.mjs`) omitirá automáticamente todas las migraciones ya registradas en `_schema_migrations` y ejecutará **únicamente las pendientes**.
