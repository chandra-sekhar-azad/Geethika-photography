import { FaWhatsapp } from 'react-icons/fa';
import { useLocation } from 'react-router-dom';

const WhatsAppFloat = () => {
  const location = useLocation();
  const phoneNumber = '919492686421'; // WhatsApp Business Number
  const message = 'Hi! I want to book a photoshoot or order customized products.';

  // Don't render on admin pages
  if (location.pathname.startsWith('/admin')) {
    return null;
  }

  const openWhatsApp = (text) => {
    const url = `https://wa.me/${phoneNumber}?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-50 flex flex-col items-end gap-2">
      <button
        type="button"
        onClick={() => openWhatsApp('i have a personal requirement')}
        className="bg-white text-[#1766ab] border border-[#1766ab]/25 px-3.5 py-2 rounded-full text-xs font-semibold shadow-lg hover:bg-[#1766ab] hover:text-white transition-all duration-200 whitespace-nowrap"
      >
        Have a personal requirement?
      </button>

      <button
        type="button"
        onClick={() => openWhatsApp(message)}
        className="bg-green-500 text-white p-3.5 rounded-full shadow-xl hover:bg-green-600 transition-all duration-300 hover:scale-110 group animate-pulse-soft relative"
        aria-label="Chat on WhatsApp"
        style={{ boxShadow: '0 2px 10px rgba(34, 197, 94, 0.2)' }}
      >
        <FaWhatsapp className="w-6 h-6" />
        <span className="absolute right-full mr-3 top-1/2 -translate-y-1/2 bg-gray-900 text-white px-3 py-2 rounded-lg text-sm whitespace-nowrap opacity-0 group-hover:opacity-100 transition-all duration-300 shadow-lg pointer-events-none">
          Chat with us!
        </span>
      </button>
    </div>
  );
};

export default WhatsAppFloat;
