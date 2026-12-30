import express from 'express';
import multer from 'multer';
import mongoose from 'mongoose';
import { authenticate, isAdmin } from '../middleware/auth.js';

const orderSchema = new mongoose.Schema({
  _id: String,
  name: { type: String, required: true },
  mobile: { type: String, required: true },
  received: { type: String, required: true },
  delivery: { type: String, required: true },
  photos: [{ _id: false, id: String, name: String }],
}, { timestamps: true });
const OfflineOrder = mongoose.model('OfflineOrder', orderSchema);
// Store each original separately so lists never transfer image data.
const Photo = mongoose.model('OfflineOrderPhoto', new mongoose.Schema({
  _id: String, orderId: String, contentType: String, data: Buffer,
}));
const router = express.Router();
router.use(authenticate, isAdmin);
const upload = multer({ limits: { files: 5, fileSize: 8 * 1024 * 1024, fields: 6 } }).array('photos', 5);
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const bad = message => Object.assign(new Error(message), { status: 400 });

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function imageType(buffer) {
  if (buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return 'image/jpeg';
  if (buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  throw bad('Choose JPG, PNG or WebP images.');
}

router.get('/', async (req, res, next) => {
  try {
    const offset = Math.max(0, parseInt(req.query.offset, 10) || 0);
    const rows = await OfflineOrder.find().sort({ createdAt: -1, _id: -1 }).skip(offset).limit(26).lean();
    res.json({ orders: rows.slice(0, 25), hasMore: rows.length > 25 });
  } catch (error) { next(error); }
});

router.get('/:orderId/photos/:photoId', async (req, res, next) => {
  try {
    const photo = await Photo.findOne({ _id: req.params.photoId, orderId: req.params.orderId });
    if (!photo) return res.sendStatus(404);
    res.set('Cache-Control', 'private, no-store').type(photo.contentType).send(photo.data);
  } catch (error) { next(error); }
});

async function save(req, res, next) {
  try {
    const creating = !req.params.orderId;
    const batch = req.body.requestId;
    const orderId = req.params.orderId || batch;
    if (!uuid.test(batch) || !uuid.test(orderId)) throw bad('Invalid request ID.');
    const fields = {};
    if (creating) {
      fields.name = String(req.body.name || '').trim();
      fields.mobile = String(req.body.mobile || '').replace(/[\s-]/g, '');
      fields.received = req.body.received;
      fields.delivery = req.body.delivery;
      if (!fields.name || !/^(?:\+91)?\d{10}$/.test(fields.mobile)) throw bad('Enter a name and a valid mobile number.');
      if (!validDate(fields.received) || !validDate(fields.delivery) || fields.delivery < fields.received) {
        throw bad('Delivery date must be on or after the received date.');
      }
    } else if (!req.files.length) throw bad('Select at least one photo.');
    const photos = req.files.map((file, i) => ({
      _id: batch + '-' + i, orderId, contentType: imageType(file.buffer), data: file.buffer,
      name: file.originalname,
    }));
    const order = await mongoose.connection.transaction(async session => {
      let doc = await OfflineOrder.findById(orderId).session(session);
      if (creating && doc) return doc;
      if (!creating && !doc) throw Object.assign(new Error('Order not found.'), { status: 404 });
      if (!doc) doc = new OfflineOrder({ _id: orderId, ...fields });
      if (photos.length && doc.photos.some(photo => photo.id === photos[0]._id)) return doc;
      if (photos.length) {
        await Photo.insertMany(photos, { session });
        doc.photos.push(...photos.map(photo => ({ id: photo._id, name: photo.name })));
      }
      return doc.save({ session });
    });
    res.status(creating ? 201 : 200).json({ order });
  } catch (error) { next(error); }
}

router.post('/', upload, save);
router.post('/:orderId/photos', upload, save);
router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof multer.MulterError) return res.status(400).json({ error: 'Upload up to 5 photos at a time, 8 MB each.' });
  res.status(error.status || 500).json({ error: error.status ? error.message : 'Offline order could not be saved or loaded.' });
});
export default router;
