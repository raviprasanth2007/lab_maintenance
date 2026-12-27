import path from 'path';
import fs from 'fs';
import { Router } from 'express';
import { prisma } from '../../config/prisma';
import { authenticate } from '../../middleware/auth';
import { ensureUploadDir, uploadAttachment } from '../../middleware/upload';
import { sendCreated, sendSuccess } from '../../common/response';
import { BadRequestError, NotFoundError } from '../../common/errors';

const router = Router();
router.use(authenticate);

router.post('/', uploadAttachment.single('file'), async (req, res, next) => {
  try {
    if (!req.file) throw new BadRequestError('File is required');
    const entityType = String(req.body.entityType || 'GENERAL');
    const entityId = String(req.body.entityId || 'UNASSIGNED');
    const rec = await prisma.attachment.create({
      data: {
        entityType,
        entityId,
        fileName: path.basename(req.file.originalname),
        storedName: req.file.filename,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        uploadedBy: req.user!.id,
      },
    });
    sendCreated(res, rec);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/download', async (req, res, next) => {
  try {
    const rec = await prisma.attachment.findUnique({ where: { id: req.params.id } });
    if (!rec) throw new NotFoundError('Attachment');
    const filePath = path.join(ensureUploadDir(), path.basename(rec.storedName));
    if (!fs.existsSync(filePath)) throw new NotFoundError('File on storage');
    res.setHeader('Content-Type', rec.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${rec.fileName.replace(/"/g, '')}"`);
    res.sendFile(filePath);
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const entityType = typeof req.query.entityType === 'string' ? req.query.entityType : undefined;
    const entityId = typeof req.query.entityId === 'string' ? req.query.entityId : undefined;
    const list = await prisma.attachment.findMany({
      where: { ...(entityType ? { entityType } : {}), ...(entityId ? { entityId } : {}) },
      orderBy: { createdAt: 'desc' },
    });
    sendSuccess(res, list);
  } catch (err) {
    next(err);
  }
});

export default router;
