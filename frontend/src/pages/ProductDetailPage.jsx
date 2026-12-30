import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ShoppingCart,
  Upload,
  Star,
  Minus,
  Plus,
  MessageSquare,
  Truck,
  ShieldCheck,
  Pencil,
  Trash2,
  X,
  Check,
  MapPin,
  Sparkles,
  Heart,
  PackageCheck,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL } from '../utils/api';
import { fullUrl } from '../lib/utils';

const PACK_QUANTITIES = [1, 2, 5, 10];

const FAQ_ITEMS = [
  {
    q: 'What sizes or variants are available?',
    a: 'Available sizes and variants are shown right above the quantity selector. Select your preferred option to see the exact price before ordering.',
  },
  {
    q: 'How many photos can I upload?',
    a: 'You can upload your photo(s) directly on this page using the Upload Photos button. Our studio team checks resolution and framing before printing.',
  },
  {
    q: 'Can I add a custom message or note?',
    a: 'Yes! For customizable products, you can include a heartfelt note or custom text instructions that our designers will carefully incorporate.',
  },
  {
    q: 'How long does delivery take?',
    a: 'Orders are crafted at our Eluru studio and dispatched within 24–48 hours. Delivery typically takes 3–5 business days across India.',
  },
  {
    q: 'What if the product arrives damaged or with a print issue?',
    a: 'We stand by our quality promise. Share a photo within 48 hours of delivery and we will arrange a quick replacement at no extra cost.',
  },
];

const STUDIO_SLIDES = [
  { title: 'Precision Printing', image: '/assets/service-1.png' },
  { title: 'Careful Crafting', image: '/assets/hero-bg.png' },
  { title: 'Safe Packaging', image: '/assets/service-2.png' },
];

const ProductDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const { isAuthenticated } = useAuth();
  const heroCtaRef = useRef(null);

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedSizeIndex, setSelectedSizeIndex] = useState(0);
  const [customization, setCustomization] = useState({
    images: [],
    message: '',
    uploadingImage: false,
  });

  // PrintShoppy UI interactive states
  const [pincode, setPincode] = useState('');
  const [pincodeResult, setPincodeResult] = useState(null);
  const [aboutTab, setAboutTab] = useState('overview');
  const [studioSlide, setStudioSlide] = useState(0);
  const [openFaq, setOpenFaq] = useState(0);
  const [showStickyBar, setShowStickyBar] = useState(false);

  // Reviews state
  const [reviews, setReviews] = useState([]);
  const [reviewStats, setReviewStats] = useState({ total: 0, avg: 0, breakdown: {} });
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewForm, setReviewForm] = useState({ rating: 0, title: '', comment: '' });
  const [hoverRating, setHoverRating] = useState(0);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [editingReview, setEditingReview] = useState(null);
  const [userReview, setUserReview] = useState(null);
  const [canReview, setCanReview] = useState(false);

  useEffect(() => {
    fetchProduct();
    fetchReviews();
    window.scrollTo(0, 0);
    setSelectedImage(0);
    setSelectedSizeIndex(0);
  }, [id]);

  useEffect(() => {
    const onScroll = () => {
      if (!heroCtaRef.current) return;
      const rect = heroCtaRef.current.getBoundingClientRect();
      setShowStickyBar(rect.bottom < 0);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setStudioSlide((prev) => (prev + 1) % STUDIO_SLIDES.length);
    }, 4000);
    return () => clearInterval(timer);
  }, []);

  const fetchProduct = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${API_BASE_URL}/api/products/${id}`);
      if (!response.ok) throw new Error('Product not found');
      const data = await response.json();
      setProduct(data);
    } catch (error) {
      console.error('Failed to fetch product:', error);
      setProduct(null);
    } finally {
      setLoading(false);
    }
  };

  const fetchReviews = async () => {
    try {
      setReviewsLoading(true);
      const token = localStorage.getItem('token');

      const res = await fetch(`${API_BASE_URL}/api/products/${id}/reviews`);
      if (res.ok) {
        const data = await res.json();
        setReviews(data.reviews || []);
        setReviewStats({ total: data.total || 0, avg: data.avg || 0, breakdown: data.breakdown || {} });

        if (token) {
          try {
            const payload = JSON.parse(atob(token.split('.')[1]));
            const mine = (data.reviews || []).find((r) => r.user_id === payload.id);
            setUserReview(mine || null);
          } catch {}
        }
      }

      if (token) {
        try {
          const eligRes = await fetch(
            `${API_BASE_URL}/api/products/${id}/reviews/can-review`,
            { headers: { Authorization: `Bearer ${token}` } }
          );
          if (eligRes.ok) {
            const eligData = await eligRes.json();
            setCanReview(eligData.canReview);
            if (eligData.review) setUserReview(eligData.review);
          }
        } catch {}
      }
    } catch (error) {
      console.error('Failed to fetch reviews:', error);
    } finally {
      setReviewsLoading(false);
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (reviewForm.rating === 0) {
      alert('Please select a star rating.');
      return;
    }
    if (!isAuthenticated()) {
      navigate('/login', { state: { from: { pathname: `/product/${id}` } } });
      return;
    }

    setSubmittingReview(true);
    try {
      const token = localStorage.getItem('token');
      const isEdit = !!editingReview;
      const url = isEdit
        ? `${API_BASE_URL}/api/products/${id}/reviews/${editingReview._id}`
        : `${API_BASE_URL}/api/products/${id}/reviews`;

      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(reviewForm),
      });
      const data = await res.json();
      if (res.ok) {
        setReviewForm({ rating: 0, title: '', comment: '' });
        setEditingReview(null);
        fetchReviews();
      } else {
        alert(data.error || 'Failed to submit review');
      }
    } catch {
      alert('Failed to submit review');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleDeleteReview = async (reviewId) => {
    if (!confirm('Delete your review?')) return;
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_BASE_URL}/api/products/${id}/reviews/${reviewId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) fetchReviews();
    } catch {
      alert('Failed to delete review');
    }
  };

  const startEditReview = (review) => {
    setEditingReview(review);
    setReviewForm({ rating: review.rating, title: review.title || '', comment: review.comment });
    document.getElementById('review-form')?.scrollIntoView({ behavior: 'smooth' });
  };

  const availableStock = typeof product?.stock_quantity === 'number'
    ? Math.max(0, product.stock_quantity)
    : null;
  const isOutOfStock = availableStock !== null && availableStock <= 0;

  useEffect(() => {
    if (availableStock !== null && availableStock > 0 && quantity > availableStock) {
      setQuantity(availableStock);
    }
  }, [availableStock, quantity]);

  const photoLimit = Math.max(
    1,
    Math.floor(Number(product?.max_customization_images ?? product?.customization_options?.maxPhotos) || 1)
  );
  const photoRequired = Boolean(
    product?.customizable &&
    product?.customization_options?.imageUpload !== false &&
    product?.customization_options?.requirePhoto !== false
  );

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    if (files.length + customization.images.length > photoLimit) {
      alert(`Choose up to ${photoLimit} photos in total for this product.`);
      return;
    }
    setCustomization((prev) => ({ ...prev, uploadingImage: true }));
    try {
      for (const file of files) {
        const data = new FormData();
        data.append('customizationImage', file);
        const res = await fetch(API_BASE_URL + '/api/designs/upload-customization', { method: 'POST', body: data });
        const result = await res.json();
        if (!res.ok || !result.imageUrl) throw new Error(result.error || 'Image upload failed.');
        setCustomization((prev) => ({ ...prev, images: [...prev.images, result.imageUrl] }));
      }
    } catch (error) {
      alert(error.message);
    } finally {
      setCustomization((prev) => ({ ...prev, uploadingImage: false }));
    }
  };

  const availableSizes = (() => {
    const customSizes = product?.customization_options?.sizes;
    if (Array.isArray(customSizes) && customSizes.length > 0) {
      return customSizes.map((s) =>
        typeof s === 'string'
          ? { name: s, price: Number(product.price) || 0 }
          : { name: s.name || String(s), price: Number(s.price ?? product.price) || 0 }
      );
    }
    if (Array.isArray(product?.sizes) && product.sizes.length > 0) {
      return product.sizes.map((s) =>
        typeof s === 'string'
          ? { name: s, price: Number(product.price) || 0 }
          : { name: s.name || String(s), price: Number(s.price ?? product.price) || 0 }
      );
    }
    return [];
  })();

  const buildCartItem = () => {
    const selectedSize = availableSizes.length > 0
      ? availableSizes[selectedSizeIndex]
      : null;

    return {
      id: product.id,
      name: product.name,
      image: product.image_url || product.image,
      price: selectedSize ? selectedSize.price : product.price,
      quantity,
      size: selectedSize ? selectedSize.name : null,
      customization: product.customizable
        ? {
            images: customization.images,
            image: customization.images[0] || null,
            photoRequired,
            message: customization.message,
            text: customization.message,
            textInputs: customization.message ? { Message: customization.message } : {},
          }
        : null,
    };
  };

  const handleAddToCart = () => {
    if (!isAuthenticated()) {
      navigate('/login', { state: { from: { pathname: `/product/${product.id}` } } });
      return;
    }
    if (
      availableStock !== null &&
      quantity > availableStock
    ) {
      alert(isOutOfStock ? 'This product is currently out of stock.' : `Only ${availableStock} left in stock.`);
      return;
    }
    addToCart(buildCartItem());
    navigate('/cart');
  };

  const handleBuyNow = () => {
    if (!isAuthenticated()) {
      navigate('/login', { state: { from: { pathname: `/product/${product.id}` } } });
      return;
    }
    if (availableStock !== null && quantity > availableStock) {
      alert(isOutOfStock ? 'This product is currently out of stock.' : `Only ${availableStock} left in stock.`);
      return;
    }
    const cartItem = buildCartItem();
    if (
      cartItem.customization &&
      typeof cartItem.customization === 'object' &&
      photoRequired &&
      !cartItem.customization.image
    ) {
      alert('Please upload a photo for this customizable product before checkout.');
      return;
    }
    addToCart(cartItem);
    navigate('/checkout');
  };

  const handlePincodeCheck = (e) => {
    e.preventDefault();
    const cleaned = pincode.trim();
    if (!/^[1-9][0-9]{5}$/.test(cleaned)) {
      setPincodeResult({ ok: false, text: 'Please enter a valid 6-digit Indian pincode.' });
      return;
    }
    const isLocal = cleaned.startsWith('5');
    setPincodeResult({
      ok: true,
      text: isLocal
        ? `Delivery available to ${cleaned} · Estimated 2–3 business days.`
        : `Delivery available to ${cleaned} · Estimated 4–6 business days.`,
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="w-12 h-12 border-4 border-gray-100 border-t-[#1877F2] rounded-full animate-spin" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="text-center">
          <h2 className="text-2xl font-display font-bold mb-4">Product not found</h2>
          <button onClick={() => navigate('/shop')} className="btn-primary">Back to Shop</button>
        </div>
      </div>
    );
  }

  const images = (() => {
    const raw = [];
    if (product.images && product.images.length > 0) {
      product.images.forEach((img) => {
        if (img?.url) raw.push(img.url.startsWith('http') ? img.url : fullUrl(img.url));
      });
    } else if (product.image_url) {
      raw.push(product.image_url.startsWith('http') ? product.image_url : fullUrl(product.image_url));
    }
    return raw;
  })();

  const unitPrice = Number(
    availableSizes.length > 0
      ? availableSizes[selectedSizeIndex]?.price ?? product.price
      : product.price
  ) || 0;

  const totalPrice = unitPrice * quantity;
  const mrpPrice = product.discount > 0
    ? Math.round(totalPrice / (1 - Math.min(product.discount, 80) / 100))
    : Math.round(totalPrice * 1.35);

  const nameWords = (product.name || '').trim().split(/\s+/);
  const lastWord = nameWords.length > 1 ? nameWords.pop() : '';
  const leadWords = nameWords.join(' ');

  const quickSpecs = [
    product.material || null,
    availableSizes.length > 0 ? `${availableSizes.length} ${availableSizes.length === 1 ? 'size' : 'sizes'}` : null,
    'Custom crafted',
    'Ships in 2–3 days',
  ].filter(Boolean).join(' · ');

  return (
    <div className="min-h-screen bg-white text-[#111827] pb-24">
      {/* === 1. HERO SECTION (2-Column PrintShoppy Layout) === */}
      <section className="max-w-6xl mx-auto md:px-6 md:pt-8 md:pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-12 items-start">
          {/* Left Column: Clean Full-Bleed / Rounded Showcase */}
          <div className="relative w-full aspect-[4/3] lg:aspect-square bg-[#F8FAFC] md:rounded-2xl overflow-hidden border-b md:border border-[#E5E7EB]">
            {images.length > 0 ? (
              <img
                src={images[selectedImage]}
                alt={product.name}
                className="w-full h-full object-cover transition-opacity duration-300"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-gray-400 text-sm">
                No product image
              </div>
            )}

            {/* Subtle top-right pill badge */}
            <span className="absolute top-4 right-4 bg-white/95 backdrop-blur-sm text-[#111827] text-xs font-semibold px-3.5 py-1.5 rounded-full shadow-md flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#1877F2]" />
              Studio Quality
            </span>

            {images.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous image"
                  onClick={() => setSelectedImage((prev) => (prev - 1 + images.length) % images.length)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 text-gray-800 flex items-center justify-center shadow hover:bg-white"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next image"
                  onClick={() => setSelectedImage((prev) => (prev + 1) % images.length)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 text-gray-800 flex items-center justify-center shadow hover:bg-white"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-1.5">
                  {images.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`View image ${idx + 1}`}
                      onClick={() => setSelectedImage(idx)}
                      className={`h-1.5 rounded-full transition-all ${
                        selectedImage === idx ? 'w-5 bg-[#1877F2]' : 'w-1.5 bg-white/80'
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Right Column: Purchase & Customization Panel */}
          <div className="px-4 md:px-0 pt-1">
            {/* Muted Category Label */}
            <p className="text-sm font-medium text-[#6B7280] mb-1">
              {product.category_name || 'Personalized Gift'}
            </p>

            {/* Bold Uppercase Headline */}
            <h1 className="text-3xl sm:text-4xl font-extrabold uppercase tracking-tight text-[#111827] leading-tight mb-3">
              {leadWords}{' '}
              {lastWord && <span className="text-[#1877F2]">{lastWord}</span>}
              {!lastWord && product.name}
            </h1>

            {/* Pricing Row */}
            <div className="flex flex-wrap items-baseline gap-2.5 mb-2">
              <span className="text-sm text-[#6B7280] font-medium">
                {quantity} {quantity === 1 ? 'unit' : 'units'}
              </span>
              <span className="text-2xl font-extrabold text-[#111827] tabular-nums">
                ₹{totalPrice.toLocaleString('en-IN')}
              </span>
              <span className="text-sm text-[#9CA3AF] line-through tabular-nums">
                ₹{mrpPrice.toLocaleString('en-IN')}
              </span>
              <span className="text-sm font-semibold text-[#16A34A]">
                ₹{unitPrice.toLocaleString('en-IN')} each
              </span>
            </div>

            {/* Quick Specs Line + Live Stock */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-[#6B7280] mb-5">
              <span>{quickSpecs}</span>
              {availableStock !== null && (
                <span
                  className={`font-semibold px-2.5 py-0.5 rounded-full text-xs ${
                    isOutOfStock
                      ? 'bg-red-50 text-red-600'
                      : availableStock <= 5
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-green-50 text-green-700'
                  }`}
                >
                  {isOutOfStock
                    ? 'Out of Stock'
                    : availableStock <= 5
                      ? `Only ${availableStock} left`
                      : `In Stock (${availableStock})`}
                </span>
              )}
            </div>

            {/* Size Selector (supports both customization_options.sizes and product.sizes) */}
            {availableSizes.length > 0 && (
              <div className="mb-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-2">
                  Select Size
                </p>
                <div className="flex flex-wrap gap-2.5">
                  {availableSizes.map((size, index) => {
                    const selected = selectedSizeIndex === index;
                    const hasDistinctPrices = availableSizes.some((s) => s.price !== availableSizes[0].price);
                    return (
                      <button
                        key={size.name + index}
                        type="button"
                        onClick={() => setSelectedSizeIndex(index)}
                        className={`relative px-4 py-2 rounded-lg text-sm font-semibold transition-all text-center ${
                          selected
                            ? 'border-2 border-[#1877F2] bg-[#EFF6FF] text-[#111827]'
                            : 'border border-[#E5E7EB] bg-white text-[#374151] hover:border-gray-300'
                        }`}
                      >
                        <span>{size.name}</span>
                        {hasDistinctPrices && (
                          <span className="block text-[11px] font-medium text-[#6B7280] tabular-nums">
                            ₹{size.price.toLocaleString('en-IN')}
                          </span>
                        )}
                        {selected && (
                          <span className="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-[#1877F2] text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4-Column Pack / Quantity Selector */}
            <div className="mb-5">
              <div className="grid grid-cols-4 gap-2.5">
                {PACK_QUANTITIES.map((qty) => {
                  const selected = quantity === qty;
                  const exceedsStock = availableStock !== null && qty > availableStock;
                  return (
                    <button
                      key={qty}
                      type="button"
                      disabled={exceedsStock}
                      onClick={() => setQuantity(qty)}
                      className={`relative py-3 px-2 rounded-[10px] text-center transition-all ${
                        exceedsStock
                          ? 'border border-[#E5E7EB] bg-gray-50 opacity-45 cursor-not-allowed'
                          : selected
                            ? 'border-2 border-[#1877F2] bg-[#EFF6FF]'
                            : 'border border-[#E5E7EB] bg-white hover:border-gray-300'
                      }`}
                    >
                      <div className="text-base font-bold text-[#111827] leading-none">{qty}</div>
                      <div className="text-xs font-medium text-[#4B5563] mt-1 tabular-nums">
                        ₹{(unitPrice * qty).toLocaleString('en-IN')}
                      </div>
                      {selected && !exceedsStock && (
                        <span className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-[#1877F2] text-white flex items-center justify-center shadow-sm">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Custom quantity stepper */}
              <div className="mt-2.5 flex items-center justify-between text-xs text-[#6B7280]">
                <span>Need a custom quantity?</span>
                <div className="inline-flex items-center border border-[#E5E7EB] rounded-lg bg-white">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={isOutOfStock}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="px-2.5 py-1 text-gray-600 hover:text-gray-900 disabled:opacity-40"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2.5 font-semibold text-[#111827] tabular-nums">{quantity}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={isOutOfStock || (availableStock !== null && quantity >= availableStock)}
                    onClick={() =>
                      setQuantity((q) => (availableStock !== null ? Math.min(availableStock, q + 1) : q + 1))
                    }
                    className="px-2.5 py-1 text-gray-600 hover:text-gray-900 disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Customization Photo Upload & Custom Message */}
            {product.customizable && (
              <div className="mb-4 space-y-3">
                <label
                  htmlFor="custom-photos"
                  className={`w-full py-3.5 px-5 rounded-[10px] bg-[#1877F2] hover:bg-[#1565D8] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-sm ${
                    customization.uploadingImage || customization.images.length >= photoLimit
                      ? 'opacity-70 cursor-not-allowed'
                      : ''
                  }`}
                >
                  <Upload className="w-4 h-4" />
                  <span>
                    {customization.uploadingImage
                      ? 'Uploading Photos...'
                      : customization.images.length > 0
                        ? `Upload Photos (${customization.images.length}/${photoLimit})`
                        : 'Upload Photos'}
                  </span>
                  <input
                    id="custom-photos"
                    type="file"
                    multiple={photoLimit > 1}
                    accept="image/jpeg,image/png,image/gif"
                    onChange={handleImageUpload}
                    disabled={customization.uploadingImage || customization.images.length >= photoLimit}
                    className="hidden"
                  />
                </label>

                {customization.images.length > 0 && (
                  <div className="flex flex-wrap gap-2.5">
                    {customization.images.map((url, index) => (
                      <div key={url + index} className="relative">
                        <img
                          src={url}
                          alt={`Customization photo ${index + 1}`}
                          className="w-16 h-16 rounded-lg object-cover border border-[#E5E7EB]"
                        />
                        <button
                          type="button"
                          aria-label={`Remove photo ${index + 1}`}
                          disabled={customization.uploadingImage}
                          onClick={() =>
                            setCustomization((prev) => ({
                              ...prev,
                              images: prev.images.filter((_, i) => i !== index),
                            }))
                          }
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-gray-900 text-white flex items-center justify-center"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <textarea
                  placeholder="Add custom text or note (optional)..."
                  value={customization.message}
                  onChange={(e) => setCustomization({ ...customization, message: e.target.value })}
                  rows={2}
                  className="w-full border border-[#E5E7EB] rounded-[10px] px-3.5 py-2.5 text-sm text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30 resize-none"
                />
              </div>
            )}

            {/* Primary Action Buttons */}
            <div ref={heroCtaRef} className="grid grid-cols-2 gap-3 mb-3">
              <button
                type="button"
                disabled={customization.uploadingImage || isOutOfStock}
                onClick={handleAddToCart}
                className={`py-3.5 rounded-[10px] font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                  product.customizable
                    ? 'border border-[#1877F2] text-[#1877F2] bg-white hover:bg-[#EFF6FF]'
                    : 'bg-[#1877F2] text-white hover:bg-[#1565D8]'
                }`}
              >
                <ShoppingCart className="w-4 h-4" />
                <span>{isOutOfStock ? 'Out of Stock' : 'Add to Cart'}</span>
              </button>
              <button
                type="button"
                disabled={customization.uploadingImage || isOutOfStock}
                onClick={handleBuyNow}
                className="py-3.5 rounded-[10px] bg-[#FA9E3D] hover:bg-[#F59E0B] text-white font-semibold text-sm transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isOutOfStock ? 'Out of Stock' : 'Buy Now'}
              </button>
            </div>

            {/* Helper & Micro-Trust Lines */}
            <div className="text-center text-xs text-[#6B7280] space-y-1">
              <p>
                {product.customizable
                  ? `Upload up to ${photoLimit} ${photoLimit === 1 ? 'photo' : 'photos'}. ${photoRequired ? 'Photo required for print.' : 'Photo optional.'}`
                  : 'Crafted in Eluru · Ready for fast dispatch.'}
              </p>
              <p className="text-[#4B5563]">Easy replacement guarantee · 100% secure payments</p>
            </div>
          </div>
        </div>
      </section>

      {/* === 2. DELIVERY & SHIPPING STRIP === */}
      <section className="max-w-6xl mx-auto px-4 md:px-6 py-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Left Card: Check Delivery */}
          <div className="bg-[#EDF7F6] rounded-xl p-5 sm:p-6 border border-[#D8ECEA]">
            <h3 className="text-base font-bold text-[#111827] mb-1">Check Delivery</h3>
            <p className="text-xs sm:text-sm text-[#4B5563] mb-4">
              Enter your pincode to check delivery availability.
            </p>
            <form onSubmit={handlePincodeCheck} className="flex gap-2">
              <div className="flex-1 flex items-center bg-white border border-[#D1D5DB] rounded-lg px-3 py-2">
                <MapPin className="w-4 h-4 text-[#0D9488] mr-2 flex-shrink-0" />
                <input
                  type="text"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit pincode"
                  className="w-full text-sm text-[#111827] placeholder-[#9CA3AF] focus:outline-none bg-transparent"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2 bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold rounded-lg transition-colors"
              >
                Check
              </button>
            </form>
            {pincodeResult && (
              <p className={`mt-2.5 text-xs font-medium ${pincodeResult.ok ? 'text-[#0F766E]' : 'text-red-600'}`}>
                {pincodeResult.text}
              </p>
            )}
          </div>

          {/* Right Card: How We Ship */}
          <div className="bg-[#EDF7F6] rounded-xl p-5 sm:p-6 border border-[#D8ECEA] flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-[#111827] mb-1">How We Ship</h3>
              <p className="text-xs sm:text-sm text-[#4B5563] mb-3.5">
                We make sure your order reaches safely and on time.
              </p>
              <div className="flex flex-wrap gap-2">
                {['Fast Dispatch', 'Safe Packing', 'Quality Checked'].map((badge) => (
                  <span
                    key={badge}
                    className="bg-white text-[#111827] text-xs font-semibold px-3 py-1 rounded-full border border-[#E5E7EB]"
                  >
                    {badge}
                  </span>
                ))}
              </div>
            </div>
            <div className="hidden sm:flex w-16 h-16 rounded-full bg-white border border-[#D8ECEA] items-center justify-center flex-shrink-0">
              <Truck className="w-7 h-7 text-[#0D9488]" />
            </div>
          </div>
        </div>
      </section>

      {/* === 3. CUSTOMER SUBMITTED REVIEWS === */}
      <section className="max-w-6xl mx-auto px-4 md:px-6 py-10">
        <div className="text-center mb-8">
          <h2 className="text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-[#111827]">
            Customer Submitted Reviews
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Summary & Highlights */}
          <div className="space-y-4">
            <div className="bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-bold text-[#111827]">Customer Rating</span>
                <span className="text-xs font-semibold text-[#16A34A]">Verified Orders</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-4xl font-extrabold text-[#111827]">
                  {reviewStats.total > 0 ? reviewStats.avg : '—'}
                </span>
                <div>
                  <div className="flex">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-4 h-4 ${
                          s <= Math.round(reviewStats.avg)
                            ? 'fill-[#F59E0B] text-[#F59E0B]'
                            : 'text-gray-300'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    {reviewStats.total} {reviewStats.total === 1 ? 'review' : 'reviews'}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl p-5">
              <div className="flex items-center gap-2 mb-3">
                <Sparkles className="w-4 h-4 text-[#7C3AED]" />
                <span className="text-sm font-bold text-[#111827]">Studio Highlights</span>
              </div>
              <ul className="space-y-2 text-xs sm:text-sm text-[#374151]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] flex-shrink-0" />
                  <span>Superb print quality &amp; finish</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] flex-shrink-0" />
                  <span>Custom crafted with your photos</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] flex-shrink-0" />
                  <span>Safe &amp; gift-ready packaging</span>
                </li>
              </ul>
            </div>
          </div>

          {/* Right: Review List & Review Form */}
          <div className="lg:col-span-2 space-y-4">
            {isAuthenticated() && canReview && !userReview && !editingReview && (
              <div id="review-form" className="border border-[#E5E7EB] rounded-xl p-5 bg-white">
                <h4 className="text-sm font-bold text-[#111827] mb-3">Write a Review</h4>
                <form onSubmit={handleSubmitReview} className="space-y-3">
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onMouseEnter={() => setHoverRating(s)}
                        onMouseLeave={() => setHoverRating(0)}
                        onClick={() => setReviewForm((f) => ({ ...f, rating: s }))}
                      >
                        <Star
                          className={`w-6 h-6 ${
                            s <= (hoverRating || reviewForm.rating)
                              ? 'fill-[#F59E0B] text-[#F59E0B]'
                              : 'text-gray-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    placeholder="Title (optional)"
                    value={reviewForm.title}
                    onChange={(e) => setReviewForm((f) => ({ ...f, title: e.target.value }))}
                    className="w-full border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-sm"
                  />
                  <textarea
                    required
                    placeholder="Share your experience..."
                    value={reviewForm.comment}
                    onChange={(e) => setReviewForm((f) => ({ ...f, comment: e.target.value }))}
                    rows={3}
                    className="w-full border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-sm resize-none"
                  />
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="px-5 py-2 bg-[#1877F2] text-white rounded-lg text-sm font-semibold hover:bg-[#1565D8] disabled:opacity-50"
                  >
                    {submittingReview ? 'Submitting...' : 'Submit Review'}
                  </button>
                </form>
              </div>
            )}

            {editingReview && (
              <div id="review-form" className="border border-[#1877F2]/40 rounded-xl p-5 bg-[#EFF6FF]/40">
                <h4 className="text-sm font-bold text-[#111827] mb-3">Edit Your Review</h4>
                <form onSubmit={handleSubmitReview} className="space-y-3">
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onMouseEnter={() => setHoverRating(s)}
                        onMouseLeave={() => setHoverRating(0)}
                        onClick={() => setReviewForm((f) => ({ ...f, rating: s }))}
                      >
                        <Star
                          className={`w-6 h-6 ${
                            s <= (hoverRating || reviewForm.rating)
                              ? 'fill-[#F59E0B] text-[#F59E0B]'
                              : 'text-gray-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    placeholder="Title (optional)"
                    value={reviewForm.title}
                    onChange={(e) => setReviewForm((f) => ({ ...f, title: e.target.value }))}
                    className="w-full border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-sm bg-white"
                  />
                  <textarea
                    required
                    placeholder="Share your experience..."
                    value={reviewForm.comment}
                    onChange={(e) => setReviewForm((f) => ({ ...f, comment: e.target.value }))}
                    rows={3}
                    className="w-full border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-sm bg-white resize-none"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={submittingReview}
                      className="px-5 py-2 bg-[#1877F2] text-white rounded-lg text-sm font-semibold hover:bg-[#1565D8] disabled:opacity-50"
                    >
                      {submittingReview ? 'Updating...' : 'Update Review'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingReview(null);
                        setReviewForm({ rating: 0, title: '', comment: '' });
                      }}
                      className="px-4 py-2 border border-[#E5E7EB] bg-white rounded-lg text-sm font-semibold text-gray-700"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </div>
            )}

            {isAuthenticated() && userReview && !editingReview && (
              <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 flex items-center justify-between text-sm">
                <span className="text-green-800">You&apos;ve reviewed this product.</span>
                <button onClick={() => startEditReview(userReview)} className="font-semibold text-green-800 underline">
                  Edit
                </button>
              </div>
            )}

            {!isAuthenticated() && (
              <div className="bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl px-4 py-3 text-sm text-[#6B7280]">
                <button
                  onClick={() => navigate('/login', { state: { from: { pathname: `/product/${id}` } } })}
                  className="text-[#1877F2] font-semibold underline"
                >
                  Login
                </button>{' '}
                to leave a review after receiving your order.
              </div>
            )}

            {reviewsLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[1, 2].map((i) => (
                  <div key={i} className="h-28 bg-gray-100 rounded-xl animate-pulse" />
                ))}
              </div>
            ) : reviews.length === 0 ? (
              <div className="text-center py-10 bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl">
                <MessageSquare className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                <p className="text-sm text-[#6B7280]">No reviews yet. Be the first to review!</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {reviews.map((review) => {
                  const token = localStorage.getItem('token');
                  let isOwner = false;
                  try {
                    const p = JSON.parse(atob(token.split('.')[1]));
                    isOwner = p.id === review.user_id;
                  } catch {}
                  return (
                    <div key={review._id} className="border border-[#E5E7EB] rounded-xl p-4 bg-white">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-[#EFF6FF] text-[#1877F2] flex items-center justify-center text-xs font-bold">
                            {review.user_name?.[0]?.toUpperCase() || 'U'}
                          </div>
                          <div>
                            <p className="text-sm font-bold text-[#111827] flex items-center gap-1">
                              {review.user_name}
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#1877F2]" />
                            </p>
                            <p className="text-[11px] text-[#6B7280]">
                              {new Date(review.createdAt).toLocaleDateString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </p>
                          </div>
                        </div>
                        {isOwner && (
                          <div className="flex gap-1">
                            <button onClick={() => startEditReview(review)} className="p-1 text-gray-400 hover:text-[#1877F2]">
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button onClick={() => handleDeleteReview(review._id)} className="p-1 text-gray-400 hover:text-red-500">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="flex mb-1.5">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-3.5 h-3.5 ${
                              s <= review.rating ? 'fill-[#F59E0B] text-[#F59E0B]' : 'text-gray-200'
                            }`}
                          />
                        ))}
                      </div>
                      {review.title && <p className="text-sm font-semibold text-[#111827] mb-1">{review.title}</p>}
                      <p className="text-xs sm:text-sm text-[#4B5563] leading-relaxed">{review.comment}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* === 4. ABOUT US / BRAND TRUST SECTION === */}
      <section className="max-w-6xl mx-auto px-4 md:px-6 py-8">
        <div className="border border-[#E5E7EB] rounded-2xl p-5 sm:p-8 bg-white">
          <p className="text-center text-xs font-bold uppercase tracking-[0.2em] text-[#6B7280] mb-4">
            About Us
          </p>
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-[#E5E7EB]">
            <div>
              <h3 className="text-xl font-extrabold text-[#111827]">Geethika Digital World</h3>
              <p className="text-xs sm:text-sm text-[#6B7280]">
                Personalized Gifts &amp; Photography Studio · Crafted in Eluru
              </p>
            </div>
            <img src="/logo.png" alt="Geethika Digital World" className="w-12 h-12 object-contain" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            {/* Left: Studio Carousel */}
            <div className="relative rounded-xl overflow-hidden bg-gray-100 min-h-[220px]">
              <img
                src={STUDIO_SLIDES[studioSlide].image}
                alt={STUDIO_SLIDES[studioSlide].title}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-4 flex items-center justify-between">
                <span className="text-white text-sm font-semibold">
                  {STUDIO_SLIDES[studioSlide].title}
                </span>
                <div className="flex gap-1.5">
                  {STUDIO_SLIDES.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Studio slide ${idx + 1}`}
                      onClick={() => setStudioSlide(idx)}
                      className={`h-1.5 rounded-full transition-all ${
                        studioSlide === idx ? 'w-5 bg-white' : 'w-1.5 bg-white/50'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Verified Card + 4-Tab Card */}
            <div className="flex flex-col gap-4">
              <div className="rounded-xl bg-gradient-to-r from-[#1877F2] to-[#0EA5E9] text-white p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold">Studio Verified Quality</p>
                  <p className="text-xs text-white/90">10+ years of photography &amp; custom gifting expertise</p>
                </div>
                <ShieldCheck className="w-8 h-8 text-white flex-shrink-0" />
              </div>

              <div className="border border-[#E5E7EB] rounded-xl p-4 flex-1">
                <div className="flex gap-4 border-b border-[#E5E7EB] pb-2 mb-3 text-xs sm:text-sm font-semibold">
                  {[
                    { id: 'overview', label: 'Overview' },
                    { id: 'address', label: 'Address' },
                    { id: 'faqs', label: "FAQ's" },
                    { id: 'contact', label: 'Contact' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setAboutTab(tab.id)}
                      className={`pb-1 transition-colors ${
                        aboutTab === tab.id
                          ? 'text-[#1877F2] border-b-2 border-[#1877F2]'
                          : 'text-[#6B7280] hover:text-[#111827]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {aboutTab === 'overview' && (
                  <ul className="space-y-2 text-xs sm:text-sm text-[#4B5563]">
                    <li>• Dedicated in-house printing &amp; framing studio</li>
                    <li>• High-definition color-calibrated prints</li>
                    <li>• Custom gifts checked by hand before dispatch</li>
                    <li>• Fast delivery across India in 3–5 business days</li>
                  </ul>
                )}
                {aboutTab === 'address' && (
                  <p className="text-xs sm:text-sm text-[#4B5563]">
                    Geethika Digital World, Eluru, Andhra Pradesh, India.
                  </p>
                )}
                {aboutTab === 'faqs' && (
                  <p className="text-xs sm:text-sm text-[#4B5563]">
                    Every custom order is reviewed for photo clarity before printing. See the FAQ section below for more details.
                  </p>
                )}
                {aboutTab === 'contact' && (
                  <p className="text-xs sm:text-sm text-[#4B5563]">
                    Call or WhatsApp us at <strong>+91 9492686421</strong> for custom bulk orders or design help.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* === 5. PRODUCT DETAILS (Alternating Feature Showcase) === */}
      <section className="max-w-6xl mx-auto px-4 md:px-6 py-10">
        <h2 className="text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-center text-[#111827] mb-8">
          Product Details
        </h2>

        <div className="space-y-6">
          {/* Row 1 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            <div className="rounded-2xl overflow-hidden bg-gray-100 aspect-[16/10]">
              <img
                src={images[0] || '/assets/hero-bg.png'}
                alt={product.name}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="bg-[#EAF4FE] rounded-2xl p-6 sm:p-8 flex flex-col justify-center">
              <h3 className="text-xl font-bold text-[#111827] mb-2">Vibrant Print Quality</h3>
              <p className="text-sm text-[#374151] leading-relaxed">
                {product.description ||
                  `Our ${product.name} is printed with high-definition studio inks so your cherished photos stay crisp, rich, and fade-resistant for years.`}
              </p>
            </div>
          </div>

          {/* Row 2 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            <div className="bg-[#EAF4FE] rounded-2xl p-6 sm:p-8 flex flex-col justify-center order-2 md:order-1">
              <h3 className="text-xl font-bold text-[#111827] mb-2">Crafted Materials</h3>
              <p className="text-sm text-[#374151] leading-relaxed">
                {product.material
                  ? `Made with premium ${product.material} for durability and an unmistakable handcrafted finish.`
                  : 'Built with carefully selected materials and inspected by our studio team before leaving our workshop.'}
              </p>
            </div>
            <div className="rounded-2xl overflow-hidden bg-gray-100 aspect-[16/10] order-1 md:order-2">
              <img
                src={images[1] || images[0] || '/assets/service-1.png'}
                alt="Crafted Materials"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Row 3 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            <div className="rounded-2xl overflow-hidden bg-gray-100 aspect-[16/10]">
              <img
                src={images[2] || '/assets/service-2.png'}
                alt="Gift-Ready Packaging"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="bg-[#EAF4FE] rounded-2xl p-6 sm:p-8 flex flex-col justify-center">
              <h3 className="text-xl font-bold text-[#111827] mb-2">Gift-Ready Finish</h3>
              <p className="text-sm text-[#374151] leading-relaxed">
                Every order is packed securely with protective cushioning so it arrives ready to delight your loved ones.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* === 6. PROMISE & SOCIAL PROOF GRID === */}
      <section className="max-w-6xl mx-auto px-4 md:px-6 py-8">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
          <div className="col-span-2 lg:col-span-1 border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between bg-white">
            <h3 className="text-sm font-extrabold uppercase text-[#DC2626] mb-2">Geethika Promise</h3>
            <Heart className="w-7 h-7 text-[#DC2626] my-2" />
            <p className="text-xs text-[#4B5563]">Handcrafted care &amp; easy replacement guarantee.</p>
          </div>
          <div className="border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between bg-white">
            <h3 className="text-sm font-extrabold uppercase text-[#1877F2] mb-2">Fast Shipping</h3>
            <Truck className="w-7 h-7 text-[#1877F2] my-2" />
            <p className="text-xs text-[#4B5563]">Quick dispatch from our Eluru studio.</p>
          </div>
          <div className="border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between bg-white">
            <h3 className="text-sm font-extrabold uppercase text-[#D97706] mb-2">Safe Packing</h3>
            <PackageCheck className="w-7 h-7 text-[#D97706] my-2" />
            <p className="text-xs text-[#4B5563]">Multi-layer protective packaging.</p>
          </div>
          <div className="border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between bg-white">
            <h3 className="text-sm font-extrabold uppercase text-[#16A34A] mb-2">Custom Made</h3>
            <Sparkles className="w-7 h-7 text-[#16A34A] my-2" />
            <p className="text-xs text-[#4B5563]">Tailored with your photo &amp; message.</p>
          </div>
          <div className="col-span-2 lg:col-span-1 border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-center gap-2.5 bg-white">
            <div>
              <p className="text-lg font-extrabold text-[#DC2626] leading-none">10,000+</p>
              <p className="text-xs text-[#6B7280]">Happy Customers</p>
            </div>
            <div>
              <p className="text-lg font-extrabold text-[#DC2626] leading-none">10+ Yrs</p>
              <p className="text-xs text-[#6B7280]">Studio Expertise</p>
            </div>
            <div>
              <p className="text-lg font-extrabold text-[#DC2626] leading-none">100%</p>
              <p className="text-xs text-[#6B7280]">Quality Checked</p>
            </div>
          </div>
        </div>
      </section>

      {/* === 7. QUESTIONS, ANSWERED (FAQ Accordion) === */}
      <section className="max-w-4xl mx-auto px-4 md:px-6 py-10">
        <h2 className="text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-center text-[#111827] mb-6">
          Questions, Answered
        </h2>
        <div className="divide-y divide-[#E5E7EB] border-y border-[#E5E7EB]">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={idx}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  className="w-full py-4 flex items-center justify-between text-left gap-4"
                >
                  <span className="text-sm sm:text-base font-semibold text-[#111827]">{item.q}</span>
                  <span className="text-gray-500 flex-shrink-0">
                    {isOpen ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  </span>
                </button>
                {isOpen && (
                  <p className="pb-4 text-xs sm:text-sm text-[#4B5563] leading-relaxed">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* === 8. STICKY BOTTOM BAR === */}
      {showStickyBar && (
        <div className="fixed bottom-16 md:bottom-0 left-0 right-0 z-40 bg-white border-t border-[#E5E7EB] shadow-[0_-4px_20px_rgba(0,0,0,0.08)]">
          <div className="max-w-6xl mx-auto px-4 md:px-6 py-3 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#111827] truncate">{product.name}</p>
              <p className="text-xs text-[#6B7280] tabular-nums">
                {quantity} {quantity === 1 ? 'unit' : 'units'} · ₹{totalPrice.toLocaleString('en-IN')}
              </p>
            </div>
            <button
              type="button"
              disabled={customization.uploadingImage || isOutOfStock}
              onClick={handleBuyNow}
              className="px-6 py-2.5 rounded-lg bg-[#FA9E3D] hover:bg-[#F59E0B] text-white font-bold text-sm uppercase tracking-wide flex-shrink-0 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isOutOfStock ? 'Out of Stock' : 'Buy Now'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProductDetailPage;
