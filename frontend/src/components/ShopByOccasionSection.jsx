import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { fullUrl } from '../lib/utils';
import { API_BASE_URL } from '../utils/api';

const ShopByOccasionSection = () => {
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  const fallbackCategories = [
    { id: 1, name: 'Birthday', slug: 'birthday', image: 'https://images.unsplash.com/photo-1530103862676-fa390d4073b0?w=200&h=200&fit=crop' },
    { id: 2, name: 'Anniversary', slug: 'anniversary', image: 'https://images.unsplash.com/photo-1515934751635-c81c6bc9a2d8?w=200&h=200&fit=crop' },
    { id: 3, name: 'Friendship', slug: 'friendship', image: 'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=200&h=200&fit=crop' },
    { id: 4, name: 'Family', slug: 'family', image: 'https://images.unsplash.com/photo-1511895426328-dc8714191300?w=200&h=200&fit=crop' },
    { id: 5, name: 'Special Day', slug: 'special-day', image: 'https://images.unsplash.com/photo-1513151233558-d860c5398176?w=200&h=200&fit=crop' },
  ];

  useEffect(() => {
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/categories`);
      if (response.ok) {
        const data = await response.json();
        const allCats = data.categories || [];
        
        // Filter occasions and sort by order
        let occasions = allCats
          .filter(c => c.is_occasion)
          .sort((a, b) => (a.occasion_order || 0) - (b.occasion_order || 0));
        
        // If no occasions marked, fallback to first 5 categories or fallback list
        if (occasions.length === 0) {
          occasions = allCats.length > 0 ? allCats.slice(0, 5) : fallbackCategories;
        }
        
        setCategories(occasions);
      } else {
        setCategories(fallbackCategories);
      }
    } catch (error) {
      console.error('Failed to fetch categories:', error);
      setCategories(fallbackCategories);
    } finally {
      setLoading(false);
    }
  };

  const handleCategoryClick = (categorySlug) => {
    navigate(`/shop/${categorySlug}`);
  };

  return (
    <section className="py-2">
      <div className="bg-[#FAF0E4] rounded-2xl p-5 sm:p-7">
        {/* Section Title */}
        <div className="text-center mb-6">
          <h2 className="!text-[clamp(18px,4.8vw,30px)] font-extrabold uppercase tracking-tight text-[#1f2937] whitespace-nowrap">
            What would you like to make?
          </h2>
        </div>

        {/* 6-Column Square Rounded Category Cards (PrintShoppy style) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
          {categories.map((category) => (
            <button
              key={category.id}
              onClick={() => handleCategoryClick(category.slug || category.id)}
              className="group flex flex-col items-center text-center transition-transform duration-300 hover:-translate-y-1"
            >
              {/* Square Rounded Image Container */}
              <div className="w-full aspect-square rounded-xl overflow-hidden bg-white shadow-sm border border-[#eadcc8] group-hover:shadow-md transition-shadow">
                <img
                  src={
                    category.image_url
                      ? (category.image_url.startsWith('http') ? category.image_url : fullUrl(category.image_url))
                      : (category.image || `https://via.placeholder.com/300`)
                  }
                  alt={category.name}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
              {/* Category Name + Starting Price */}
              <p className="mt-2.5 text-sm font-bold text-[#111827] group-hover:text-[#1766ab] transition-colors leading-snug">
                {category.name}
              </p>
              {category.starting_price !== null && category.starting_price !== undefined && category.starting_price !== '' && (
                <span className="mt-0.5 text-xs font-semibold text-[#1766ab]">
                  From ₹{Number(category.starting_price).toLocaleString('en-IN')}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};

export default ShopByOccasionSection;
