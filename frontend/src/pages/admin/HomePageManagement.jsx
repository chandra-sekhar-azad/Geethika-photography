import { useState, useEffect } from 'react';
import { fullUrl } from '../../lib/utils';
import { API_BASE_URL } from '../../utils/api';
import { Image, Upload, Save, X, Eye, EyeOff, Plus, Trash2, Edit2 } from 'lucide-react';

const DEFAULT_HERO_IMAGE = '/assets/hero-bg.png';

const resolveImageUrl = (url) => {
  if (!url) return null;
  if (url.startsWith('http') || url.startsWith('/assets/')) return url;
  return fullUrl(url);
};

const compressImageIfNeeded = (file, maxDim = 1920, quality = 0.88) =>
  new Promise((resolve) => {
    if (!file || !file.type.startsWith('image/') || file.size <= 2 * 1024 * 1024) {
      resolve(file);
      return;
    }
    const img = new window.Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.round(img.width * scale);
      const height = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob && blob.size < file.size) {
            const baseName = file.name.replace(/\.[^.]+$/, '') || 'banner';
            resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }));
          } else {
            resolve(file);
          }
        },
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });

const HomePageManagement = () => {
  const [content, setContent] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [previewImage, setPreviewImage] = useState(null);
  const [formData, setFormData] = useState({
    section: '',
    content_type: '',
    title: '',
    description: '',
    link_url: '',
    display_order: 0,
    is_active: true,
    image: null
  });

  useEffect(() => {
    fetchContent();
  }, []);

  const fetchContent = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/homepage/admin/content`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      if (data.success) {
        setContent(data.content);
      }
    } catch (error) {
      console.error('Error fetching content:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (item) => {
    setEditingItem(item);
    setIsCreating(false);
    setFormData({
      section: item.section || '',
      content_type: item.content_type || '',
      title: item.title || '',
      description: item.description || '',
      link_url: item.link_url || '',
      display_order: item.display_order || 0,
      is_active: item.is_active,
      image: null
    });
    setPreviewImage(resolveImageUrl(item.image_url));
    setShowModal(true);
  };

  const handleCreate = (contentType, section) => {
    setIsCreating(true);
    setEditingItem(null);
    setFormData({
      section: section,
      content_type: contentType,
      title: '',
      description: '',
      link_url: '',
      display_order: 0,
      is_active: true,
      image: null
    });
    setPreviewImage(null);
    setShowModal(true);
  };

  const handleImageChange = async (e) => {
    const file = e.target.files[0];
    if (file) {
      const processed = await compressImageIfNeeded(file);
      setFormData((prev) => ({ ...prev, image: processed }));
      setPreviewImage(URL.createObjectURL(processed));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isCreating && !formData.image) {
      alert('Please select an image to upload.');
      return;
    }

    setSaving(true);
    try {
      const token = localStorage.getItem('token');
      const submitData = new FormData();

      if (isCreating) {
        submitData.append('section', formData.section);
        submitData.append('content_type', formData.content_type);
      }

      submitData.append('link_url', formData.link_url);
      submitData.append('display_order', formData.display_order || 0);
      submitData.append('is_active', formData.is_active);

      if (formData.image) {
        submitData.append('image', formData.image);
      }

      const url = isCreating
        ? `${API_BASE_URL}/api/homepage/admin/content`
        : `${API_BASE_URL}/api/homepage/admin/content/${editingItem.id}`;

      const method = isCreating ? 'POST' : 'PUT';

      const response = await fetch(url, {
        method: method,
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: submitData
      });

      const data = await response.json();

      if (data.success) {
        alert(isCreating ? 'Hero banner created successfully!' : 'Hero banner updated successfully!');
        setShowModal(false);
        setEditingItem(null);
        setIsCreating(false);
        fetchContent();
      } else {
        alert(data.message || `Failed to ${isCreating ? 'create' : 'update'} content`);
      }
    } catch (error) {
      console.error(`Error ${isCreating ? 'creating' : 'updating'} content:`, error);
      alert(`Failed to ${isCreating ? 'create' : 'update'} content`);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (item) => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(
        `${API_BASE_URL}/api/homepage/admin/content/${item.id}`,
        {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ is_active: !item.is_active })
        }
      );

      const data = await response.json();
      if (data.success) {
        fetchContent();
      }
    } catch (error) {
      console.error('Error toggling active status:', error);
    }
  };

  const handleDelete = async (id) => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(
        `${API_BASE_URL}/api/homepage/admin/content/${id}`,
        {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${token}`
          }
        }
      );

      const data = await response.json();
      if (data.success) {
        alert('Content deleted successfully!');
        fetchContent();
      } else {
        alert(data.message || 'Failed to delete content');
      }
    } catch (error) {
      console.error('Error deleting content:', error);
      alert('Failed to delete content');
    }
  };

  const banners = content.filter(c => c.content_type === 'banner');
  const activeHeroBanner = banners.find(c => c.is_active && c.image_url);
  const liveHeroImageUrl = activeHeroBanner
    ? resolveImageUrl(activeHeroBanner.image_url)
    : DEFAULT_HERO_IMAGE;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-valentine-red"></div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Homepage Management</h1>
          <p className="text-gray-600 mt-1">Manage hero banner, offers, and testimonials</p>
        </div>
      </div>

      {/* Hero Banner Section */}
      <div className="bg-white rounded-lg shadow-md p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <Image className="w-5 h-5" />
              Sliding Hero Banners
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              All active banners appear in the homepage sliding carousel, ordered by Display Order.
            </p>
          </div>
          <button
            onClick={() => handleCreate('banner', 'hero')}
            className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Banner
          </button>
        </div>

        {/* Currently Live Preview */}
        <div className="border rounded-lg p-4 bg-gray-50 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <img
            src={liveHeroImageUrl}
            alt="Current Hero Section"
            onError={(e) => { e.currentTarget.src = DEFAULT_HERO_IMAGE; }}
            className="w-full sm:w-48 h-28 object-cover rounded-lg border bg-white"
          />
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide px-2.5 py-0.5 rounded-full bg-green-100 text-green-800">
                Currently Live on Homepage
              </span>
              {!activeHeroBanner && (
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                  Default Fallback Image
                </span>
              )}
            </div>
            <p className="text-sm text-gray-600 mt-2">
              {activeHeroBanner
                ? (activeHeroBanner.title || 'Custom hero banner image is active.')
                : 'No custom hero banner is active. Upload a banner below to replace the default hero image.'}
            </p>
          </div>
          {activeHeroBanner && (
            <button
              onClick={() => handleEdit(activeHeroBanner)}
              className="px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 transition-colors flex items-center gap-2 text-sm font-medium"
            >
              <Edit2 className="w-4 h-4" />
              Change Image
            </button>
          )}
        </div>

        {/* Banner List */}
        <div className="space-y-4">
          {banners.length === 0 ? (
            <div className="text-center py-8 border-2 border-dashed border-gray-200 rounded-lg">
              <Image className="w-10 h-10 text-gray-400 mx-auto mb-2" />
              <p className="text-gray-600 font-medium">No custom hero banners uploaded yet</p>
              <p className="text-sm text-gray-500 mt-1 mb-4">
                Upload an image to customize the hero section on the homepage.
              </p>
              <button
                onClick={() => handleCreate('banner', 'hero')}
                className="inline-flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors text-sm"
              >
                <Upload className="w-4 h-4" />
                Upload Hero Image
              </button>
            </div>
          ) : (
            banners.map((item) => (
              <ContentCard
                key={item.id}
                item={item}
                onEdit={handleEdit}
                onToggleActive={toggleActive}
                onDelete={handleDelete}
              />
            ))
          )}
        </div>
      </div>





      {/* Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold">
                  {isCreating ? 'Add New Content' : 'Edit Content'}
                </h2>
                <button
                  onClick={() => setShowModal(false)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Image Upload */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Image
                  </label>
                  <div className="flex items-center gap-4">
                    {previewImage && (
                      <img
                        src={previewImage}
                        alt="Preview"
                        className="w-32 h-32 object-cover rounded-lg"
                      />
                    )}
                    <label className="cursor-pointer bg-gray-100 hover:bg-gray-200 px-4 py-2 rounded-lg flex items-center gap-2">
                      <Upload className="w-5 h-5" />
                      Upload New Image
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageChange}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {/* Link URL */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Link URL (optional)
                  </label>
                  <input
                    type="text"
                    value={formData.link_url}
                    onChange={(e) => setFormData({ ...formData, link_url: e.target.value })}
                    placeholder="/shop"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-valentine-red focus:border-transparent"
                  />
                </div>

                {/* Display Order */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Display Order
                  </label>
                  <input
                    type="number"
                    value={formData.display_order}
                    onChange={(e) => setFormData({ ...formData, display_order: parseInt(e.target.value, 10) || 0 })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-valentine-red focus:border-transparent"
                  />
                </div>

                {/* Active Status */}
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="is_active"
                    checked={formData.is_active}
                    onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                    className="w-4 h-4 text-valentine-red focus:ring-valentine-red border-gray-300 rounded"
                  />
                  <label htmlFor="is_active" className="text-sm font-medium text-gray-700">
                    Active (visible on homepage)
                  </label>
                </div>

                {/* Buttons */}
                <div className="flex gap-3 pt-4">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 bg-red-600 text-white px-6 py-2 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                  >
                    <Save className="w-5 h-5" />
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Content Card Component
const ContentCard = ({ item, onEdit, onToggleActive, onDelete }) => {
  return (
    <div className={`border rounded-lg p-4 ${!item.is_active ? 'opacity-50 bg-gray-50' : 'bg-white'}`}>
      <div className="flex gap-4">
        {item.image_url && (
          <img
            src={resolveImageUrl(item.image_url)}
            alt={item.title || 'Hero banner'}
            onError={(e) => { e.currentTarget.src = DEFAULT_HERO_IMAGE; }}
            className="w-24 h-24 object-cover rounded-lg"
          />
        )}
        <div className="flex-1">
          <h3 className="font-semibold text-gray-900">{item.title || 'Hero Banner'}</h3>
          {item.description && (
            <p className="text-sm text-gray-600 mt-1">{item.description}</p>
          )}
          <div className="flex items-center gap-2 mt-3">
            <span className="text-xs bg-gray-100 px-2 py-1 rounded">
              {item.content_type}
            </span>
            <span className="text-xs text-gray-500">
              Order: {item.display_order}
            </span>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <button
            onClick={() => onEdit(item)}
            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
            title="Edit"
          >
            <Edit2 className="w-5 h-5" />
          </button>
          <button
            onClick={() => onToggleActive(item)}
            className={`p-2 rounded-lg transition-colors ${item.is_active
                ? 'text-green-600 hover:bg-green-50'
                : 'text-gray-400 hover:bg-gray-100'
              }`}
            title={item.is_active ? 'Hide' : 'Show'}
          >
            {item.is_active ? <Eye className="w-5 h-5" /> : <EyeOff className="w-5 h-5" />}
          </button>
          <button
            onClick={() => {
              if (confirm('Are you sure you want to delete this content?')) {
                onDelete(item.id);
              }
            }}
            className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
            title="Delete"
          >
            <Trash2 className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default HomePageManagement;
