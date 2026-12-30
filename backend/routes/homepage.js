import express from 'express';
import fs from 'fs';
import HomepageContent from '../models/HomepageContent.js';
import { authenticate, isAdmin } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import { uploadToCloudinary, deleteFromCloudinary } from '../config/cloudinary.js';
import { logAdminAction } from '../middleware/auditLog.js';
import { cacheMiddleware, invalidateCache } from '../middleware/cache.js';

const removeTempFile = (filePath) => {
  if (filePath) {
    fs.unlink(filePath, () => {});
  }
};

const uploadHomepageImage = async (file) => {
  try {
    const uploadResult = await uploadToCloudinary(file, 'homepage');
    removeTempFile(file.path);
    return { url: uploadResult.url, publicId: uploadResult.publicId };
  } catch (err) {
    console.warn('Cloudinary upload failed for homepage, falling back to local /uploads:', err.message);
    return { url: `/uploads/${file.filename}`, publicId: null };
  }
};

const router = express.Router();

const DEFAULT_BANNERS = [
  {
    section: 'hero',
    content_type: 'banner',
    title: 'Turn Your Memories into Beautiful Gifts',
    description: 'Custom photo frames, mugs, cushions & keepsakes crafted in Eluru.',
    image_url: '/assets/hero-bg.png',
    link_url: '/shop/personalised-gifts',
    display_order: 0,
    is_active: true,
  },
  {
    section: 'hero',
    content_type: 'banner',
    title: 'Book Your Photography Session',
    description: 'Weddings, portraits, maternity & family shoots with studio lighting.',
    image_url: '/assets/service-1.png',
    link_url: '/services',
    display_order: 1,
    is_active: true,
  },
  {
    section: 'hero',
    content_type: 'banner',
    title: 'Explore Our Studio Gallery',
    description: 'Browse recent prints, custom frames and real customer moments.',
    image_url: '/assets/service-2.png',
    link_url: '/gallery',
    display_order: 2,
    is_active: true,
  },
];

let seededDefaultBanners = false;
async function ensureDefaultBanners() {
  if (seededDefaultBanners) return;
  const existingCount = await HomepageContent.countDocuments({ content_type: 'banner' });
  if (existingCount === 0) {
    await HomepageContent.insertMany(DEFAULT_BANNERS);
  }
  seededDefaultBanners = true;
}

// Get all active homepage content (public)
router.get('/content', cacheMiddleware(60), async (req, res) => {
  try {
    await ensureDefaultBanners();
    const items = await HomepageContent.find({ is_active: true })
      .sort({ content_type: 1, display_order: 1 })
      .lean();

    const banners = items.filter((c) => c.content_type === 'banner');
    const grouped = {
      hero_banner: banners[0],
      banners,
      offers: items.filter((c) => c.content_type === 'offer_card'),
      testimonials: items.filter((c) => c.content_type === 'testimonial'),
    };

    res.json({ success: true, content: grouped });
  } catch (error) {
    console.error('Error fetching homepage content:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch homepage content' });
  }
});

// Get all homepage content for admin (includes inactive)
router.get('/admin/content', authenticate, isAdmin, async (req, res) => {
  try {
    await ensureDefaultBanners();
    const content = await HomepageContent.find().sort({ content_type: 1, display_order: 1 }).lean();
    res.json({ success: true, content: content.map(c => ({ ...c, id: c._id })) });
  } catch (error) {
    console.error('Error fetching homepage content:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch homepage content' });
  }
});

// Get single content item
router.get('/admin/content/:id', authenticate, isAdmin, async (req, res) => {
  try {
    const content = await HomepageContent.findById(req.params.id).lean();
    if (!content) return res.status(404).json({ success: false, message: 'Content not found' });
    res.json({ success: true, content: { ...content, id: content._id } });
  } catch (error) {
    console.error('Error fetching content:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch content' });
  }
});

// Update homepage content
router.put('/admin/content/:id', authenticate, isAdmin, upload.single('image'), async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await HomepageContent.findById(id);
    if (!existing) {
      removeTempFile(req.file?.path);
      return res.status(404).json({ success: false, message: 'Content not found' });
    }

    const { title, description, link_url, display_order, is_active } = req.body;

    const updates = {};
    if (title !== undefined) updates.title = title;
    if (description !== undefined) updates.description = description;
    if (link_url !== undefined) updates.link_url = link_url;
    if (display_order !== undefined && display_order !== '') {
      const parsedOrder = Number(display_order);
      if (!Number.isNaN(parsedOrder)) updates.display_order = parsedOrder;
    }
    if (is_active !== undefined) updates.is_active = is_active === 'true' || is_active === true;

    if (req.file) {
      if (existing.image_public_id) {
        try { await deleteFromCloudinary(existing.image_public_id); } catch {}
      }
      const uploadResult = await uploadHomepageImage(req.file);
      updates.image_url = uploadResult.url;
      updates.image_public_id = uploadResult.publicId;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, message: 'No fields to update' });
    }

    const content = await HomepageContent.findByIdAndUpdate(id, updates, { new: true });

    await logAdminAction(req, 'UPDATE', 'homepage_content', id, existing.section);
    invalidateCache((key) => key.includes('/api/homepage/content'));

    res.json({ success: true, message: 'Content updated successfully', content });
  } catch (error) {
    removeTempFile(req.file?.path);
    console.error('Error updating content:', error);
    res.status(500).json({ success: false, message: 'Failed to update content', error: error.message });
  }
});

// Create new homepage content
router.post('/admin/content', authenticate, isAdmin, upload.single('image'), async (req, res) => {
  try {
    const { section, content_type, title, description, link_url, display_order, is_active } = req.body;
    if (!section || !content_type) {
      removeTempFile(req.file?.path);
      return res.status(400).json({ success: false, message: 'Section and content type are required' });
    }

    let image_url = null;
    let image_public_id = null;
    if (req.file) {
      const uploadResult = await uploadHomepageImage(req.file);
      image_url = uploadResult.url;
      image_public_id = uploadResult.publicId;
    }

    const parsedOrder = Number(display_order);
    const content = await HomepageContent.create({
      section,
      content_type,
      title,
      description,
      image_url,
      image_public_id,
      link_url,
      display_order: Number.isNaN(parsedOrder) ? 0 : parsedOrder,
      is_active: is_active !== undefined ? (is_active === 'true' || is_active === true) : true,
    });

    await logAdminAction(req, 'CREATE', 'homepage_content', content._id, section);
    invalidateCache((key) => key.includes('/api/homepage/content'));

    res.status(201).json({ success: true, message: 'Content created successfully', content });
  } catch (error) {
    removeTempFile(req.file?.path);
    console.error('Error creating content:', error);
    res.status(500).json({ success: false, message: 'Failed to create content', error: error.message });
  }
});

// Delete homepage content
router.delete('/admin/content/:id', authenticate, isAdmin, async (req, res) => {
  try {
    const existing = await HomepageContent.findById(req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: 'Content not found' });

    if (existing.image_public_id) {
      try { await deleteFromCloudinary(existing.image_public_id); } catch {}
    }

    await HomepageContent.findByIdAndDelete(req.params.id);
    await logAdminAction(req, 'DELETE', 'homepage_content', req.params.id, existing.section);
    invalidateCache((key) => key.includes('/api/homepage/content'));

    res.json({ success: true, message: 'Content deleted successfully' });
  } catch (error) {
    console.error('Error deleting content:', error);
    res.status(500).json({ success: false, message: 'Failed to delete content' });
  }
});

export default router;
