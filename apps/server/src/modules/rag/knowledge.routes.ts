import { Router } from 'express';
import multer from 'multer';
import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';
import { createKnowledgeSchema } from '@adhritverse/shared';
import { KnowledgeCategory, UserRole } from '@adhritverse/types';
import { authenticate, authorize } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { sendError, sendSuccess } from '../../utils/apiResponse';
import { KnowledgeDocumentModel } from './rag.model';
import { deleteKnowledgeDocument, indexKnowledgeDocument } from './rag.service';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const router = Router();
router.use(authenticate);

router.get('/', async (req, res) => {
  const { category, search } = req.query;
  const filter: Record<string, unknown> = {};
  if (category) filter.category = category;
  if (search) filter.title = { $regex: String(search), $options: 'i' };

  const docs = await KnowledgeDocumentModel.find(filter).sort({ updatedAt: -1 });
  sendSuccess(res, docs);
});

router.post(
  '/',
  authorize(UserRole.ADMIN, UserRole.MANAGER),
  validateBody(createKnowledgeSchema),
  async (req, res) => {
    const doc = await KnowledgeDocumentModel.create({
      ...req.body,
      sourceName: req.body.sourceName || req.body.title,
      fileType: 'text',
    });
    void indexKnowledgeDocument(doc);
    sendSuccess(res, doc, 201);
  }
);

router.post(
  '/upload',
  authorize(UserRole.ADMIN, UserRole.MANAGER),
  upload.single('file'),
  async (req, res) => {
    if (!req.file) {
      sendError(res, 'FILE_REQUIRED', 'No file uploaded', 400);
      return;
    }

    const ext = req.file.originalname.split('.').pop()?.toLowerCase();
    let content = '';
    let fileType: 'pdf' | 'docx' | 'md' | 'txt' = 'txt';

    if (ext === 'pdf') {
      fileType = 'pdf';
      const parsed = await pdfParse(req.file.buffer);
      content = parsed.text;
    } else if (ext === 'docx') {
      fileType = 'docx';
      const parsed = await mammoth.extractRawText({ buffer: req.file.buffer });
      content = parsed.value;
    } else if (ext === 'md' || ext === 'txt') {
      fileType = ext;
      content = req.file.buffer.toString('utf8');
    } else {
      sendError(res, 'UNSUPPORTED_FILE', 'Only PDF, DOCX, MD, and TXT files are supported', 400);
      return;
    }

    if (!content.trim()) {
      sendError(res, 'EMPTY_FILE', 'Extracted document content is empty', 400);
      return;
    }

    const doc = await KnowledgeDocumentModel.create({
      title: req.body.title || req.file.originalname,
      content,
      category: req.body.category || KnowledgeCategory.CUSTOM_KNOWLEDGE,
      sourceName: req.file.originalname,
      fileType,
    });

    void indexKnowledgeDocument(doc);
    sendSuccess(res, doc, 201);
  }
);

router.get('/:id', async (req, res) => {
  const doc = await KnowledgeDocumentModel.findById(req.params.id);
  if (!doc) {
    sendError(res, 'NOT_FOUND', 'Document not found', 404);
    return;
  }
  sendSuccess(res, doc);
});

router.patch('/:id', authorize(UserRole.ADMIN, UserRole.MANAGER), async (req, res) => {
  const doc = await KnowledgeDocumentModel.findById(req.params.id);
  if (!doc) {
    sendError(res, 'NOT_FOUND', 'Document not found', 404);
    return;
  }
  if (req.body.title) doc.title = req.body.title;
  if (req.body.content) {
    doc.content = req.body.content;
    doc.version += 1;
  }
  if (req.body.category) doc.category = req.body.category;
  await doc.save();
  void indexKnowledgeDocument(doc);
  sendSuccess(res, doc);
});

router.delete('/:id', authorize(UserRole.ADMIN, UserRole.MANAGER), async (req, res) => {
  await deleteKnowledgeDocument(String(req.params.id));
  sendSuccess(res, { deleted: true });
});

router.post('/:id/reindex', authorize(UserRole.ADMIN, UserRole.MANAGER), async (req, res) => {
  const doc = await KnowledgeDocumentModel.findById(req.params.id);
  if (!doc) {
    sendError(res, 'NOT_FOUND', 'Document not found', 404);
    return;
  }
  void indexKnowledgeDocument(doc);
  sendSuccess(res, { reindexing: true, id: doc._id });
});

export const knowledgeRouter = router;
