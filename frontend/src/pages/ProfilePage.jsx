import { useState, useEffect } from 'react';
import { fullUrl } from '../lib/utils';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { User, Mail, Lock, Save, ArrowLeft, ShoppingBag, Heart, Package, Trash2, Plus, Minus, MessageCircle, ChevronRight, Clock, CheckCircle, XCircle, Eye, Menu, X, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart, getCartItemKey } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { API_BASE_URL } from '../utils/api';
import PhoneInput from '../components/PhoneInput';
import OrdersListView from '../components/OrdersListView';

const ProfilePage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated, login } = useAuth();
  const { cart, removeFromCart, updateQuantity, getCartSubtotal } = useCart();
  const { wishlist, removeFromWishlist } = useWishlist();
  
  const [activeTab, setActiveTab] = useState('profile');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [designs, setDesigns] = useState({});

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });

  useEffect(() => {
    if (!isAuthenticated()) {
      navigate('/login', { state: { from: { pathname: '/profile' } } });
      return;
    }
    
    // Set initial tab from URL if present
    const params = new URLSearchParams(location.search);
    const tabParam = params.get('tab');
    if (tabParam && ['profile', 'orders', 'cart', 'wishlist'].includes(tabParam)) {
      setActiveTab(tabParam);
    }

    if (user) {
      setFormData(prev => ({
        ...prev,
        name: user.name || '',
        email: user.email || '',
        phone: user.phone || ''
      }));
    }

    if (activeTab === 'orders') {
      fetchOrders();
    }
  }, [user, location.search, activeTab]);

  const fetchOrders = async () => {
    try {
      setOrdersLoading(true);
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/orders/my-orders`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        const data = await response.json();
        const fetchedOrders = data.orders || [];
        setOrders(fetchedOrders);
        
        // Fetch designs for customized items
        fetchedOrders.forEach(order => {
          order.items?.forEach(async (item) => {
            if (item.customization) {
              try {
                const itemId = item._id || item.id;
                if (!itemId) return;
                const designRes = await fetch(`${API_BASE_URL}/api/designs/order-item/${itemId}`, {
                  headers: { 'Authorization': `Bearer ${token}` }
                });
                if (designRes.ok) {
                  const designData = await designRes.json();
                  if (designData.design?.admin_designed_image) {
                    setDesigns(prev => ({ ...prev, [itemId]: designData.design }));
                  }
                }
              } catch (e) {
                console.error("Failed to fetch design:", e);
              }
            }
          });
        });
      }
    } catch (error) {
      console.error('Failed to fetch orders:', error);
    } finally {
      setOrdersLoading(false);
    }
  };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    if (message.text) setMessage({ type: '', text: '' });
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/auth/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ name: formData.name, phone: formData.phone })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to update profile');
      login({ ...user, name: data.user.name, fullName: data.user.name, phone: data.user.phone });
      setMessage({ type: 'success', text: 'Profile updated successfully!' });
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  };

  const tabs = [
    { id: 'profile', label: 'Edit Profile', icon: User },
    { id: 'orders', label: 'My Orders', icon: Package },
    { id: 'cart', label: 'Cart', icon: ShoppingBag, count: cart.length },
    { id: 'wishlist', label: 'Favorites', icon: Heart, count: wishlist.length },
  ];

  const subtotal = getCartSubtotal();

  return (
    <div className="min-h-screen bg-gray-50/50 pt-4 pb-24">
      <div className="container-custom">
        {/* Compact Top Bar (Menu toggle + Cart total when on Cart tab) */}
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            {/* Mobile sidebar toggle */}
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open profile menu"
              className="lg:hidden inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 shadow-sm text-xs font-bold uppercase tracking-wider"
            >
              <Menu className="w-4 h-4" />
              <span>Menu</span>
            </button>

            {/* Desktop sidebar reopen toggle when collapsed */}
            {!desktopSidebarOpen && (
              <button
                type="button"
                onClick={() => setDesktopSidebarOpen(true)}
                aria-label="Open sidebar"
                className="hidden lg:inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 shadow-sm text-xs font-bold uppercase tracking-wider"
              >
                <PanelLeftOpen className="w-4 h-4" />
                <span>Menu</span>
              </button>
            )}
          </div>
          {activeTab === 'cart' && (
            <div className="bg-white px-6 py-2.5 rounded-full shadow-sm border border-gray-100 text-right">
              <p className="text-[10px] font-body font-bold text-gray-400 uppercase tracking-widest">Total Cost</p>
              <p className="font-display font-bold text-xl text-[var(--color-primary)]">₹{subtotal.toLocaleString()}</p>
            </div>
          )}
        </div>

        {/* Mobile Slide-Over Sidebar Drawer */}
        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div
              className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
              onClick={() => setMobileSidebarOpen(false)}
            />
            <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-2xl p-5 flex flex-col z-10">
              <div className="flex items-center justify-between pb-4 mb-4 border-b border-gray-100">
                <span className="text-sm font-bold uppercase tracking-wider text-gray-900">
                  Account Menu
                </span>
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(false)}
                  aria-label="Close profile menu"
                  className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav aria-label="Mobile profile navigation" className="flex flex-col gap-1.5">
                {tabs.map(tab => {
                  const isSelected = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.id);
                        setMobileSidebarOpen(false);
                        navigate(`/profile?tab=${tab.id}`, { replace: true });
                      }}
                      className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-xs font-body font-bold tracking-wider uppercase transition-all ${
                        isSelected
                          ? 'bg-[#EFF6FF] text-[#1766ab]'
                          : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <tab.icon className="w-4 h-4" />
                        <span>{tab.label}</span>
                      </span>
                      {tab.count > 0 && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] ${
                            isSelected ? 'bg-[#1766ab] text-white' : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {tab.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </aside>
          </div>
        )}

        {/* Sidebar + Content Layout */}
        <div className={`grid grid-cols-1 gap-6 lg:gap-8 items-start ${desktopSidebarOpen ? 'lg:grid-cols-[260px_1fr]' : 'lg:grid-cols-1'}`}>
          {/* Desktop Collapsible Vertical Sidebar */}
          {desktopSidebarOpen && (
            <aside className="hidden lg:block bg-white rounded-2xl border border-gray-100 shadow-sm p-3 lg:sticky lg:top-24">
              <div className="flex items-center justify-between px-3 py-2 mb-2 border-b border-gray-100">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                  Account Menu
                </span>
                <button
                  type="button"
                  onClick={() => setDesktopSidebarOpen(false)}
                  aria-label="Collapse sidebar"
                  title="Collapse sidebar"
                  className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
              </div>
              <nav aria-label="Profile navigation" className="flex flex-col gap-1">
                {tabs.map(tab => {
                  const isSelected = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.id);
                        navigate(`/profile?tab=${tab.id}`, { replace: true });
                      }}
                      className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-xs font-body font-bold tracking-wider uppercase transition-all ${
                        isSelected
                          ? 'bg-[#EFF6FF] text-[#1766ab]'
                          : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <tab.icon className="w-4 h-4" />
                        <span>{tab.label}</span>
                      </span>
                      {tab.count > 0 && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] ${
                            isSelected
                              ? 'bg-[#1766ab] text-white'
                              : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {tab.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </aside>
          )}

          {/* Tab Content */}
          <div className="animate-fade-in min-w-0">
          {activeTab === 'profile' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
              {/* Edit Profile Logic (Same as before but integrated) */}
              <div className="bg-white rounded-[40px] shadow-sm border border-gray-100 p-8 md:p-12">
                <div className="flex items-center gap-4 mb-10">
                  <div className="w-12 h-12 bg-gray-50 rounded-2xl flex items-center justify-center text-gray-900">
                    <User className="w-6 h-6" />
                  </div>
                  <h2 className="text-3xl font-display font-bold text-gray-900">Information</h2>
                </div>
                <form onSubmit={handleUpdateProfile} className="space-y-8">
                  <div className="space-y-6">
                    <div>
                      <label className="block text-[10px] font-body font-bold text-gray-400 uppercase tracking-widest mb-3">Email Address</label>
                      <input type="email" value={formData.email} disabled className="w-full px-6 py-4 bg-gray-50 border-none rounded-2xl text-gray-400 font-body text-sm cursor-not-allowed" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-body font-bold text-gray-400 uppercase tracking-widest mb-3">Full Name</label>
                      <input type="text" name="name" value={formData.name} onChange={handleChange} required className="w-full px-6 py-4 bg-gray-50 border-none rounded-2xl text-gray-900 font-body text-sm focus:ring-2 focus:ring-purple-100 transition-all outline-none" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-body font-bold text-gray-400 uppercase tracking-widest mb-3">Phone Number</label>
                      <PhoneInput name="phone" value={formData.phone} onChange={handleChange} />
                    </div>
                  </div>
                  <button type="submit" disabled={loading} className="w-full py-5 bg-gray-900 text-white rounded-2xl font-body font-bold text-sm uppercase tracking-widest hover:bg-[var(--color-primary)] transition-all active:scale-95">
                    {loading ? 'Saving...' : 'Save Profile Changes'}
                  </button>
                </form>
              </div>
              <div className="bg-white rounded-[40px] shadow-sm border border-gray-100 p-8 md:p-12">
                <div className="flex items-center gap-4 mb-10">
                  <div className="w-12 h-12 bg-gray-50 rounded-2xl flex items-center justify-center text-gray-900">
                    <Lock className="w-6 h-6" />
                  </div>
                  <h2 className="text-3xl font-display font-bold text-gray-900">Security</h2>
                </div>
                <p className="text-sm text-gray-400 font-body leading-relaxed mb-8">
                  Update your studio credentials to keep your curated sessions and selections secure.
                </p>
                <button className="w-full py-5 bg-white border border-gray-100 text-gray-900 rounded-2xl font-body font-bold text-sm uppercase tracking-widest hover:bg-gray-50 transition-all">
                  Change Access Password
                </button>
              </div>
            </div>
          )}

          {activeTab === 'orders' && (
            <OrdersListView orders={orders} loading={ordersLoading} />
          )}

          {activeTab === 'cart' && (
            <div className="grid grid-cols-1 lg:grid-cols-[1fr,380px] gap-12">
              {cart.length === 0 ? (
                <div className="lg:col-span-2 bg-white rounded-[40px] p-20 text-center border border-gray-100">
                  <ShoppingBag className="w-16 h-16 text-gray-200 mx-auto mb-6" />
                  <h3 className="text-2xl font-display font-bold text-gray-900 mb-2">Your Selection is Empty</h3>
                  <p className="text-gray-400 font-body mb-8">Begin your curation journey in our studio shop.</p>
                  <Link to="/shop" className="btn-primary inline-block">Start Shopping</Link>
                </div>
              ) : (
                <>
                  <div className="space-y-6">
                    <div className="bg-white rounded-[40px] shadow-sm border border-gray-100 p-8 md:p-12">
                      {cart.map((item, idx) => (
                        <div key={getCartItemKey(item)} className={`flex gap-8 pb-10 mb-10 ${idx !== cart.length - 1 ? 'border-b border-gray-50' : ''}`}>
                          <img src={item.image} className="w-32 h-32 rounded-3xl object-cover bg-gray-50" alt={item.name} />
                          <div className="flex-1 flex flex-col justify-between">
                            <div className="flex justify-between">
                              <div>
                                <h4 className="text-xl font-display font-bold text-gray-900 mb-2">{item.name}</h4>
                                <p className="text-xs text-gray-400 font-body">Custom Handmade Gift</p>
                              </div>
                              <span className="text-xl font-display font-bold text-gray-900">₹{((Number(item.finalPrice ?? item.price) || 0) * (Number(item.quantity) || 1)).toLocaleString()}</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <div className="flex items-center bg-gray-50 rounded-full px-4 py-1.5 gap-4">
                                <button onClick={() => updateQuantity(item, Math.max(1, (item.quantity || 1) - 1))}><Minus className="w-3 h-3 text-gray-400" /></button>
                                <span className="font-body font-bold text-sm text-gray-900">{item.quantity || 1}</span>
                                <button onClick={() => updateQuantity(item, (item.quantity || 1) + 1)}><Plus className="w-3 h-3 text-gray-400" /></button>
                              </div>
                              <button onClick={() => removeFromCart(item)} className="text-gray-300 hover:text-red-500 transition-colors"><Trash2 className="w-4 h-4" /></button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="bg-white rounded-[40px] border border-gray-100 p-10 h-fit sticky top-32">
                    <h3 className="text-2xl font-display font-bold text-gray-900 mb-8">Summary</h3>
                    <div className="mb-8">
                      <div className="flex justify-between text-sm font-body text-gray-500"><span>Total Price</span><span className="text-gray-900 font-bold">₹{subtotal}</span></div>
                    </div>
                    <button onClick={() => navigate('/payment')} className="w-full py-5 bg-[var(--color-primary)] text-white rounded-2xl font-body font-bold text-sm uppercase tracking-widest hover:shadow-xl transition-all">Proceed to Checkout</button>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'wishlist' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {wishlist.length === 0 ? (
                <div className="col-span-full bg-white rounded-[40px] p-20 text-center border border-gray-100">
                  <Heart className="w-16 h-16 text-gray-200 mx-auto mb-6" />
                  <h3 className="text-2xl font-display font-bold text-gray-900 mb-2">No Favorites Yet</h3>
                  <p className="text-gray-400 font-body mb-8">Save items you love to curate your dream collection.</p>
                  <Link to="/shop" className="btn-primary inline-block">Explore Shop</Link>
                </div>
              ) : (
                wishlist.map(item => (
                  <div key={item.id} className="bg-white rounded-[35px] border border-gray-100 p-6 hover:shadow-xl transition-all group">
                    <div className="relative aspect-square rounded-[25px] overflow-hidden mb-6 bg-gray-50">
                      <img src={item.image_url || item.image} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" alt={item.name} />
                      <button onClick={() => removeFromWishlist(item.id)} className="absolute top-4 right-4 w-10 h-10 bg-white rounded-full flex items-center justify-center text-red-500 shadow-md">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <h4 className="text-xl font-display font-bold text-gray-900 mb-1">{item.name}</h4>
                    <p className="text-lg font-display font-bold text-[var(--color-primary)] mb-6">₹{item.price}</p>
                    <button onClick={() => navigate(`/product/${item.id}`)} className="w-full py-4 bg-gray-900 text-white rounded-2xl font-body font-bold text-xs uppercase tracking-widest hover:bg-[var(--color-primary)] transition-all">View & Personalize</button>
                  </div>
                ))
              )}
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProfilePage;


