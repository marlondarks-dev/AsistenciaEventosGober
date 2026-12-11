#!/usr/bin/env node
import 'dotenv/config'
import fs from 'fs'
import path from 'path'
import mysql from 'mysql2/promise'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')

function parseMysqlUrl(dbUrl) {
  if (!dbUrl) {
    throw new Error('DATABASE_URL no está definida en el archivo .env')
  }
  const url = new URL(dbUrl)
  const database = url.pathname.replace(/^\//, '')
  return {
    host: url.hostname || '127.0.0.1',
    port: url.port ? Number(url.port) : 3306,
    user: decodeURIComponent(url.username || 'root'),
    password: decodeURIComponent(url.password || ''),
    database
  }
}

function toMysqlDate(val) {
  if (val === null || val === undefined || val === '') return null
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val
  if (typeof val === 'number') {
    // Prisma SQLite guarda fechas en milisegundos epoch
    const d = new Date(val)
    return isNaN(d.getTime()) ? null : d
  }
  const str = String(val).trim()
  if (/^\d+$/.test(str)) {
    const num = Number(str)
    const d = new Date(num > 1e12 ? num : num * 1000)
    return isNaN(d.getTime()) ? null : d
  }
  const d = new Date(str)
  return isNaN(d.getTime()) ? null : d
}

async function openSqliteReader(sqlitePath) {
  // 1. Preferir node:sqlite nativo (Node >= 22.5)
  try {
    const sqliteMod = await import('node:sqlite')
    const db = new sqliteMod.DatabaseSync(sqlitePath, { readOnly: true })
    return {
      engine: 'node:sqlite',
      tableExists(tableName) {
        const r = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = ?").get(tableName)
        return Boolean(r)
      },
      getAll(tableName) {
        return db.prepare(`SELECT * FROM "${tableName}"`).all()
      },
      close() {
        db.close()
      }
    }
  } catch {
    // 2. Fallback portable con sql.js (WASM, compatible con Node 18/20/22/24 en Ubuntu 24 LTS)
    const initSqlJs = (await import('sql.js')).default
    const SQL = await initSqlJs()
    const buf = fs.readFileSync(sqlitePath)
    const db = new SQL.Database(buf)
    return {
      engine: 'sql.js (WASM)',
      tableExists(tableName) {
        const res = db.exec(`SELECT name FROM sqlite_master WHERE type='table' AND name='${tableName.replace(/'/g, "''")}'`)
        return res.length > 0 && res[0].values.length > 0
      },
      getAll(tableName) {
        const res = db.exec(`SELECT * FROM "${tableName}"`)
        if (res.length === 0) return []
        const { columns, values } = res[0]
        return values.map(row => {
          const obj = {}
          columns.forEach((col, i) => { obj[col] = row[i] })
          return obj
        })
      },
      close() {
        db.close()
      }
    }
  }
}

async function main() {
  const args = process.argv.slice(2)
  const sqliteIdx = args.indexOf('--sqlite')
  const sqlitePath = sqliteIdx !== -1 && args[sqliteIdx + 1]
    ? path.resolve(args[sqliteIdx + 1])
    : path.join(ROOT_DIR, 'prisma', 'dev.db')

  if (!fs.existsSync(sqlitePath)) {
    throw new Error(`No se encontró el archivo SQLite en: ${sqlitePath}\nUsa --sqlite /ruta/al/dev.db para especificar otro archivo.`)
  }

  const cfg = parseMysqlUrl(process.env.DATABASE_URL)
  console.log(`\n=============================================================`)
  console.log(` MIGRACIÓN IDEMPOTENTE DE DATOS: SQLite -> MySQL`)
  console.log(` Origen : ${sqlitePath}`)
  console.log(` Destino: ${cfg.user}@${cfg.host}:${cfg.port}/${cfg.database}`)
  console.log(`=============================================================\n`)

  const sqlite = await openSqliteReader(sqlitePath)
  console.log(`[SQLite] Lector inicializado con: ${sqlite.engine}`)

  const conn = await mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database
  })

  try {
    const summary = []

    // 1. User
    if (sqlite.tableExists('User')) {
      const rows = sqlite.getAll('User')
      for (const r of rows) {
        await conn.execute(
          `INSERT INTO \`User\` (id, email, passwordHash, name, role, assignedEventId, createdAt, updatedAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             email = VALUES(email),
             passwordHash = VALUES(passwordHash),
             name = VALUES(name),
             role = VALUES(role),
             assignedEventId = VALUES(assignedEventId),
             updatedAt = VALUES(updatedAt)`,
          [
            r.id,
            r.email,
            r.passwordHash,
            r.name,
            r.role || 'AUXILIAR',
            r.assignedEventId ?? null,
            toMysqlDate(r.createdAt) || new Date(),
            toMysqlDate(r.updatedAt) || new Date()
          ]
        )
      }
      const [[{ c }]] = await conn.query('SELECT COUNT(*) AS c FROM `User`')
      summary.push({ table: 'User', sqlite: rows.length, mysql: c })
    }

    // 2. Event
    if (sqlite.tableExists('Event')) {
      const rows = sqlite.getAll('Event')
      for (const r of rows) {
        await conn.execute(
          `INSERT INTO \`Event\` (id, name, description, startDate, endDate, location, organizer, capacity, status, imageUrl, requiredFields, createdAt, updatedAt, deadline, successMessage)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             name = VALUES(name),
             description = VALUES(description),
             startDate = VALUES(startDate),
             endDate = VALUES(endDate),
             location = VALUES(location),
             organizer = VALUES(organizer),
             capacity = VALUES(capacity),
             status = VALUES(status),
             imageUrl = VALUES(imageUrl),
             requiredFields = VALUES(requiredFields),
             updatedAt = VALUES(updatedAt),
             deadline = VALUES(deadline),
             successMessage = VALUES(successMessage)`,
          [
            r.id,
            r.name,
            r.description ?? null,
            toMysqlDate(r.startDate) || new Date(),
            toMysqlDate(r.endDate) || new Date(),
            r.location ?? null,
            r.organizer ?? null,
            r.capacity !== undefined && r.capacity !== null && r.capacity !== '' ? Number(r.capacity) : null,
            r.status || 'BORRADOR',
            r.imageUrl ?? null,
            r.requiredFields || '{}',
            toMysqlDate(r.createdAt) || new Date(),
            toMysqlDate(r.updatedAt) || new Date(),
            toMysqlDate(r.deadline),
            r.successMessage ?? null
          ]
        )
      }
      const [[{ c }]] = await conn.query('SELECT COUNT(*) AS c FROM `Event`')
      summary.push({ table: 'Event', sqlite: rows.length, mysql: c })
    }

    // 3. Person
    if (sqlite.tableExists('Person')) {
      const rows = sqlite.getAll('Person')
      for (const r of rows) {
        await conn.execute(
          `INSERT INTO \`Person\` (id, documentType, documentNumber, firstName, middleName, lastName, secondLastName, birthDate, gender, sex, specialCondition, municipality, locationType, educationLevel, dependency, additionalData, createdAt, updatedAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             firstName = VALUES(firstName),
             middleName = VALUES(middleName),
             lastName = VALUES(lastName),
             secondLastName = VALUES(secondLastName),
             birthDate = VALUES(birthDate),
             gender = VALUES(gender),
             sex = VALUES(sex),
             specialCondition = VALUES(specialCondition),
             municipality = VALUES(municipality),
             locationType = VALUES(locationType),
             educationLevel = VALUES(educationLevel),
             dependency = VALUES(dependency),
             additionalData = VALUES(additionalData),
             updatedAt = VALUES(updatedAt)`,
          [
            r.id,
            r.documentType,
            r.documentNumber,
            r.firstName,
            r.middleName ?? null,
            r.lastName,
            r.secondLastName ?? null,
            toMysqlDate(r.birthDate),
            r.gender ?? null,
            r.sex ?? null,
            r.specialCondition ?? null,
            r.municipality ?? null,
            r.locationType ?? null,
            r.educationLevel ?? null,
            r.dependency ?? null,
            r.additionalData ?? null,
            toMysqlDate(r.createdAt) || new Date(),
            toMysqlDate(r.updatedAt) || new Date()
          ]
        )
      }
      const [[{ c }]] = await conn.query('SELECT COUNT(*) AS c FROM `Person`')
      summary.push({ table: 'Person', sqlite: rows.length, mysql: c })
    }

    // 4. Registration
    if (sqlite.tableExists('Registration')) {
      const rows = sqlite.getAll('Registration')
      for (const r of rows) {
        await conn.execute(
          `INSERT INTO \`Registration\` (id, eventId, personId, qrToken, status, registeredAt, attendedAt, attendedBy, checkpoints)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             qrToken = VALUES(qrToken),
             status = VALUES(status),
             registeredAt = VALUES(registeredAt),
             attendedAt = VALUES(attendedAt),
             attendedBy = VALUES(attendedBy),
             checkpoints = VALUES(checkpoints)`,
          [
            r.id,
            r.eventId,
            r.personId,
            r.qrToken,
            r.status || 'REGISTRADO',
            toMysqlDate(r.registeredAt) || new Date(),
            toMysqlDate(r.attendedAt),
            r.attendedBy ?? null,
            r.checkpoints ?? '[]'
          ]
        )
      }
      const [[{ c }]] = await conn.query('SELECT COUNT(*) AS c FROM `Registration`')
      summary.push({ table: 'Registration', sqlite: rows.length, mysql: c })
    }

    // 5. ImportHistory
    if (sqlite.tableExists('ImportHistory')) {
      const rows = sqlite.getAll('ImportHistory')
      for (const r of rows) {
        await conn.execute(
          `INSERT INTO \`ImportHistory\` (id, filename, importedBy, recordsTotal, recordsNew, recordsUpdated, recordsRejected, createdAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             filename = VALUES(filename),
             importedBy = VALUES(importedBy),
             recordsTotal = VALUES(recordsTotal),
             recordsNew = VALUES(recordsNew),
             recordsUpdated = VALUES(recordsUpdated),
             recordsRejected = VALUES(recordsRejected)`,
          [
            r.id,
            r.filename,
            r.importedBy,
            Number(r.recordsTotal || 0),
            Number(r.recordsNew || 0),
            Number(r.recordsUpdated || 0),
            Number(r.recordsRejected || 0),
            toMysqlDate(r.createdAt) || new Date()
          ]
        )
      }
      const [[{ c }]] = await conn.query('SELECT COUNT(*) AS c FROM `ImportHistory`')
      summary.push({ table: 'ImportHistory', sqlite: rows.length, mysql: c })
    }

    console.log('\n=== VERIFICACIÓN DE MIGRACIÓN DE DATOS ===')
    for (const s of summary) {
      const ok = s.mysql >= s.sqlite ? 'OK' : 'REVISAR'
      console.log(`  [${ok}] ${s.table.padEnd(15)} | SQLite: ${String(s.sqlite).padStart(5)} -> MySQL: ${String(s.mysql).padStart(5)}`)
    }
    console.log('\n[EXITO] Migración de datos completada de forma idempotente.\n')
  } finally {
    sqlite.close()
    await conn.end()
  }
}

main().catch(err => {
  console.error('\n[ERROR EN MIGRACIÓN DE DATOS]', err.message)
  process.exit(1)
})
