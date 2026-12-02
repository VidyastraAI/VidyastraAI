const multer = require('multer');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const AppError = require('./AppError');

const uploadRoot = path.resolve(__dirname, '../../uploads');
const videoExtensions = new Set(['.mp4', '.mkv', '.avi', '.mov', '.webm']);
const documentTypes = new Map([['.pdf', 'PDF'], ['.docx', 'DOCX'], ['.txt', 'NOTES'], ['.md', 'NOTES']]);

const storage = multer.diskStorage({
  destination: uploadRoot,
  filename: (req, file, callback) => {
    callback(null, `${file.fieldname}-${randomUUID()}${path.extname(file.originalname).toLowerCase()}`);
  }
});

const upload = multer({
  storage,
  limits: { files: 1, fields: 4, fileSize: 500 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const allowed = file.fieldname === 'video'
      ? videoExtensions.has(extension)
      : file.fieldname === 'document' && documentTypes.has(extension);
    if (!allowed) return callback(new AppError('Choose a supported video, PDF, or text document.', 415));
    callback(null, true);
  }
});

module.exports = { upload, uploadRoot, documentTypes };
