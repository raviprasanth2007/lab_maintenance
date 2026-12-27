import { Router } from 'express';
import { AssetCondition, PurchaseOrderStatus, StockMovementType, TrackingMode } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { authenticate } from '../../middleware/auth';
import { assertLabAccess, requireLabIncharge } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { sendSuccess } from '../../common/response';
import { checkIdempotency, saveIdempotency } from '../../common/idempotency';
import { calculateOutstandingQty, D } from '../../common/decimal';
import { generateAssetTag, generateDocNumber } from '../../common/generators';
import { writeAuditLog } from '../../common/audit';
import { createNotification } from '../../common/notify';
import { ConflictError, NotFoundError } from '../../common/errors';

const router = Router();
router.use(authenticate);

router.get('/', async (req, res, next) => {
  try {
    const where = req.user!.isAdmin
      ? {}
      : { items: { some: { laboratoryId: req.user!.laboratoryId ?? '__UNASSIGNED__' } } };
    const grns = await prisma.goodsReceipt.findMany({
      where,
      include: {
        purchaseOrder: { select: { id: true, poNumber: true, vendor: { select: { companyName: true } } } },
        receivedBy: { select: { id: true, fullName: true } },
        items: { include: { purchaseOrderItem: { select: { itemName: true, orderedQty: true } } } },
      },
      orderBy: { receivedDate: 'desc' },
    });
    sendSuccess(res, grns);
  } catch (err) {
    next(err);
  }
});

