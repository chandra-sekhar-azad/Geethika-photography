import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import SimpleProductCard from './SimpleProductCard';
import { API_BASE_URL } from '../utils/api';

const FADE_MS = 200;

const TrendingSection = () => {
  const navigate = useNavigate();
  const [allTrending, setAllTrending] = useState([]); // all trending products (valentine=true)
  const [products, setProducts] = useState([]);        // displayed products
  const [categories, setCategories] = useState([]);    // tabs: ['All', ...only cats with products]
  const [initialLoading, setInitialLoading] = useState(true);
  const [gridVisible, setGridVisible] = useState(true);
  const hasLoadedOnce = useRef(false);
  const [activeTab, setActiveTab] = useState('All');

  // On mount: fetch all trending products once, then derive category tabs from them
  useEffect(() => {
    const controller = new AbortController();

    fetch(`${API_BASE_URL}/api/products?limit=100&valentine=true`, {
      signal: controller.signal,
    })
      .then((r) => r.json())
      .then((data) => {
        const trending = data.products || [];
        setAllTrending(trending);
        setProducts(trending.slice(0, 8));
        setInitialLoading(false);
        hasLoadedOnce.current = true;

        // Derive unique categories that have at least one trending product
        const seen = new Set();
        const cats = ['All'];
        trending.forEach((p) => {
          const name = p.category_name;
          if (name && !seen.has(name)) {
            seen.add(name);
            cats.push(name);
          }
        });
        setCategories(cats);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          console.error('Failed to fetch trending products:', err);
          setInitialLoading(false);
        }
      });

    return () => controller.abort();
  }, []);

  // When tab changes, filter from already-fetched allTrending
  useEffect(() => {
    if (!hasLoadedOnce.current) return;

    setGridVisible(false);
    setTimeout(() => {
      if (activeTab === 'All') {
        setProducts(allTrending.slice(0, 8));
      } else {
        setProducts(
          allTrending.filter((p) => p.category_name === activeTab).slice(0, 8)
        );
      }
      setGridVisible(true);
    }, FADE_MS);
  }, [activeTab, allTrending]);

  return (
    <section className="py-2">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-[clamp(16px,4vw,58px)]">
        <div className="bg-[#FAF0E4] rounded-2xl p-5 sm:p-7">
          {/* Section Header */}
          <div className="text-center mb-6">
            <h2 className="text-[clamp(18px,4.5vw,30px)] font-extrabold uppercase tracking-tight text-[#1f2937]">
              Curated for Your Special Moments
            </h2>

            {/* Tabs — only show categories that have trending products */}
            {categories.length > 1 && (
              <div className="flex flex-wrap justify-center gap-2 mt-4">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setActiveTab(cat)}
                    className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition-all duration-200 ${
                      activeTab === cat
                        ? 'bg-[#1766ab] text-white shadow-sm'
                        : 'bg-white text-[#374151] border border-[#eadcc8] hover:border-[#1766ab] hover:text-[#1766ab]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Products Grid */}
          <div className="min-h-[240px]">
            {initialLoading ? (
              <div className="flex justify-center py-16">
                <div className="w-10 h-10 border-4 border-[#d2e5f5] border-t-[#1766ab] rounded-full animate-spin" />
              </div>
            ) : (
              <div
                className={`transition-all duration-300 ease-out motion-reduce:transition-none ${
                  gridVisible
                    ? 'opacity-100 translate-y-0'
                    : 'opacity-0 translate-y-2 pointer-events-none'
                }`}
              >
                {products.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
                    {products.map((product) => (
                      <div
                        key={product.id}
                        className={products.length === 1 ? 'col-span-2 sm:col-span-1' : ''}
                      >
                        <SimpleProductCard
                          product={product}
                          onClick={() => navigate(`/product/${product.id}`)}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-14 bg-white rounded-xl border border-[#eadcc8]">
                    <p className="text-gray-500 text-sm">No products found in this category.</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* View All */}
          <div className="text-center mt-6">
            <button
              onClick={() => navigate('/shop')}
              className="inline-flex items-center justify-center px-7 py-2.5 rounded-full border border-[#1766ab] bg-white text-[#1766ab] font-semibold text-sm hover:bg-[#1766ab] hover:text-white transition-colors"
            >
              Explore All Products
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

export default TrendingSection;
