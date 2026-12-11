-- ============================================================================
-- Migración Inicial Idempotente: Sistema de Asistencia y Eventos (MySQL 8 / MariaDB 10.4+)
-- Archivo: 001_initial_schema.sql
-- ============================================================================

-- 1. Crear base de datos si no existe (UTF8MB4 para acentos, ñ y emojis)
CREATE DATABASE IF NOT EXISTS `asistencia_eventos`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `asistencia_eventos`;

-- 2. Tabla de control de migraciones (registra qué migraciones ya se ejecutaron)
CREATE TABLE IF NOT EXISTS `_schema_migrations` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `migration_name` VARCHAR(255) NOT NULL,
  `checksum` VARCHAR(64) NOT NULL,
  `applied_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `execution_ms` INT NOT NULL DEFAULT 0,
  `status` VARCHAR(32) NOT NULL DEFAULT 'APPLIED',
  PRIMARY KEY (`id`),
  UNIQUE KEY `_schema_migrations_name_key` (`migration_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Tabla User
CREATE TABLE IF NOT EXISTS `User` (
  `id` VARCHAR(191) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `passwordHash` VARCHAR(255) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `role` VARCHAR(50) NOT NULL DEFAULT 'AUXILIAR',
  `assignedEventId` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `User_email_key` (`email`),
  KEY `User_role_idx` (`role`),
  KEY `User_assignedEventId_idx` (`assignedEventId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Tabla Event
CREATE TABLE IF NOT EXISTS `Event` (
  `id` VARCHAR(191) NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `description` TEXT NULL,
  `startDate` DATETIME(3) NOT NULL,
  `endDate` DATETIME(3) NOT NULL,
  `location` VARCHAR(255) NULL,
  `organizer` VARCHAR(255) NULL,
  `capacity` INT NULL,
  `status` VARCHAR(50) NOT NULL DEFAULT 'BORRADOR',
  `imageUrl` TEXT NULL,
  `requiredFields` LONGTEXT NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deadline` DATETIME(3) NULL,
  `successMessage` TEXT NULL,
  PRIMARY KEY (`id`),
  KEY `Event_status_idx` (`status`),
  KEY `Event_startDate_idx` (`startDate`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Tabla Person
CREATE TABLE IF NOT EXISTS `Person` (
  `id` VARCHAR(191) NOT NULL,
  `documentType` VARCHAR(30) NOT NULL,
  `documentNumber` VARCHAR(60) NOT NULL,
  `firstName` VARCHAR(120) NOT NULL,
  `middleName` VARCHAR(120) NULL,
  `lastName` VARCHAR(120) NOT NULL,
  `secondLastName` VARCHAR(120) NULL,
  `birthDate` DATETIME(3) NULL,
  `gender` VARCHAR(60) NULL,
  `sex` VARCHAR(30) NULL,
  `specialCondition` VARCHAR(120) NULL,
  `municipality` VARCHAR(120) NULL,
  `locationType` VARCHAR(60) NULL,
  `educationLevel` VARCHAR(60) NULL,
  `dependency` VARCHAR(191) NULL,
  `additionalData` LONGTEXT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `Person_documentType_documentNumber_key` (`documentType`, `documentNumber`),
  KEY `Person_municipality_idx` (`municipality`),
  KEY `Person_lastName_firstName_idx` (`lastName`, `firstName`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Tabla Registration
CREATE TABLE IF NOT EXISTS `Registration` (
  `id` VARCHAR(191) NOT NULL,
  `eventId` VARCHAR(191) NOT NULL,
  `personId` VARCHAR(191) NOT NULL,
  `qrToken` VARCHAR(191) NOT NULL,
  `status` VARCHAR(40) NOT NULL DEFAULT 'REGISTRADO',
  `registeredAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `attendedAt` DATETIME(3) NULL,
  `attendedBy` VARCHAR(191) NULL,
  `checkpoints` LONGTEXT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `Registration_qrToken_key` (`qrToken`),
  UNIQUE KEY `Registration_eventId_personId_key` (`eventId`, `personId`),
  KEY `Registration_eventId_status_idx` (`eventId`, `status`),
  KEY `Registration_personId_idx` (`personId`),
  KEY `Registration_registeredAt_idx` (`registeredAt`),
  CONSTRAINT `Registration_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `Event` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `Registration_personId_fkey` FOREIGN KEY (`personId`) REFERENCES `Person` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Tabla ImportHistory
CREATE TABLE IF NOT EXISTS `ImportHistory` (
  `id` VARCHAR(191) NOT NULL,
  `filename` VARCHAR(255) NOT NULL,
  `importedBy` VARCHAR(191) NOT NULL,
  `recordsTotal` INT NOT NULL,
  `recordsNew` INT NOT NULL,
  `recordsUpdated` INT NOT NULL,
  `recordsRejected` INT NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `ImportHistory_createdAt_idx` (`createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Garantía idempotente de columna assignedEventId (compatible MySQL 8 y MariaDB 10.4+)
SET @col_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'User'
    AND COLUMN_NAME = 'assignedEventId'
);
SET @sql_add_col := IF(
  @col_exists = 0,
  'ALTER TABLE `User` ADD COLUMN `assignedEventId` VARCHAR(191) NULL AFTER `role`',
  'SELECT 1'
);
PREPARE stmt_add_col FROM @sql_add_col;
EXECUTE stmt_add_col;
DEALLOCATE PREPARE stmt_add_col;