// Physical delivery receipt confirmation — assigned LAB_INCHARGE only
// Inventory increases ONLY after physical delivery is confirmed & accepted!
router.post(
  '/',
  requireLabIncharge,
  validate({
    body: z.object({
      purchaseOrderId: z.string().uuid(),
      deliveryChallan: z.string().max(80).optional(),
      inspectionNotes: z.string().optional(),
      items: z
        .array(
          z.object({
            purchaseOrderItemId: z.string().uuid(),
            receivedQty: z.coerce.number().positive(),
            acceptedQty: z.coerce.number().min(0),
            rejectedQty: z.coerce.number().min(0).default(0),
            batchNumber: z.string().max(80).optional(),
            expiryDate: z.string().datetime().optional().nullable(),
            remarks: z.string().optional(),
          }),
        )
        .min(1),
    }),
  }),
  async (req, res, next) => {
    try {
      const idempotencyKey = (req.header('Idempotency-Key') || undefined)?.trim();
      const cached = await checkIdempotency(idempotencyKey, 'GRN_CREATE', req.body);
      if (cached) {
        res.status(cached.statusCode).json(cached.responseBody);
        return;
      }

      const result = await prisma.$transaction(async (tx) => {
        const poRows = await tx.$queryRaw<Array<{ id: string; poNumber: string; vendorId: string; requestId: string | null; status: PurchaseOrderStatus }>>`
          SELECT id, poNumber, vendorId, requestId, status FROM purchase_orders WHERE id = ${req.body.purchaseOrderId} FOR UPDATE
        `;
        if (!poRows.length) throw new NotFoundError('Purchase order');
        const po = poRows[0];

        if (!['ISSUED', 'PARTIALLY_RECEIVED'].includes(po.status)) {
          throw new ConflictError(`Cannot confirm delivery for PO in status ${po.status}`);
        }

        const grn = await tx.goodsReceipt.create({
          data: {
            grnNumber: generateDocNumber('GRN'),
            purchaseOrderId: po.id,
            receivedById: req.user!.id,
            idempotencyKey: idempotencyKey ?? null,
            deliveryChallan: req.body.deliveryChallan ?? null,
            inspectionNotes: req.body.inspectionNotes ?? null,
          },
        });

        const touchedLabs = new Set<string>();

        for (const line of req.body.items) {
          if (line.acceptedQty + line.rejectedQty > line.receivedQty) {
            throw new ConflictError('Accepted + rejected quantity cannot exceed received quantity.');
          }
          const poiRows = await tx.$queryRaw<Array<{
            id: string;
            purchaseOrderId: string;
            requestItemId: string | null;
            laboratoryId: string;
            equipmentId: string | null;
            orderedQty: string;
            acceptedReceivedQty: string;
            cancelledQty: string;
            unitPrice: string;
            unitOfMeasurement: string;
          }>>`
            SELECT id, purchaseOrderId, requestItemId, laboratoryId, equipmentId, orderedQty, acceptedReceivedQty, cancelledQty, unitPrice, unitOfMeasurement
            FROM purchase_order_items WHERE id = ${line.purchaseOrderItemId} FOR UPDATE
          `;
          if (!poiRows.length || poiRows[0].purchaseOrderId !== po.id) {
            throw new NotFoundError('Purchase order line item');
          }
          const poi = poiRows[0];
          assertLabAccess(req.user!, poi.laboratoryId);

          const outstanding = calculateOutstandingQty(poi.orderedQty, poi.acceptedReceivedQty, poi.cancelledQty);
          if (D(line.acceptedQty).gt(outstanding)) {
            throw new ConflictError(`Accepted quantity (${line.acceptedQty}) exceeds outstanding quantity (${outstanding.toFixed(3)}).`);
          }

          await tx.goodsReceiptItem.create({
            data: {
              goodsReceiptId: grn.id,
              purchaseOrderItemId: poi.id,
              laboratoryId: poi.laboratoryId,
              receivedQty: line.receivedQty,
              acceptedQty: line.acceptedQty,
              rejectedQty: line.rejectedQty,
              batchNumber: line.batchNumber ?? null,
              expiryDate: line.expiryDate ? new Date(line.expiryDate) : null,
              remarks: line.remarks ?? null,
            },
          });

          await tx.purchaseOrderItem.update({
            where: { id: poi.id },
            data: {
              acceptedReceivedQty: { increment: line.acceptedQty },
              rejectedQty: { increment: line.rejectedQty },
            },
          });

          if (poi.requestItemId && line.acceptedQty > 0) {
            await tx.purchaseRequestItem.update({
              where: { id: poi.requestItemId },
              data: { receivedQty: { increment: line.acceptedQty } },
            });
          }

          // Update inventory strictly on acceptedQty > 0
          if (line.acceptedQty > 0 && poi.equipmentId) {
            touchedLabs.add(poi.laboratoryId);
            const [lab, equip] = await Promise.all([
              tx.laboratory.findUnique({ where: { id: poi.laboratoryId } }),
              tx.equipmentCatalog.findUnique({ where: { id: poi.equipmentId } }),
            ]);
            if (lab && equip) {
              const inv = await tx.laboratoryInventory.upsert({
                where: { laboratoryId_equipmentId: { laboratoryId: lab.id, equipmentId: equip.id } },
                update: { availableQty: { increment: line.acceptedQty }, version: { increment: 1 } },
                create: { laboratoryId: lab.id, equipmentId: equip.id, availableQty: line.acceptedQty, minStockThreshold: equip.defaultMinThreshold },
              });

              if (equip.trackingMode === TrackingMode.INDIVIDUAL) {
                for (let i = 0; i < Math.floor(line.acceptedQty); i += 1) {
                  await tx.individualAsset.create({
                    data: {
                      inventoryId: inv.id,
                      laboratoryId: lab.id,
                      equipmentId: equip.id,
                      assetTag: generateAssetTag(lab.code, equip.sku),
                      qrToken: uuidv4(),
                      condition: AssetCondition.AVAILABLE,
                      purchaseDate: new Date(),
                      purchasePrice: poi.unitPrice,
                      supplierId: po.vendorId,
                      warrantyExpiry: equip.defaultWarrantyMos > 0 ? new Date(Date.now() + equip.defaultWarrantyMos * 30 * 24 * 3600 * 1000) : null,
                      poId: po.id,
                      grnId: grn.id,
                    },
                  });
                }
              } else {
                await tx.consumableBatch.create({
                  data: {
                    inventoryId: inv.id,
                    laboratoryId: lab.id,
                    equipmentId: equip.id,
                    batchNumber: line.batchNumber || `GRN-${grn.grnNumber.slice(-6)}`,
                    expiryDate: line.expiryDate ? new Date(line.expiryDate) : null,
                    quantityReceived: line.acceptedQty,
                    quantityRemaining: line.acceptedQty,
                    unitOfMeasurement: poi.unitOfMeasurement,
                    unitPrice: poi.unitPrice,
                    reorderThreshold: equip.defaultMinThreshold,
                    supplierId: po.vendorId,
                  },
                });
              }

              await tx.stockMovement.create({
                data: {
                  inventoryId: inv.id,
                  laboratoryId: lab.id,
                  movementType: StockMovementType.GOODS_RECEIPT,
                  quantityDelta: line.acceptedQty,
                  balanceAfter: inv.availableQty,
                  referenceType: 'GOODS_RECEIPT',
                  referenceId: grn.id,
                  reason: `Delivery confirmed via ${grn.grnNumber} (PO: ${po.poNumber})`,
                  performedById: req.user!.id,
                },
              });
            }
          }
        }

        const updatedItems = await tx.purchaseOrderItem.findMany({ where: { purchaseOrderId: po.id } });
        const allReceived = updatedItems.every((i) =>
          calculateOutstandingQty(i.orderedQty, i.acceptedReceivedQty, i.cancelledQty).isZero(),
        );
        const anyReceived = updatedItems.some((i) => D(i.acceptedReceivedQty).gt(0));
        const nextPoStatus: PurchaseOrderStatus = allReceived ? 'RECEIVED' : anyReceived ? 'PARTIALLY_RECEIVED' : po.status;

        await tx.purchaseOrder.update({ where: { id: po.id }, data: { status: nextPoStatus, version: { increment: 1 } } });

        if (po.requestId) {
          const nextReqStatus = allReceived ? 'COMPLETED' : 'PARTIALLY_DELIVERED';
          await tx.purchaseRequest.update({
            where: { id: po.requestId },
            data: { status: nextReqStatus, ...(allReceived ? { completedAt: new Date() } : {}) },
          });
          await tx.requestStatusHistory.create({
            data: {
              requestId: po.requestId,
              newStatus: nextReqStatus,
              performedById: req.user!.id,
              comments: `Inventory automatically updated via ${grn.grnNumber}.`,
            },
          });
        }

        await createNotification(
          {
            notifyAdmins: true,
            laboratoryId: Array.from(touchedLabs)[0],
            type: 'DELIVERY_RECEIVED',
            title: `Delivery Confirmed: ${grn.grnNumber}`,
            message: `PO ${po.poNumber} status is now ${nextPoStatus}. Inventory balances updated.`,
            entityType: 'GOODS_RECEIPT',
            entityId: grn.id,
          },
          tx,
        );

        await writeAuditLog(
          { actorId: req.user!.id, action: 'GRN_PROCESSED', entityType: 'GOODS_RECEIPT', entityId: grn.id, metadata: { grnNumber: grn.grnNumber, nextPoStatus } },
          tx,
        );

        const responsePayload = { success: true, data: { grn, nextPoStatus } };
        await saveIdempotency(
          { key: idempotencyKey, scope: 'GRN_CREATE', actorId: req.user!.id, payload: req.body, statusCode: 201, responseBody: responsePayload },
          tx,
        );
        return responsePayload;
      });

      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
