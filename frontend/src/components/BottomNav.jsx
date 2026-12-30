import { Link, useLocation } from 'react-router-dom';
import { Home, ShoppingCart, Store, User } from 'lucide-react';
import { useCart } from '../context/CartContext';

const BottomNav = () => {
  const location = useLocation();
  const { getCartCount } = useCart();

  if (location.pathname.startsWith('/admin')) {
    return null;
  }

  const cartCount = getCartCount();

  const items = [
    {
      label: 'Home',
      to: '/',
      icon: Home,
      active: location.pathname === '/' || location.pathname === '/view-website',
    },
    {
      label: 'Cart',
      to: '/cart',
      icon: ShoppingCart,
      badge: cartCount,
      active: location.pathname === '/cart',
    },
    {
      label: 'Shop',
      to: '/shop',
      icon: Store,
      active: location.pathname.startsWith('/shop') || location.pathname.startsWith('/product'),
    },
    {
      label: 'Profile',
      to: '/profile',
      icon: User,
      active:
        location.pathname === '/profile' ||
        location.pathname === '/my-orders' ||
        location.pathname.startsWith('/order/'),
    },
  ];

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-md border-t border-gray-200 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]"
    >
      <div className="grid grid-cols-4 h-16">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              to={item.to}
              className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                item.active
                  ? 'text-[var(--color-primary)]'
                  : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 ${item.active ? 'stroke-[2.4]' : ''}`} />
                {item.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center leading-none">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </div>
              <span>{item.label}</span>
              {item.active && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-[var(--color-primary)]" />
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
};

export default BottomNav;
