-- CreateTable
CREATE TABLE `laboratories` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `name` VARCHAR(180) NOT NULL,
    `shortName` VARCHAR(40) NOT NULL,
    `labType` VARCHAR(60) NOT NULL DEFAULT 'GENERAL',
    `building` VARCHAR(80) NULL,
    `roomNumber` VARCHAR(40) NULL,
    `capacity` INTEGER NULL,
    `description` TEXT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `laboratories_code_key`(`code`),
    INDEX `laboratories_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users` (
    `id` CHAR(36) NOT NULL,
    `employeeId` VARCHAR(40) NOT NULL,
    `email` VARCHAR(180) NOT NULL,
    `fullName` VARCHAR(140) NOT NULL,
    `phone` VARCHAR(40) NULL,
    `designation` VARCHAR(120) NULL,
    `role` ENUM('ADMIN', 'LAB_INCHARGE') NOT NULL DEFAULT 'LAB_INCHARGE',
    `laboratoryId` CHAR(36) NULL,
    `passwordHash` VARCHAR(255) NOT NULL,
    `mustChangePassword` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `failedLoginAttempts` INTEGER NOT NULL DEFAULT 0,
    `lockedUntil` DATETIME(3) NULL,
    `lastLoginAt` DATETIME(3) NULL,
    `resetTokenHash` VARCHAR(128) NULL,
    `resetTokenExpiresAt` DATETIME(3) NULL,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_employeeId_key`(`employeeId`),
    UNIQUE INDEX `users_email_key`(`email`),
    INDEX `users_email_isActive_idx`(`email`, `isActive`),
    INDEX `users_role_laboratoryId_idx`(`role`, `laboratoryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `refresh_tokens` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `familyId` CHAR(36) NOT NULL,
    `tokenHash` VARCHAR(128) NOT NULL,
    `userAgent` VARCHAR(255) NULL,
    `ipAddress` VARCHAR(64) NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `replacedBy` CHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `refresh_tokens_tokenHash_key`(`tokenHash`),
    INDEX `refresh_tokens_userId_revokedAt_idx`(`userId`, `revokedAt`),
    INDEX `refresh_tokens_familyId_idx`(`familyId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `system_settings` (
    `id` CHAR(36) NOT NULL,
    `key` VARCHAR(100) NOT NULL,
    `value` TEXT NOT NULL,
    `category` VARCHAR(60) NOT NULL DEFAULT 'GENERAL',
    `description` VARCHAR(255) NULL,
    `updatedBy` CHAR(36) NULL,
    `updatedAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `system_settings_key_key`(`key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `audit_logs` (
    `id` CHAR(36) NOT NULL,
    `actorId` CHAR(36) NULL,
    `action` VARCHAR(80) NOT NULL,
    `entityType` VARCHAR(80) NOT NULL,
    `entityId` VARCHAR(80) NULL,
    `ipAddress` VARCHAR(64) NULL,
    `userAgent` VARCHAR(255) NULL,
    `metadata` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `audit_logs_entityType_entityId_idx`(`entityType`, `entityId`),
    INDEX `audit_logs_actorId_createdAt_idx`(`actorId`, `createdAt`),
    INDEX `audit_logs_action_createdAt_idx`(`action`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `idempotency_keys` (
    `id` CHAR(36) NOT NULL,
    `key` VARCHAR(128) NOT NULL,
    `scope` VARCHAR(80) NOT NULL,
    `actorId` CHAR(36) NULL,
    `requestHash` VARCHAR(64) NOT NULL,
    `statusCode` INTEGER NOT NULL,
    `responseBody` JSON NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `idempotency_keys_key_key`(`key`),
    INDEX `idempotency_keys_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `attachments` (
    `id` CHAR(36) NOT NULL,
    `entityType` VARCHAR(60) NOT NULL,
    `entityId` VARCHAR(64) NOT NULL,
    `fileName` VARCHAR(255) NOT NULL,
    `storedName` VARCHAR(255) NOT NULL,
    `mimeType` VARCHAR(120) NOT NULL,
    `sizeBytes` INTEGER NOT NULL,
    `uploadedBy` CHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `attachments_storedName_key`(`storedName`),
    INDEX `attachments_entityType_entityId_idx`(`entityType`, `entityId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `equipment_categories` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `description` TEXT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `equipment_categories_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `equipment_catalog` (
    `id` CHAR(36) NOT NULL,
    `sku` VARCHAR(60) NOT NULL,
    `name` VARCHAR(180) NOT NULL,
    `categoryId` CHAR(36) NOT NULL,
    `trackingMode` ENUM('INDIVIDUAL', 'CONSUMABLE') NOT NULL DEFAULT 'INDIVIDUAL',
    `description` TEXT NULL,
    `manufacturer` VARCHAR(120) NULL,
    `model` VARCHAR(120) NULL,
    `unitOfMeasurement` VARCHAR(30) NOT NULL DEFAULT 'UNIT',
    `referencePrice` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `defaultMinThreshold` DECIMAL(12, 3) NOT NULL DEFAULT 2.000,
    `defaultWarrantyMos` INTEGER NOT NULL DEFAULT 12,
    `isChemical` BOOLEAN NOT NULL DEFAULT false,
    `storageClass` VARCHAR(80) NULL,
    `isDemo` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `equipment_catalog_sku_key`(`sku`),
    INDEX `equipment_catalog_categoryId_isActive_idx`(`categoryId`, `isActive`),
    INDEX `equipment_catalog_name_idx`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `laboratory_inventory` (
    `id` CHAR(36) NOT NULL,
    `laboratoryId` CHAR(36) NOT NULL,
    `equipmentId` CHAR(36) NOT NULL,
    `availableQty` DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
    `inUseQty` DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
    `damagedQty` DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
    `underRepairQty` DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
    `missingQty` DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
    `retiredQty` DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
    `disposedQty` DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
    `minStockThreshold` DECIMAL(12, 3) NOT NULL DEFAULT 2.000,
    `storageLocation` VARCHAR(120) NULL,
    `lastMaintenanceDate` DATETIME(3) NULL,
    `nextMaintenanceDate` DATETIME(3) NULL,
    `remarks` TEXT NULL,
    `isDemo` BOOLEAN NOT NULL DEFAULT false,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `laboratory_inventory_laboratoryId_idx`(`laboratoryId`),
    INDEX `laboratory_inventory_equipmentId_idx`(`equipmentId`),
    UNIQUE INDEX `laboratory_inventory_laboratoryId_equipmentId_key`(`laboratoryId`, `equipmentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `individual_assets` (
    `id` CHAR(36) NOT NULL,
    `inventoryId` CHAR(36) NOT NULL,
    `laboratoryId` CHAR(36) NOT NULL,
    `equipmentId` CHAR(36) NOT NULL,
    `assetTag` VARCHAR(60) NOT NULL,
    `serialNumber` VARCHAR(100) NULL,
    `qrToken` CHAR(36) NOT NULL,
    `condition` ENUM('AVAILABLE', 'IN_USE', 'DAMAGED', 'UNDER_REPAIR', 'MISSING', 'RETIRED', 'DISPOSED') NOT NULL DEFAULT 'AVAILABLE',
    `purchaseDate` DATETIME(3) NULL,
    `purchasePrice` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `supplierId` CHAR(36) NULL,
    `warrantyExpiry` DATETIME(3) NULL,
    `storageLocation` VARCHAR(120) NULL,
    `lastMaintenanceDate` DATETIME(3) NULL,
    `nextMaintenanceDate` DATETIME(3) NULL,
    `remarks` TEXT NULL,
    `poId` CHAR(36) NULL,
    `grnId` CHAR(36) NULL,
    `isDemo` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `individual_assets_assetTag_key`(`assetTag`),
    UNIQUE INDEX `individual_assets_qrToken_key`(`qrToken`),
    INDEX `individual_assets_laboratoryId_condition_idx`(`laboratoryId`, `condition`),
    INDEX `individual_assets_equipmentId_condition_idx`(`equipmentId`, `condition`),
    INDEX `individual_assets_warrantyExpiry_idx`(`warrantyExpiry`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `consumable_batches` (
    `id` CHAR(36) NOT NULL,
    `inventoryId` CHAR(36) NOT NULL,
    `laboratoryId` CHAR(36) NOT NULL,
    `equipmentId` CHAR(36) NOT NULL,
    `batchNumber` VARCHAR(80) NOT NULL,
    `expiryDate` DATETIME(3) NULL,
    `quantityReceived` DECIMAL(12, 3) NOT NULL,
    `quantityConsumed` DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
    `quantityRemaining` DECIMAL(12, 3) NOT NULL,
    `unitOfMeasurement` VARCHAR(30) NOT NULL,
    `unitPrice` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `reorderThreshold` DECIMAL(12, 3) NOT NULL DEFAULT 5.000,
    `storageClass` VARCHAR(80) NULL,
    `receivedDate` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `supplierId` CHAR(36) NULL,
    `remarks` TEXT NULL,
    `isDemo` BOOLEAN NOT NULL DEFAULT false,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `consumable_batches_expiryDate_idx`(`expiryDate`),
    UNIQUE INDEX `consumable_batches_laboratoryId_equipmentId_batchNumber_key`(`laboratoryId`, `equipmentId`, `batchNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_movements` (
    `id` CHAR(36) NOT NULL,
    `inventoryId` CHAR(36) NOT NULL,
    `laboratoryId` CHAR(36) NOT NULL,
    `assetId` CHAR(36) NULL,
    `batchId` CHAR(36) NULL,
    `movementType` ENUM('OPENING_BALANCE', 'GOODS_RECEIPT', 'CONSUMPTION', 'ADJUSTMENT_POSITIVE', 'ADJUSTMENT_NEGATIVE', 'CONDITION_CHANGE', 'RETIREMENT', 'DISPOSAL') NOT NULL,
    `quantityDelta` DECIMAL(12, 3) NOT NULL,
    `balanceAfter` DECIMAL(12, 3) NOT NULL,
    `fromCondition` ENUM('AVAILABLE', 'IN_USE', 'DAMAGED', 'UNDER_REPAIR', 'MISSING', 'RETIRED', 'DISPOSED') NULL,
    `toCondition` ENUM('AVAILABLE', 'IN_USE', 'DAMAGED', 'UNDER_REPAIR', 'MISSING', 'RETIRED', 'DISPOSED') NULL,
    `referenceType` VARCHAR(60) NULL,
    `referenceId` VARCHAR(64) NULL,
    `reason` VARCHAR(500) NOT NULL,
    `performedById` CHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `stock_movements_inventoryId_createdAt_idx`(`inventoryId`, `createdAt`),
    INDEX `stock_movements_laboratoryId_movementType_createdAt_idx`(`laboratoryId`, `movementType`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `equipment_incidents` (
    `id` CHAR(36) NOT NULL,
    `incidentNumber` VARCHAR(40) NOT NULL,
    `laboratoryId` CHAR(36) NOT NULL,
    `equipmentId` CHAR(36) NOT NULL,
    `assetId` CHAR(36) NULL,
    `reportedById` CHAR(36) NOT NULL,
    `incidentType` ENUM('PHYSICAL_DAMAGE', 'FUNCTIONAL_FAILURE', 'ELECTRICAL_FAILURE', 'MISSING', 'BROKEN_CONSUMABLE', 'WEAR_AND_TEAR', 'OTHER') NOT NULL,
    `severity` ENUM('LOW', 'MEDIUM', 'HIGH', 'CRITICAL') NOT NULL DEFAULT 'MEDIUM',
    `status` ENUM('REPORTED', 'CONFIRMED', 'UNDER_INSPECTION', 'CONVERTED_TO_REQUEST', 'RESOLVED', 'CLOSED', 'REJECTED') NOT NULL DEFAULT 'REPORTED',
    `classification` ENUM('REPAIRABLE', 'REPLACEMENT_REQUIRED', 'WARRANTY_CLAIM_ELIGIBLE', 'PERMANENTLY_UNUSABLE', 'INVESTIGATION_REQUIRED') NULL,
    `affectedQty` DECIMAL(12, 3) NOT NULL DEFAULT 1.000,
    `incidentDate` DATETIME(3) NOT NULL,
    `description` TEXT NOT NULL,
    `repairRecommendation` TEXT NULL,
    `inspectionNotes` TEXT NULL,
    `stockAdjusted` BOOLEAN NOT NULL DEFAULT false,
    `convertedRequestId` CHAR(36) NULL,
    `isDemo` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `equipment_incidents_incidentNumber_key`(`incidentNumber`),
    INDEX `equipment_incidents_laboratoryId_status_idx`(`laboratoryId`, `status`),
    INDEX `equipment_incidents_incidentType_status_idx`(`incidentType`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `maintenance_records` (
    `id` CHAR(36) NOT NULL,
    `recordNumber` VARCHAR(40) NOT NULL,
    `laboratoryId` CHAR(36) NOT NULL,
    `assetId` CHAR(36) NULL,
    `incidentId` CHAR(36) NULL,
    `requestId` CHAR(36) NULL,
    `status` ENUM('SCHEDULED', 'IN_PROGRESS', 'AWAITING_PARTS', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
    `technicianName` VARCHAR(120) NOT NULL,
    `vendorName` VARCHAR(140) NULL,
    `issueSummary` TEXT NOT NULL,
    `workPerformed` TEXT NULL,
    `estimatedCost` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `actualCost` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `downtimeHours` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    `isWarrantyClaim` BOOLEAN NOT NULL DEFAULT false,
    `serviceDate` DATETIME(3) NOT NULL,
    `completedDate` DATETIME(3) NULL,
    `isDemo` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `maintenance_records_recordNumber_key`(`recordNumber`),
    INDEX `maintenance_records_laboratoryId_status_idx`(`laboratoryId`, `status`),
    INDEX `maintenance_records_assetId_idx`(`assetId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `purchase_requests` (
    `id` CHAR(36) NOT NULL,
    `requestNumber` VARCHAR(40) NOT NULL,
    `laboratoryId` CHAR(36) NOT NULL,
    `requestedById` CHAR(36) NOT NULL,
    `reviewedById` CHAR(36) NULL,
    `budgetId` CHAR(36) NULL,
    `requestType` ENUM('NEW_EQUIPMENT', 'DAMAGED_REPLACEMENT', 'MISSING_REPLACEMENT', 'REPAIR', 'CONSUMABLE_REPLENISHMENT', 'LAB_UPGRADE') NOT NULL,
    `priority` ENUM('LOW', 'NORMAL', 'HIGH', 'CRITICAL') NOT NULL DEFAULT 'NORMAL',
    `status` ENUM('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'CLARIFICATION_REQUIRED', 'APPROVED', 'PARTIALLY_APPROVED', 'REJECTED', 'ORDERED', 'PARTIALLY_DELIVERED', 'DELIVERED', 'UNDER_REPAIR', 'REPAIR_COMPLETED', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `title` VARCHAR(200) NOT NULL,
    `justification` TEXT NOT NULL,
    `adminComments` TEXT NULL,
    `rejectionReason` TEXT NULL,
    `requiredDate` DATETIME(3) NULL,
    `duplicateOverride` BOOLEAN NOT NULL DEFAULT false,
    `duplicateReason` TEXT NULL,
    `totalEstimatedAmount` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `totalApprovedAmount` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `reservedAmount` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `submittedAt` DATETIME(3) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `isDemo` BOOLEAN NOT NULL DEFAULT false,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `purchase_requests_requestNumber_key`(`requestNumber`),
    INDEX `purchase_requests_laboratoryId_status_idx`(`laboratoryId`, `status`),
    INDEX `purchase_requests_status_priority_idx`(`status`, `priority`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `purchase_request_items` (
    `id` CHAR(36) NOT NULL,
    `requestId` CHAR(36) NOT NULL,
    `equipmentId` CHAR(36) NULL,
    `incidentId` CHAR(36) NULL,
    `categoryName` VARCHAR(120) NULL,
    `itemName` VARCHAR(180) NOT NULL,
    `specifications` TEXT NULL,
    `currentStockSnapshot` DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
    `damagedOrMissingQty` DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
    `requestedQty` DECIMAL(12, 3) NOT NULL,
    `approvedQty` DECIMAL(12, 3) NULL,
    `orderedQty` DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
    `receivedQty` DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
    `estimatedUnitPrice` DECIMAL(15, 2) NOT NULL,
    `estimatedTotalPrice` DECIMAL(15, 2) NOT NULL,
    `approvedUnitPrice` DECIMAL(15, 2) NULL,
    `approvedTotalPrice` DECIMAL(15, 2) NULL,
    `adjustmentNotes` TEXT NULL,
    `unitOfMeasurement` VARCHAR(30) NOT NULL DEFAULT 'UNIT',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `purchase_request_items_requestId_idx`(`requestId`),
    INDEX `purchase_request_items_equipmentId_idx`(`equipmentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `request_status_history` (
    `id` CHAR(36) NOT NULL,
    `requestId` CHAR(36) NOT NULL,
    `previousStatus` ENUM('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'CLARIFICATION_REQUIRED', 'APPROVED', 'PARTIALLY_APPROVED', 'REJECTED', 'ORDERED', 'PARTIALLY_DELIVERED', 'DELIVERED', 'UNDER_REPAIR', 'REPAIR_COMPLETED', 'COMPLETED', 'CANCELLED') NULL,
    `newStatus` ENUM('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'CLARIFICATION_REQUIRED', 'APPROVED', 'PARTIALLY_APPROVED', 'REJECTED', 'ORDERED', 'PARTIALLY_DELIVERED', 'DELIVERED', 'UNDER_REPAIR', 'REPAIR_COMPLETED', 'COMPLETED', 'CANCELLED') NOT NULL,
    `performedById` CHAR(36) NOT NULL,
    `comments` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `request_status_history_requestId_createdAt_idx`(`requestId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vendors` (
    `id` CHAR(36) NOT NULL,
    `vendorCode` VARCHAR(40) NOT NULL,
    `companyName` VARCHAR(180) NOT NULL,
    `contactPerson` VARCHAR(120) NOT NULL,
    `email` VARCHAR(180) NOT NULL,
    `phone` VARCHAR(40) NOT NULL,
    `address` TEXT NOT NULL,
    `gstin` VARCHAR(20) NULL,
    `productCategories` JSON NULL,
    `paymentTerms` VARCHAR(160) NULL,
    `warrantyTerms` VARCHAR(160) NULL,
    `rating` DECIMAL(3, 2) NOT NULL DEFAULT 4.00,
    `onTimeRate` DECIMAL(5, 2) NOT NULL DEFAULT 95.00,
    `isDemo` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `vendors_vendorCode_key`(`vendorCode`),
    INDEX `vendors_isActive_companyName_idx`(`isActive`, `companyName`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `purchase_orders` (
    `id` CHAR(36) NOT NULL,
    `poNumber` VARCHAR(40) NOT NULL,
    `vendorId` CHAR(36) NOT NULL,
    `requestId` CHAR(36) NULL,
    `budgetId` CHAR(36) NULL,
    `status` ENUM('DRAFT', 'ISSUED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED', 'CLOSED') NOT NULL DEFAULT 'DRAFT',
    `currency` VARCHAR(10) NOT NULL DEFAULT 'INR',
    `subtotalAmount` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `discountTotal` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `taxTotal` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `additionalCharges` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `totalAmount` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `committedAmount` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `expectedDelivery` DATETIME(3) NULL,
    `paymentTerms` VARCHAR(160) NULL,
    `notes` TEXT NULL,
    `issuedAt` DATETIME(3) NULL,
    `isDemo` BOOLEAN NOT NULL DEFAULT false,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `purchase_orders_poNumber_key`(`poNumber`),
    INDEX `purchase_orders_vendorId_status_idx`(`vendorId`, `status`),
    INDEX `purchase_orders_requestId_idx`(`requestId`),
    INDEX `purchase_orders_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `purchase_order_items` (
    `id` CHAR(36) NOT NULL,
    `purchaseOrderId` CHAR(36) NOT NULL,
    `requestItemId` CHAR(36) NULL,
    `laboratoryId` CHAR(36) NOT NULL,
    `equipmentId` CHAR(36) NULL,
    `itemName` VARCHAR(180) NOT NULL,
    `unitOfMeasurement` VARCHAR(30) NOT NULL DEFAULT 'UNIT',
    `orderedQty` DECIMAL(12, 3) NOT NULL,
    `acceptedReceivedQty` DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
    `rejectedQty` DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
    `cancelledQty` DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
    `unitPrice` DECIMAL(15, 2) NOT NULL,
    `discountPercent` DECIMAL(7, 4) NOT NULL DEFAULT 0.0000,
    `taxRate` DECIMAL(7, 4) NOT NULL DEFAULT 18.0000,
    `taxableAmount` DECIMAL(15, 2) NOT NULL,
    `taxAmount` DECIMAL(15, 2) NOT NULL,
    `lineTotal` DECIMAL(15, 2) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `purchase_order_items_purchaseOrderId_idx`(`purchaseOrderId`),
    INDEX `purchase_order_items_laboratoryId_idx`(`laboratoryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `goods_receipts` (
    `id` CHAR(36) NOT NULL,
    `grnNumber` VARCHAR(40) NOT NULL,
    `purchaseOrderId` CHAR(36) NOT NULL,
    `receivedById` CHAR(36) NOT NULL,
    `idempotencyKey` VARCHAR(128) NULL,
    `deliveryChallan` VARCHAR(80) NULL,
    `receivedDate` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `inspectionNotes` TEXT NULL,
    `isDemo` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `goods_receipts_grnNumber_key`(`grnNumber`),
    UNIQUE INDEX `goods_receipts_idempotencyKey_key`(`idempotencyKey`),
    INDEX `goods_receipts_purchaseOrderId_idx`(`purchaseOrderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `goods_receipt_items` (
    `id` CHAR(36) NOT NULL,
    `goodsReceiptId` CHAR(36) NOT NULL,
    `purchaseOrderItemId` CHAR(36) NOT NULL,
    `laboratoryId` CHAR(36) NOT NULL,
    `receivedQty` DECIMAL(12, 3) NOT NULL,
    `acceptedQty` DECIMAL(12, 3) NOT NULL,
    `rejectedQty` DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
    `batchNumber` VARCHAR(80) NULL,
    `expiryDate` DATETIME(3) NULL,
    `remarks` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `invoices` (
    `id` CHAR(36) NOT NULL,
    `invoiceNumber` VARCHAR(60) NOT NULL,
    `purchaseOrderId` CHAR(36) NOT NULL,
    `vendorId` CHAR(36) NOT NULL,
    `budgetId` CHAR(36) NULL,
    `status` ENUM('UNPAID', 'PARTIALLY_PAID', 'PAID', 'CANCELLED') NOT NULL DEFAULT 'UNPAID',
    `invoiceDate` DATETIME(3) NOT NULL,
    `dueDate` DATETIME(3) NULL,
    `subtotalAmount` DECIMAL(15, 2) NOT NULL,
    `discountAmount` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `taxAmount` DECIMAL(15, 2) NOT NULL,
    `additionalCost` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `totalAmount` DECIMAL(15, 2) NOT NULL,
    `paidAmount` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `paymentMethod` VARCHAR(40) NULL,
    `paymentRef` VARCHAR(100) NULL,
    `paidAt` DATETIME(3) NULL,
    `notes` TEXT NULL,
    `expendRecorded` BOOLEAN NOT NULL DEFAULT false,
    `isDemo` BOOLEAN NOT NULL DEFAULT false,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `invoices_invoiceNumber_key`(`invoiceNumber`),
    INDEX `invoices_purchaseOrderId_idx`(`purchaseOrderId`),
    INDEX `invoices_vendorId_status_idx`(`vendorId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `budgets` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(50) NOT NULL,
    `financialYear` VARCHAR(20) NOT NULL,
    `laboratoryId` CHAR(36) NULL,
    `name` VARCHAR(180) NOT NULL,
    `allocatedAmount` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `reservedAmount` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `committedAmount` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `spentAmount` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `alertThreshold` DECIMAL(5, 2) NOT NULL DEFAULT 80.00,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `isDemo` BOOLEAN NOT NULL DEFAULT false,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `budgets_code_key`(`code`),
    INDEX `budgets_financialYear_laboratoryId_idx`(`financialYear`, `laboratoryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `budget_transactions` (
    `id` CHAR(36) NOT NULL,
    `budgetId` CHAR(36) NOT NULL,
    `transactionType` ENUM('ALLOCATION', 'ALLOCATION_ADJUSTMENT', 'RESERVE', 'RELEASE_RESERVATION', 'COMMIT', 'RELEASE_COMMITMENT', 'EXPEND', 'REVERSAL') NOT NULL,
    `amount` DECIMAL(15, 2) NOT NULL,
    `referenceType` VARCHAR(60) NULL,
    `referenceId` VARCHAR(64) NULL,
    `description` VARCHAR(300) NOT NULL,
    `performedById` CHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `budget_transactions_budgetId_createdAt_idx`(`budgetId`, `createdAt`),
    INDEX `budget_transactions_referenceType_referenceId_idx`(`referenceType`, `referenceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notifications` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `type` ENUM('REQUEST_SUBMITTED', 'REQUEST_APPROVED', 'REQUEST_PARTIALLY_APPROVED', 'REQUEST_REJECTED', 'CLARIFICATION_REQUIRED', 'REPAIR_APPROVED', 'REPAIR_COMPLETED', 'PO_ISSUED', 'DELIVERY_RECEIVED', 'LOW_STOCK', 'BUDGET_THRESHOLD', 'WARRANTY_EXPIRY', 'CONSUMABLE_EXPIRY', 'SYSTEM') NOT NULL,
    `title` VARCHAR(180) NOT NULL,
    `message` TEXT NOT NULL,
    `entityType` VARCHAR(60) NULL,
    `entityId` VARCHAR(64) NULL,
    `isRead` BOOLEAN NOT NULL DEFAULT false,
    `readAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `notifications_userId_isRead_createdAt_idx`(`userId`, `isRead`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_laboratoryId_fkey` FOREIGN KEY (`laboratoryId`) REFERENCES `laboratories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `refresh_tokens` ADD CONSTRAINT `refresh_tokens_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attachments` ADD CONSTRAINT `attachments_uploadedBy_fkey` FOREIGN KEY (`uploadedBy`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `equipment_catalog` ADD CONSTRAINT `equipment_catalog_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `equipment_categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `laboratory_inventory` ADD CONSTRAINT `laboratory_inventory_laboratoryId_fkey` FOREIGN KEY (`laboratoryId`) REFERENCES `laboratories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `laboratory_inventory` ADD CONSTRAINT `laboratory_inventory_equipmentId_fkey` FOREIGN KEY (`equipmentId`) REFERENCES `equipment_catalog`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `individual_assets` ADD CONSTRAINT `individual_assets_inventoryId_fkey` FOREIGN KEY (`inventoryId`) REFERENCES `laboratory_inventory`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `individual_assets` ADD CONSTRAINT `individual_assets_laboratoryId_fkey` FOREIGN KEY (`laboratoryId`) REFERENCES `laboratories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `individual_assets` ADD CONSTRAINT `individual_assets_equipmentId_fkey` FOREIGN KEY (`equipmentId`) REFERENCES `equipment_catalog`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `individual_assets` ADD CONSTRAINT `individual_assets_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `vendors`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `consumable_batches` ADD CONSTRAINT `consumable_batches_inventoryId_fkey` FOREIGN KEY (`inventoryId`) REFERENCES `laboratory_inventory`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `consumable_batches` ADD CONSTRAINT `consumable_batches_laboratoryId_fkey` FOREIGN KEY (`laboratoryId`) REFERENCES `laboratories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `consumable_batches` ADD CONSTRAINT `consumable_batches_equipmentId_fkey` FOREIGN KEY (`equipmentId`) REFERENCES `equipment_catalog`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `consumable_batches` ADD CONSTRAINT `consumable_batches_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `vendors`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_inventoryId_fkey` FOREIGN KEY (`inventoryId`) REFERENCES `laboratory_inventory`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_laboratoryId_fkey` FOREIGN KEY (`laboratoryId`) REFERENCES `laboratories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_assetId_fkey` FOREIGN KEY (`assetId`) REFERENCES `individual_assets`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_batchId_fkey` FOREIGN KEY (`batchId`) REFERENCES `consumable_batches`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_performedById_fkey` FOREIGN KEY (`performedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `equipment_incidents` ADD CONSTRAINT `equipment_incidents_laboratoryId_fkey` FOREIGN KEY (`laboratoryId`) REFERENCES `laboratories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `equipment_incidents` ADD CONSTRAINT `equipment_incidents_equipmentId_fkey` FOREIGN KEY (`equipmentId`) REFERENCES `equipment_catalog`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `equipment_incidents` ADD CONSTRAINT `equipment_incidents_assetId_fkey` FOREIGN KEY (`assetId`) REFERENCES `individual_assets`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `equipment_incidents` ADD CONSTRAINT `equipment_incidents_reportedById_fkey` FOREIGN KEY (`reportedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `maintenance_records` ADD CONSTRAINT `maintenance_records_laboratoryId_fkey` FOREIGN KEY (`laboratoryId`) REFERENCES `laboratories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `maintenance_records` ADD CONSTRAINT `maintenance_records_assetId_fkey` FOREIGN KEY (`assetId`) REFERENCES `individual_assets`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `maintenance_records` ADD CONSTRAINT `maintenance_records_incidentId_fkey` FOREIGN KEY (`incidentId`) REFERENCES `equipment_incidents`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_requests` ADD CONSTRAINT `purchase_requests_laboratoryId_fkey` FOREIGN KEY (`laboratoryId`) REFERENCES `laboratories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_requests` ADD CONSTRAINT `purchase_requests_requestedById_fkey` FOREIGN KEY (`requestedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_requests` ADD CONSTRAINT `purchase_requests_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_requests` ADD CONSTRAINT `purchase_requests_budgetId_fkey` FOREIGN KEY (`budgetId`) REFERENCES `budgets`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_request_items` ADD CONSTRAINT `purchase_request_items_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `purchase_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_request_items` ADD CONSTRAINT `purchase_request_items_equipmentId_fkey` FOREIGN KEY (`equipmentId`) REFERENCES `equipment_catalog`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_request_items` ADD CONSTRAINT `purchase_request_items_incidentId_fkey` FOREIGN KEY (`incidentId`) REFERENCES `equipment_incidents`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `request_status_history` ADD CONSTRAINT `request_status_history_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `purchase_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `request_status_history` ADD CONSTRAINT `request_status_history_performedById_fkey` FOREIGN KEY (`performedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_vendorId_fkey` FOREIGN KEY (`vendorId`) REFERENCES `vendors`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `purchase_requests`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_budgetId_fkey` FOREIGN KEY (`budgetId`) REFERENCES `budgets`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_order_items` ADD CONSTRAINT `purchase_order_items_purchaseOrderId_fkey` FOREIGN KEY (`purchaseOrderId`) REFERENCES `purchase_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_order_items` ADD CONSTRAINT `purchase_order_items_requestItemId_fkey` FOREIGN KEY (`requestItemId`) REFERENCES `purchase_request_items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_order_items` ADD CONSTRAINT `purchase_order_items_laboratoryId_fkey` FOREIGN KEY (`laboratoryId`) REFERENCES `laboratories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_order_items` ADD CONSTRAINT `purchase_order_items_equipmentId_fkey` FOREIGN KEY (`equipmentId`) REFERENCES `equipment_catalog`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `goods_receipts` ADD CONSTRAINT `goods_receipts_purchaseOrderId_fkey` FOREIGN KEY (`purchaseOrderId`) REFERENCES `purchase_orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `goods_receipts` ADD CONSTRAINT `goods_receipts_receivedById_fkey` FOREIGN KEY (`receivedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `goods_receipt_items` ADD CONSTRAINT `goods_receipt_items_goodsReceiptId_fkey` FOREIGN KEY (`goodsReceiptId`) REFERENCES `goods_receipts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `goods_receipt_items` ADD CONSTRAINT `goods_receipt_items_purchaseOrderItemId_fkey` FOREIGN KEY (`purchaseOrderItemId`) REFERENCES `purchase_order_items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_purchaseOrderId_fkey` FOREIGN KEY (`purchaseOrderId`) REFERENCES `purchase_orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_vendorId_fkey` FOREIGN KEY (`vendorId`) REFERENCES `vendors`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_budgetId_fkey` FOREIGN KEY (`budgetId`) REFERENCES `budgets`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `budgets` ADD CONSTRAINT `budgets_laboratoryId_fkey` FOREIGN KEY (`laboratoryId`) REFERENCES `laboratories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `budget_transactions` ADD CONSTRAINT `budget_transactions_budgetId_fkey` FOREIGN KEY (`budgetId`) REFERENCES `budgets`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
