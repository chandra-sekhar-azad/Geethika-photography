import { useState, useEffect } from 'react';
import { fullUrl } from '../lib/utils';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Package,
  MapPin,
  CreditCard,
  Clock,
  CheckCircle,
  Star,
  Copy,
  Check,
  ChevronDown,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL } from '../utils/api';

const ProductReviewForm = ({ productId, productName }) => {
  const [status, setStatus] = useState('loading');
  const [existingReview, setExistingReview] = useState(null);
  const [form, setForm] = useState({ rating: 0, title: '', comment: '' });
  const [hover, setHover] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!productId) return;
    const token = localStorage.getItem('token');
    if (!token) {
      setStatus('can');
      return;
    }

    fetch(`${API_BASE_URL}/api/products/${productId}/reviews`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((data) => {
        try {
          const payload = JSON.parse(atob(token.split('.')[1]));
          const userId = payload.id || payload._id;
          const mine = (data.reviews || []).find(
            (r) => r.user_id === userId || r.user_id?.toString() === userId?.toString()
          );
          if (mine) {
            setExistingReview(mine);
            setStatus('done');
          } else {
            setStatus('can');
          }
        } catch {
          setStatus('can');
        }
      })
      .catch(() => setStatus('can'));
  }, [productId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.rating === 0) {
      alert('Please select a star rating.');
      return;
    }
    setSubmitting(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_BASE_URL}/api/products/${productId}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (res.ok) {
        setExistingReview(data.review);
        setStatus('done');
        setOpen(false);
      } else {
        alert(data.error || 'Failed to submit review');
      }
    } catch {
      alert('Failed to submit review');
    } finally {
      setSubmitting(false);
    }
  };

  if (status === 'loading') return <div className="mt-2 h-4 w-28 bg-gray-100 rounded animate-pulse" />;

  if (status === 'done') {
    return (
      <div className="mt-3 flex items-center gap-2 text-xs text-green-600 font-semibold">
        <CheckCircle className="w-4 h-4" />
        <span>You reviewed this product</span>
        <div className="flex ml-1">
          {[1, 2, 3, 4, 5].map((s) => (
            <Star
              key={s}
              className={`w-3 h-3 ${
                s <= (existingReview?.rating || 0) ? 'fill-[#F7D060] text-[#F7D060]' : 'text-gray-200'
              }`}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mt-3">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center gap-1.5 text-xs font-semibold text-[#1766ab] border border-[#1766ab]/30 bg-[#EFF6FF] hover:bg-blue-100 px-3 py-1.5 rounded-full transition-colors"
        >
          <Star className="w-3.5 h-3.5" />
          Write a Review
        </button>
      ) : (
        <div className="mt-2 border border-gray-200 rounded-xl p-4 bg-gray-50">
          <p className="text-xs font-bold text-gray-700 mb-3">Review: {productName}</p>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  type="button"
                  onMouseEnter={() => setHover(s)}
                  onMouseLeave={() => setHover(0)}
                  onClick={() => setForm((f) => ({ ...f, rating: s }))}
                >
                  <Star
                    className={`w-6 h-6 transition-colors ${
                      s <= (hover || form.rating) ? 'fill-[#F7D060] text-[#F7D060]' : 'text-gray-300'
                    }`}
                  />
                </button>
              ))}
            </div>
            <input
              type="text"
              placeholder="Title (optional)"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full text-sm px-3 py-2 border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1766ab]/30"
            />
            <textarea
              required
              placeholder="Share your experience..."
              value={form.comment}
              onChange={(e) => setForm((f) => ({ ...f, comment: e.target.value }))}
              rows={3}
              className="w-full text-sm px-3 py-2 border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1766ab]/30 resize-none"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-1.5 bg-[#1766ab] text-white text-xs font-bold rounded-lg hover:bg-[#125088] transition-colors disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Review'}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-4 py-1.5 border border-gray-200 text-gray-600 text-xs font-bold rounded-lg hover:bg-gray-100 transition-colors"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

const formatDisplayDate = (val) => {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
};

const resolveImg = (url) => {
  if (!url) return '/images/image.png';
  return url.startsWith('http') ? url : fullUrl(url);
};

const OrderDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [designs, setDesigns] = useState({});
  const [feedbackText, setFeedbackText] = useState({});
  const [submittingAction, setSubmittingAction] = useState(null);
  const [suggestedProducts, setSuggestedProducts] = useState([]);

  // Accordions & UI state
  const [copied, setCopied] = useState(false);
  const [showTimeline, setShowTimeline] = useState(false);
  const [showDelivery, setShowDelivery] = useState(false);
  const [showPrice, setShowPrice] = useState(false);

  const getCustomizationText = (item) => {
    const customization = item.customization || {};
    if (customization.text) return customization.text;
    if (customization.message) return customization.message;
    const textInputValues =
      customization.textInputs && typeof customization.textInputs === 'object'
        ? Object.values(customization.textInputs).filter(Boolean)
        : [];
    return textInputValues[0] || '';
  };

  const handleApproveDesign = async (itemId) => {
    try {
      setSubmittingAction(itemId);
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_BASE_URL}/api/designs/approve/${itemId}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setDesigns((prev) => ({ ...prev, [itemId]: data.design }));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleRequestRevision = async (itemId) => {
    try {
      setSubmittingAction(itemId);
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_BASE_URL}/api/designs/request-revision/${itemId}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ feedback: feedbackText[itemId] || '' }),
      });
      if (res.ok) {
        const data = await res.json();
        setDesigns((prev) => ({ ...prev, [itemId]: data.design }));
        setFeedbackText((prev) => ({ ...prev, [itemId]: '' }));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmittingAction(null);
    }
  };

  useEffect(() => {
    if (!isAuthenticated()) {
      navigate('/login', { state: { from: { pathname: `/order/${id}` } } });
      return;
    }

    const fetchOrderDetails = async () => {
      try {
        setLoading(true);
        const token = localStorage.getItem('token');
        const response = await fetch(`${API_BASE_URL}/api/orders/${id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) throw new Error('Failed to fetch order details');
        const data = await response.json();
        setOrder(data);
      } catch (error) {
        console.error('Failed to fetch order details:', error);
        setOrder(null);
      } finally {
        setLoading(false);
      }
    };

    fetchOrderDetails();

    fetch(`${API_BASE_URL}/api/products?limit=4`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.products) setSuggestedProducts(data.products);
      })
      .catch(() => {});
  }, [id, isAuthenticated, navigate]);

  useEffect(() => {
    if (!order?.items) return;
    order.items.forEach(async (item) => {
      try {
        const token = localStorage.getItem('token');
        const itemId = item._id || item.id;
        if (!itemId) return;
        const response = await fetch(`${API_BASE_URL}/api/designs/order-item/${itemId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (response.ok) {
          const data = await response.json();
          if (data.design) {
            setDesigns((prev) => ({ ...prev, [itemId]: data.design }));
          }
        }
      } catch (error) {
        console.error('Failed to fetch design for item:', error);
      }
    });
  }, [order]);

  const getStatusSteps = () => {
    const currentStatus = (order?.order_status || order?.status || 'pending').toLowerCase();
    const statuses = ['pending', 'confirmed', 'processing', 'shipped', 'delivered'];
    const currentIndex = statuses.indexOf(currentStatus) !== -1 ? statuses.indexOf(currentStatus) : 0;

    return [
      { label: 'Ordered', done: true },
      { label: 'Confirmed', done: currentIndex >= 1 },
      { label: 'Processing', done: currentIndex >= 2 },
      { label: 'Shipped', done: currentIndex >= 3 },
      { label: 'Delivered', done: currentIndex >= 4 || currentStatus === 'completed' },
    ];
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="w-10 h-10 border-4 border-gray-100 border-t-[#1766ab] rounded-full animate-spin" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white px-4">
        <div className="text-center">
          <Package className="w-16 h-16 mx-auto text-gray-300 mb-3" />
          <h2 className="text-xl font-bold mb-2">Order Not Found</h2>
          <p className="text-sm text-gray-500 mb-5">The order you&apos;re looking for doesn&apos;t exist.</p>
          <button
            onClick={() => navigate('/my-orders')}
            className="px-6 py-2.5 rounded-full bg-[#1766ab] text-white text-sm font-semibold"
          >
            Back to My Orders
          </button>
        </div>
      </div>
    );
  }

  const orderStatus = (order.order_status || order.status || 'pending').toLowerCase();
  const isDelivered = ['delivered', 'completed'].includes(orderStatus);
  const isCancelled = orderStatus === 'cancelled';
  const orderNumber = order.order_number || order.id || order._id;
  const firstItem = order.items?.[0];
  const extraCount = (order.items?.length || 0) - 1;

  const statusHeadline = (() => {
    if (isDelivered) {
      return `Delivered, ${formatDisplayDate(order.updatedAt || order.createdAt || order.created_at)}`;
    }
    if (isCancelled) {
      return `Cancelled, ${formatDisplayDate(order.updatedAt || order.createdAt || order.created_at)}`;
    }
    if (order.expected_delivery_date) {
      return `Expected by ${formatDisplayDate(order.expected_delivery_date)}`;
    }
    return `${orderStatus.charAt(0).toUpperCase() + orderStatus.slice(1)}, ${formatDisplayDate(
      order.createdAt || order.created_at
    )}`;
  })();

  const recipientName = order.shipping_info?.name || order.customer_name || 'Customer';
  const paymentLabel =
    order.payment_method === 'razorpay' ? 'Online (Razorpay)' : (order.payment_method || 'Online').toUpperCase();

  const handleCopyOrderNumber = () => {
    navigator.clipboard?.writeText(String(orderNumber));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleHelpClick = () => {
    const msg = `Hi! I need help with my order #${orderNumber}.`;
    window.open(`https://wa.me/919492686421?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      {/* Sticky Top Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-20">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Go back"
              className="p-1.5 -ml-1.5 rounded-full text-gray-800 hover:bg-gray-100"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-bold text-gray-900">Order Details</h1>
          </div>
          <button
            type="button"
            onClick={handleHelpClick}
            className="px-4 py-1.5 rounded-xl border border-gray-300 bg-white text-sm font-semibold text-gray-800 hover:bg-gray-50"
          >
            Help
          </button>
        </div>
      </div>

      <div className="max-w-3xl mx-auto bg-white">
        {/* Top Product Summary + Order # + Status Pill */}
        <div className="px-4 pt-4 pb-5 border-b border-gray-100 space-y-4">
          {firstItem && (
            <div className="flex items-center gap-3.5">
              <img
                src={resolveImg(firstItem.product_image || firstItem.product_image_url || firstItem.image_url)}
                alt={firstItem.product_name}
                className="w-14 h-14 rounded-lg object-cover bg-gray-100 flex-shrink-0 border border-gray-100"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm sm:text-base font-medium text-gray-900 truncate">
                  {firstItem.product_name}
                  {extraCount > 0 ? ` (+${extraCount} more)` : ''}
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {firstItem.size ? `Size: ${firstItem.size} · ` : ''}
                  Qty: {firstItem.quantity}
                </p>
              </div>
            </div>
          )}

          {/* Order # with copy button */}
          <div className="flex items-center gap-2 text-xs text-gray-500">
            <span>Order #{orderNumber}</span>
            <button
              type="button"
              onClick={handleCopyOrderNumber}
              aria-label="Copy order number"
              className="text-[#1766ab] hover:text-[#125088]"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Expandable Status Pill */}
          <div className="border border-gray-200 rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowTimeline((v) => !v)}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left bg-white hover:bg-gray-50/70"
            >
              <div className="flex items-center gap-2.5">
                {isDelivered ? (
                  <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0" />
                ) : isCancelled ? (
                  <XCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
                ) : (
                  <Clock className="w-5 h-5 text-[#1766ab] flex-shrink-0" />
                )}
                <span
                  className={`text-sm sm:text-base font-bold ${
                    isDelivered ? 'text-green-700' : isCancelled ? 'text-red-600' : 'text-gray-900'
                  }`}
                >
                  {statusHeadline}
                </span>
              </div>
              <ChevronDown
                className={`w-5 h-5 text-gray-500 transition-transform ${showTimeline ? 'rotate-180' : ''}`}
              />
            </button>

            {showTimeline && !isCancelled && (
              <div className="px-4 pb-4 pt-2 border-t border-gray-100 bg-gray-50/60">
                <div className="flex items-center justify-between gap-1">
                  {getStatusSteps().map((step, idx) => (
                    <div key={idx} className="flex-1 flex flex-col items-center text-center">
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                          step.done ? 'bg-green-600 text-white' : 'bg-gray-200 text-gray-500'
                        }`}
                      >
                        {step.done ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                      </div>
                      <span className="text-[11px] font-medium text-gray-700 mt-1">{step.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Geethika's Promise */}
        <div className="px-4 py-5 border-b border-gray-100">
          <h2 className="text-base font-bold text-gray-900 mb-3">Geethika&apos;s promise</h2>
          <div className="border border-gray-200 rounded-2xl p-4 flex items-center gap-3.5 bg-white">
            <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] flex items-center justify-center flex-shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#1766ab]" />
            </div>
            <p className="text-sm font-medium text-gray-800">
              Studio quality checked · Easy replacement within 48 hrs of delivery
            </p>
          </div>
        </div>

        {/* Order Items + Customizations + Design Approval + Product Review */}
        <div className="px-4 py-5 border-b border-gray-100 space-y-4">
          <h2 className="text-base font-bold text-gray-900">
            Items ({order.items?.length || 0})
          </h2>
          <div className="space-y-4">
            {order.items?.map((item, idx) => {
              const itemId = item._id || item.id;
              const design = designs[itemId];
              const productId = item.product_id
                ? typeof item.product_id === 'object'
                  ? item.product_id.$oid || item.product_id.toString()
                  : item.product_id
                : null;
              const customText = getCustomizationText(item);
              const uploadedImages =
                item.customization?.images?.length > 0
                  ? item.customization.images
                  : item.customization?.image
                    ? [item.customization.image]
                    : [];

              return (
                <div key={itemId || idx} className="border border-gray-200 rounded-2xl p-4 space-y-3">
                  <div className="flex gap-3.5">
                    <img
                      src={resolveImg(item.product_image || item.product_image_url || item.image_url)}
                      alt={item.product_name}
                      className="w-16 h-16 rounded-lg object-cover bg-gray-100 flex-shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-gray-900">{item.product_name}</p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {item.size ? `Size: ${item.size} · ` : ''}
                        Qty: {item.quantity} · ₹{Number(item.price || 0).toLocaleString('en-IN')}
                      </p>
                      {customText && (
                        <p className="text-xs text-[#1766ab] mt-1">Note: &ldquo;{customText}&rdquo;</p>
                      )}
                    </div>
                  </div>

                  {uploadedImages.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {uploadedImages.map((imgUrl, i) => (
                        <img
                          key={i}
                          src={resolveImg(imgUrl)}
                          alt={`Uploaded ${i + 1}`}
                          className="w-14 h-14 rounded-lg object-cover border border-gray-200"
                        />
                      ))}
                    </div>
                  )}

                  {design && (
                    <div className="bg-[#EFF6FF] border border-blue-200 rounded-xl p-3 space-y-2.5">
                      <p className="text-xs font-bold text-[#1766ab]">
                        Custom Design Preview ({design.status})
                      </p>
                      {design.admin_designed_image && (
                        <img
                          src={resolveImg(design.admin_designed_image)}
                          alt="Studio Design Preview"
                          className="w-full max-w-xs rounded-lg border border-blue-200"
                        />
                      )}
                      {design.status === 'pending_approval' && (
                        <div className="space-y-2">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={submittingAction === itemId}
                              onClick={() => handleApproveDesign(itemId)}
                              className="px-4 py-1.5 rounded-lg bg-green-600 text-white text-xs font-bold hover:bg-green-700 disabled:opacity-50"
                            >
                              Approve Design
                            </button>
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              placeholder="Need changes? Write feedback..."
                              value={feedbackText[itemId] || ''}
                              onChange={(e) =>
                                setFeedbackText((prev) => ({ ...prev, [itemId]: e.target.value }))
                              }
                              className="flex-1 text-xs px-3 py-1.5 rounded-lg border border-gray-300 bg-white"
                            />
                            <button
                              type="button"
                              disabled={submittingAction === itemId}
                              onClick={() => handleRequestRevision(itemId)}
                              className="px-3 py-1.5 rounded-lg bg-gray-900 text-white text-xs font-semibold hover:bg-gray-800 disabled:opacity-50"
                            >
                              Request Revision
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {isDelivered && productId && (
                    <ProductReviewForm productId={productId} productName={item.product_name} />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Delivery Details Accordion */}
        <div className="px-4 py-4 border-b border-gray-100">
          <button
            type="button"
            onClick={() => setShowDelivery((v) => !v)}
            className="w-full flex items-center justify-between gap-3 text-left"
          >
            <div>
              <h3 className="text-base font-bold text-gray-900">Delivery details</h3>
              <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                {isDelivered ? 'Delivered to' : 'Shipping to'} {recipientName}
              </p>
            </div>
            <span className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
              <ChevronDown
                className={`w-4 h-4 text-gray-700 transition-transform ${showDelivery ? 'rotate-180' : ''}`}
              />
            </span>
          </button>

          {showDelivery && (
            <div className="mt-3 pt-3 border-t border-gray-100 text-sm text-gray-700 space-y-1">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#1766ab] mt-0.5 flex-shrink-0" />
                <div>
                  {order.shipping_info ? (
                    <>
                      <p className="font-semibold">{order.shipping_info.name}</p>
                      <p>{order.shipping_info.address}</p>
                      <p>
                        {order.shipping_info.city}, {order.shipping_info.state} -{' '}
                        {order.shipping_info.pincode}
                      </p>
                      <p className="text-xs text-gray-500 mt-1">Phone: {order.shipping_info.phone}</p>
                    </>
                  ) : (
                    <>
                      <p className="font-semibold">{order.customer_name}</p>
                      <p>{order.shipping_address}</p>
                      <p className="text-xs text-gray-500 mt-1">Phone: {order.customer_phone}</p>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Price Details Accordion */}
        <div className="px-4 py-4 border-b border-gray-100">
          <button
            type="button"
            onClick={() => setShowPrice((v) => !v)}
            className="w-full flex items-center justify-between gap-3 text-left"
          >
            <div>
              <h3 className="text-base font-bold text-gray-900">Price details</h3>
              <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                Paid ₹{Number(order.total || 0).toLocaleString('en-IN')} by {paymentLabel}
              </p>
            </div>
            <span className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
              <ChevronDown
                className={`w-4 h-4 text-gray-700 transition-transform ${showPrice ? 'rotate-180' : ''}`}
              />
            </span>
          </button>

          {showPrice && (
            <div className="mt-3 pt-3 border-t border-gray-100 text-sm space-y-2">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal</span>
                <span>₹{Number(order.subtotal || order.total || 0).toLocaleString('en-IN')}</span>
              </div>
              {Number(order.shipping_cost || 0) > 0 && (
                <div className="flex justify-between text-gray-600">
                  <span>Shipping</span>
                  <span>₹{Number(order.shipping_cost).toLocaleString('en-IN')}</span>
                </div>
              )}
              {Number(order.service_charge || 0) > 0 && (
                <div className="flex justify-between text-gray-600">
                  <span>Service Charge</span>
                  <span>₹{Number(order.service_charge).toLocaleString('en-IN')}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-gray-900 pt-2 border-t border-gray-100">
                <span className="flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-[#1766ab]" />
                  Total Paid
                </span>
                <span>₹{Number(order.total || 0).toLocaleString('en-IN')}</span>
              </div>
            </div>
          )}
        </div>

        {/* Products For You */}
        {suggestedProducts.length > 0 && (
          <div className="px-4 py-5">
            <h3 className="text-base font-bold text-gray-900 mb-3">Products For You</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {suggestedProducts.map((p) => (
                <Link
                  key={p.id}
                  to={`/product/${p.id}`}
                  className="border border-gray-200 rounded-xl overflow-hidden bg-white hover:shadow-sm transition-shadow"
                >
                  <img
                    src={resolveImg(p.image_url)}
                    alt={p.name}
                    className="w-full aspect-square object-cover bg-gray-50"
                  />
                  <div className="p-2.5">
                    <p className="text-xs font-semibold text-gray-900 truncate">{p.name}</p>
                    <p className="text-xs font-bold text-[#1766ab] mt-0.5">
                      ₹{Number(p.price || 0).toLocaleString('en-IN')}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default OrderDetailPage;
