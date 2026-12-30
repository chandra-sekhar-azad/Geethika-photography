import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, SlidersHorizontal, ChevronRight, Package } from 'lucide-react';
import { fullUrl } from '../lib/utils';

const STATUS_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'processing', label: 'Processing' },
  { id: 'shipped', label: 'Shipped' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
];

const formatOrderDate = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
};

const getStatusHeadline = (order) => {
  const status = (order.order_status || order.status || 'pending').toLowerCase();
  const orderDate = formatOrderDate(order.createdAt || order.created_at);
  const deliveryDate = formatOrderDate(order.expected_delivery_date);

  if (status === 'delivered' || status === 'completed') {
    return `Delivered on ${formatOrderDate(order.updatedAt || order.createdAt || order.created_at)}`;
  }
  if (status === 'cancelled') {
    return `Cancelled on ${formatOrderDate(order.updatedAt || order.createdAt || order.created_at)}`;
  }
  if (deliveryDate) {
    return `Expected by ${deliveryDate}`;
  }
  if (status === 'shipped') {
    return `Shipped${orderDate ? ` · Ordered on ${orderDate}` : ''}`;
  }
  if (status === 'processing' || status === 'confirmed') {
    return `Confirmed on ${orderDate}`;
  }
  return `Ordered on ${orderDate}`;
};

const getItemImage = (item) => {
  const raw = item?.product_image || item?.product_image_url || item?.image_url;
  if (!raw) return '/images/image.png';
  return raw.startsWith('http') ? raw : fullUrl(raw);
};

const getItemSummary = (order) => {
  const items = order.items || [];
  if (items.length === 0) return `Order #${order.order_number || order.id || order._id}`;
  const firstTitle = items[0].product_name || 'Custom Gift';
  if (items.length === 1) return firstTitle;
  return `${firstTitle} (+${items.length - 1} more)`;
};

const OrdersListView = ({ orders = [], loading = false }) => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showFilters, setShowFilters] = useState(true);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      const status = (order.order_status || order.status || '').toLowerCase();
      if (statusFilter !== 'all') {
        if (statusFilter === 'processing') {
          if (!['pending', 'confirmed', 'processing'].includes(status)) return false;
        } else if (statusFilter === 'delivered') {
          if (!['delivered', 'completed'].includes(status)) return false;
        } else if (status !== statusFilter) {
          return false;
        }
      }

      if (!q) return true;
      const orderNum = String(order.order_number || order.id || order._id || '').toLowerCase();
      const itemNames = (order.items || []).map((i) => (i.product_name || '').toLowerCase()).join(' ');
      return orderNum.includes(q) || itemNames.includes(q) || status.includes(q);
    });
  }, [orders, searchQuery, statusFilter]);

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-gray-100 p-8 space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-20 bg-gray-100 rounded-lg animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Search + Filters Row */}
      <div className="flex items-center gap-3">
        <div className="flex-1 flex items-center gap-2.5 bg-white border border-gray-300 rounded-xl px-3.5 py-2.5 focus-within:border-[#1766ab]">
          <Search className="w-4 h-4 text-gray-500 flex-shrink-0" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search your orders..."
            className="w-full text-sm text-gray-900 placeholder-gray-400 bg-transparent border-none outline-none focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          className="inline-flex items-center gap-2 px-3 py-2.5 text-sm font-medium text-gray-700 hover:text-gray-900 flex-shrink-0"
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>Filters</span>
        </button>
      </div>

      {/* Filter Pills */}
      {showFilters && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-gray-900 text-white'
                    : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Orders List */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
          <Package className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-gray-900 mb-1">No orders found</h3>
          <p className="text-sm text-gray-500 mb-5">
            {orders.length === 0
              ? "You haven't placed any orders yet."
              : 'Try clearing your search or selecting a different filter.'}
          </p>
          {orders.length === 0 && (
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="px-6 py-2.5 rounded-full bg-[#1766ab] text-white text-sm font-semibold hover:bg-[#125088] transition-colors"
            >
              Start Shopping
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-200 overflow-hidden">
          {filteredOrders.map((order) => {
            const orderId = order.id || order._id;
            const firstItem = order.items?.[0];
            return (
              <button
                key={orderId}
                type="button"
                onClick={() => navigate(`/order/${orderId}`)}
                className="w-full flex items-center gap-4 px-4 py-4 text-left hover:bg-gray-50 transition-colors"
              >
                <img
                  src={getItemImage(firstItem)}
                  alt={firstItem?.product_name || 'Order item'}
                  className="w-16 h-16 rounded-lg object-cover bg-gray-100 flex-shrink-0 border border-gray-100"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm sm:text-base font-bold text-gray-900 truncate">
                    {getStatusHeadline(order)}
                  </p>
                  <p className="text-xs sm:text-sm text-gray-500 truncate mt-0.5">
                    {getItemSummary(order)}
                  </p>
                </div>
                <ChevronRight className="w-5 h-5 text-gray-400 flex-shrink-0" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default OrdersListView;
