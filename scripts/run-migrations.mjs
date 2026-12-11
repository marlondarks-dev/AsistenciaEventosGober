#!/usr/bin/env node
import 'dotenv/config'
import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import mysql from 'mysql2/promise'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')
const MIGRATIONS_DIR = path.join(ROOT_DIR, 'migrations')

function parseMysqlUrl(dbUrl) {
  if (!dbUrl) {
    throw new Error('DATABASE_URL no está definida en el archivo .env')
  }
  const url = new URL(dbUrl)
  if (!url.protocol.startsWith('mysql')) {
    throw new Error(`DATABASE_URL debe usar protocolo mysql:// (actual: ${url.protocol})`)
  }
  const database = url.pathname.replace(/^\//, '')
  if (!database) {
    throw new Error('DATABASE_URL debe especificar el nombre de la base de datos (ej. /asistencia_eventos)')
  }
  return {
    host: url.hostname || '127.0.0.1',
    port: url.port ? Number(url.port) : 3306,
    user: decodeURIComponent(url.username || 'root'),
    password: decodeURIComponent(url.password || ''),
    database
  }
}

function sha256(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex')
}

async function main() {
  const args = process.argv.slice(2)
  const statusOnly = args.includes('--status')
  const forceReapply = args.includes('--force')

  const cfg = parseMysqlUrl(process.env.DATABASE_URL)
  console.log(`\n[MySQL] Conectando a ${cfg.user}@${cfg.host}:${cfg.port} (DB: ${cfg.database})...`)

  // 1. Conectar sin seleccionar BD para garantizar CREATE DATABASE IF NOT EXISTS
  const conn = await mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    multipleStatements: true
  })

  try {
    const [verRows] = await conn.query('SELECT VERSION() AS version')
    console.log(`[MySQL] Motor detectado: ${verRows[0].version}`)

    // Crear la base de datos si no existe (si el usuario en producción solo tiene permisos sobre la BD ya creada, continúa con USE)
    try {
      await conn.query(
        `CREATE DATABASE IF NOT EXISTS \`${cfg.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      )
    } catch (createErr) {
      if (createErr.code !== 'ER_DBACCESS_DENIED_ERROR' && createErr.code !== 'ER_ACCESS_DENIED_ERROR') {
        throw createErr
      }
      console.log(`[MySQL] Nota: usuario sin privilegio global CREATE DATABASE; usando BD existente \`${cfg.database}\`.`)
    }

    await conn.query(`USE \`${cfg.database}\``)

    // 2. Garantizar tabla de control _schema_migrations
    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`_schema_migrations\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`migration_name\` VARCHAR(255) NOT NULL,
        \`checksum\` VARCHAR(64) NOT NULL,
        \`applied_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`execution_ms\` INT NOT NULL DEFAULT 0,
        \`status\` VARCHAR(32) NOT NULL DEFAULT 'APPLIED',
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`_schema_migrations_name_key\` (\`migration_name\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    // 3. Leer migraciones ya aplicadas
    const [appliedRows] = await conn.query(
      'SELECT migration_name, checksum, applied_at, execution_ms, status FROM `_schema_migrations` ORDER BY id ASC'
    )
    const appliedMap = new Map(appliedRows.map(r => [r.migration_name, r]))

    // 4. Descubrir archivos *.sql en /migrations
    if (!fs.existsSync(MIGRATIONS_DIR)) {
      console.log('[Migraciones] No existe el directorio migrations/. Nada que ejecutar.')
      return
    }
    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter(f => f.toLowerCase().endsWith('.sql'))
      .sort((a, b) => a.localeCompare(b))

    if (statusOnly) {
      console.log('\n=== ESTADO DE MIGRACIONES ===')
      for (const file of files) {
        const rawSql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8')
        const sum = sha256(rawSql)
        const rec = appliedMap.get(file)
        if (rec) {
          const drift = rec.checksum !== sum ? ' (⚠️ CHECKSUM MODIFICADO)' : ''
          console.log(`  [APLICADA]  ${file}  | ${new Date(rec.applied_at).toISOString()} (${rec.execution_ms}ms)${drift}`)
        } else {
          console.log(`  [PENDIENTE] ${file}`)
        }
      }
      return
    }

    let appliedCount = 0
    let skippedCount = 0

    for (const file of files) {
      const fullPath = path.join(MIGRATIONS_DIR, file)
      const rawSql = fs.readFileSync(fullPath, 'utf8')
      const sum = sha256(rawSql)
      const existing = appliedMap.get(file)

      if (existing && existing.status === 'APPLIED' && !forceReapply) {
        if (existing.checksum !== sum) {
          console.warn(`[WARN] ${file} ya fue aplicada, pero su contenido cambió. Crea una nueva migración (ej. 002_...) o usa --force si deseas re-ejecutarla.`)
        } else {
          console.log(`[SKIP] ${file} (ya aplicada el ${new Date(existing.applied_at).toISOString()})`)
        }
        skippedCount++
        continue
      }

      // Adaptar dinámicamente el nombre de la BD si difiere de `asistencia_eventos`
      // y remover CREATE DATABASE si el usuario no tiene privilegio global (ya se ejecutó arriba)
      let sqlToRun = rawSql.replace(/`asistencia_eventos`/g, `\`${cfg.database}\``)
      sqlToRun = sqlToRun.replace(/CREATE\s+DATABASE\s+IF\s+NOT\s+EXISTS[\s\S]*?;\s*/gi, '')
      sqlToRun = sqlToRun.replace(/USE\s+`[^`]+`\s*;\s*/gi, '')

      console.log(`[RUN ] Ejecutando migración ${file}...`)
      const t0 = Date.now()
      try {
        await conn.query(sqlToRun)
        const elapsed = Date.now() - t0

        await conn.query(
          `INSERT INTO \`_schema_migrations\` (migration_name, checksum, applied_at, execution_ms, status)
           VALUES (?, ?, NOW(3), ?, 'APPLIED')
           ON DUPLICATE KEY UPDATE
             checksum = VALUES(checksum),
             applied_at = NOW(3),
             execution_ms = VALUES(execution_ms),
             status = 'APPLIED'`,
          [file, sum, elapsed]
        )

        console.log(`[OK  ] ${file} aplicada en ${elapsed} ms.`)
        appliedCount++
      } catch (migErr) {
        console.error(`[FAIL] Error ejecutando ${file}:`, migErr.message)
        throw migErr
      }
    }

    console.log(`\n=== RESUMEN: ${appliedCount} aplicada(s), ${skippedCount} omitida(s) (idempotente) ===\n`)
  } finally {
    await conn.end()
  }
}

main().catch(err => {
  console.error('\n[ERROR FATAL EN MIGRACIÓN]', err.message)
  process.exit(1)
})
