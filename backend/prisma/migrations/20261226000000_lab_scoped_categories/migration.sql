-- Additive, non-destructive migration: lab-scoped equipment categories & catalog items
-- plus approval workflow for lab-requested categories.

-- AlterTable: equipment_categories
ALTER TABLE `equipment_categories`
    ADD COLUMN `labType` VARCHAR(60) NULL,
    ADD COLUMN `laboratoryId` CHAR(36) NULL,
    ADD COLUMN `approvalStatus` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'APPROVED',
    ADD COLUMN `requestedById` CHAR(36) NULL,
    ADD COLUMN `reviewedById` CHAR(36) NULL,
    ADD COLUMN `reviewedAt` DATETIME(3) NULL,
    ADD COLUMN `rejectionReason` VARCHAR(500) NULL;

-- CreateIndex
CREATE INDEX `equipment_categories_laboratoryId_approvalStatus_idx` ON `equipment_categories`(`laboratoryId`, `approvalStatus`);
CREATE INDEX `equipment_categories_labType_approvalStatus_idx` ON `equipment_categories`(`labType`, `approvalStatus`);

-- AddForeignKey
ALTER TABLE `equipment_categories`
    ADD CONSTRAINT `equipment_categories_laboratoryId_fkey` FOREIGN KEY (`laboratoryId`) REFERENCES `laboratories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT `equipment_categories_requestedById_fkey` FOREIGN KEY (`requestedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT `equipment_categories_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable: equipment_catalog
ALTER TABLE `equipment_catalog`
    ADD COLUMN `laboratoryId` CHAR(36) NULL;

-- CreateIndex
CREATE INDEX `equipment_catalog_laboratoryId_isActive_idx` ON `equipment_catalog`(`laboratoryId`, `isActive`);

-- AddForeignKey
ALTER TABLE `equipment_catalog`
    ADD CONSTRAINT `equipment_catalog_laboratoryId_fkey` FOREIGN KEY (`laboratoryId`) REFERENCES `laboratories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill labType for existing base categories so each lab sees only its own domain
UPDATE `equipment_categories` SET `labType` = 'COMPUTING' WHERE `code` IN ('COMP', 'NET', 'AV') AND `laboratoryId` IS NULL;
UPDATE `equipment_categories` SET `labType` = 'PHYSICS' WHERE `code` IN ('MEAS', 'PHY_APP') AND `laboratoryId` IS NULL;
UPDATE `equipment_categories` SET `labType` = 'CHEMISTRY' WHERE `code` IN ('GLASS', 'CHEM_CONS', 'SAFETY') AND `laboratoryId` IS NULL;

-- Backfill owning laboratoryId on existing equipment_catalog rows from laboratory_inventory
UPDATE `equipment_catalog` ec
JOIN (
    SELECT `equipmentId`, MIN(`laboratoryId`) AS `ownerLabId`
    FROM `laboratory_inventory`
    GROUP BY `equipmentId`
    HAVING COUNT(DISTINCT `laboratoryId`) = 1
) inv ON inv.`equipmentId` = ec.`id`
SET ec.`laboratoryId` = inv.`ownerLabId`
WHERE ec.`laboratoryId` IS NULL;
