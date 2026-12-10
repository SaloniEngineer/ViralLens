import { Router } from 'express';
import {
  deleteDocument,
  downloadVersion,
  getDocument,
  listDocuments,
  uploadDocument,
  uploadVersion,
} from '../controllers/documentController.js';
import { requireAuth } from '../middleware/auth.js';
import { pdfUpload } from '../middleware/upload.js';

const router = Router();

router.use(requireAuth);

router.get('/', listDocuments);
router.post('/', pdfUpload.single('file'), uploadDocument);
router.get('/:id', getDocument);
router.post('/:id/versions', pdfUpload.single('file'), uploadVersion);
router.get('/:id/versions/:versionId/download', downloadVersion);
router.delete('/:id', deleteDocument);

export default router;
