import { useNavigate } from 'react-router-dom';
import { fullUrl } from '../lib/utils';

const SimpleProductCard = ({ product, onClick }) => {
  const navigate = useNavigate();

  const imageUrl = product.image_url?.startsWith('http')
    ? product.image_url
    : fullUrl(product.image_url);

  return (
    <div
      className="bg-white rounded-xl overflow-hidden border border-[#eadcc8] shadow-sm hover:shadow-md transition-all duration-300 hover:-translate-y-1 group cursor-pointer h-full flex flex-col"
      onClick={onClick}
    >
      {/* Image Container */}
      <div className="aspect-square overflow-hidden relative bg-gray-50">
        <img
          src={imageUrl || 'https://images.unsplash.com/photo-1513885535751-8b9238bd345a?w=400&h=400&fit=crop'}
          alt={product.name || 'Gift product'}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
      </div>

      {/* Content */}
      <div className="p-3 flex flex-col flex-grow">
        <h3 className="font-bold text-sm text-[#111827] mb-0.5 group-hover:text-[#1766ab] transition-colors line-clamp-1">
          {product.name || 'Custom Gift Item'}
        </h3>
        <p className="text-[#6B7280] text-xs line-clamp-1 mb-2.5">
          {product.short_description || 'Personalized gifts crafted with care.'}
        </p>

        <div className="mt-auto flex items-center justify-between gap-2">
          <p className="font-bold text-sm text-[#1766ab] tabular-nums">
            ₹{Math.round(product.price).toLocaleString('en-IN')}
          </p>
          <button
            type="button"
            className="bg-[#1766ab] text-white px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap hover:bg-[#125088] transition-colors"
            onClick={(e) => {
              e.stopPropagation();
              onClick && onClick();
            }}
          >
            Customize
          </button>
        </div>
      </div>
    </div>
  );
};
 
export default SimpleProductCard;
