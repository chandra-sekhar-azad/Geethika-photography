import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Search,
  Gift,
  Heart,
  PartyPopper,
  Flower2,
  Lamp,
  Coffee,
  Sparkles,
  Frame,
  Sprout,
  Printer,
  Shirt,
  Cake,
  Image as ImageIcon,
  Box,
} from 'lucide-react';
import { API_BASE_URL } from '../utils/api';
import ShopByOccasionSection from '../components/ShopByOccasionSection';
import TrendingSection from '../components/TrendingSection';
import './HomePage.css';

const defaultSlides = [
  {
    id: 'slide-gifts',
    tag: 'Personalised Gifts',
    title: 'Turn Your Memories into Beautiful Gifts',
    subtitle: 'Custom photo frames, mugs, cushions & keepsakes crafted in Eluru.',
    cta: 'Shop Gifts',
    path: '/shop/personalised-gifts',
    image: '/assets/hero-bg.png',
    bg: 'linear-gradient(125deg, #1b4965 0%, #2b6cb0 55%, #5fa8d3 100%)',
  },
  {
    id: 'slide-studio',
    tag: 'Studio Sessions',
    title: 'Book Your Photography Session',
    subtitle: 'Weddings, portraits, maternity & family shoots with studio lighting.',
    cta: 'Explore Services',
    path: '/services',
    image: '/assets/service-1.png',
    bg: 'linear-gradient(125deg, #0e3d66 0%, #1766ab 60%, #3b82f6 100%)',
  },
  {
    id: 'slide-gallery',
    tag: 'Our Work',
    title: 'Explore Our Studio Gallery',
    subtitle: 'Browse recent prints, custom frames and real customer moments.',
    cta: 'View Gallery',
    path: '/gallery',
    image: '/assets/service-2.png',
    bg: 'linear-gradient(125deg, #7c2d12 0%, #c2410c 60%, #f59e0b 100%)',
  },
];

const quickCategories = [
  { name: 'Personalised Gifts', slug: 'personalised-gifts', icon: Sparkles },
  { name: 'Photo Frames', slug: 'photo-frames', icon: Frame },
  { name: 'Interior Gifts & Decor', slug: 'interior-gifts-decor', icon: Lamp },
  { name: 'Mugs', slug: 'mugs', icon: Coffee },
  { name: 'T-Shirts', slug: 't-shirts', icon: Shirt },
  { name: 'Acrylic Frames', slug: 'acrylic-frames', icon: ImageIcon },
  { name: '3D Idols', slug: '3d-idols', icon: Box },
  { name: 'Chocolate Bouquets', slug: 'chocolate-bouquets', icon: Gift },
  { name: 'Couple Gifts', slug: 'couple-gifts', icon: Heart },
  { name: 'Event Needs', slug: 'event-needs', icon: PartyPopper },
  { name: 'Flower Bouquets', slug: 'flower-bouquets', icon: Flower2 },
  { name: 'Plants', slug: 'plants', icon: Sprout },
  { name: 'Printing Works', slug: 'printing-works', icon: Printer },
  { name: 'Cakes', slug: 'cakes', icon: Cake },
];

const studio = [
  { name: 'Personalised gifts', path: '/shop/personalised-gifts', image: '/assets/hero-bg.png' },
  { name: 'Photography sessions', path: '/services', image: '/assets/service-1.png' },
  { name: 'Studio gallery', path: '/gallery', image: '/assets/service-2.png' },
];

function imageUrl(path) {
  if (!path) return undefined;
  if (path.startsWith('http') || path.startsWith('/assets/')) return path;
  return new URL(path, API_BASE_URL + '/').href;
}

export default function HomePage() {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [slides, setSlides] = useState(defaultSlides);
  const [activeSlide, setActiveSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const searchBoxRef = useRef(null);
  const touchStartX = useRef(null);
  const railRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    async function loadData() {
      try {
        const [productsRes, contentRes] = await Promise.all([
          fetch(API_BASE_URL + '/api/products?limit=10', { signal: controller.signal }),
          fetch(API_BASE_URL + '/api/homepage/content', { cache: 'no-store', signal: controller.signal }),
        ]);

        if (productsRes.ok) {
          const data = await productsRes.json();
          setProducts(data.products || []);
        }

        if (contentRes.ok) {
          const data = await contentRes.json();
          const rawBanners = Array.isArray(data.content?.banners) && data.content.banners.length > 0
            ? data.content.banners
            : (data.content?.hero_banner ? [data.content.hero_banner] : []);

          const apiSlides = rawBanners.map((banner, idx) => ({
            id: banner._id || `banner-${idx}`,
            tag: idx === 0 ? 'Featured' : 'Special Offer',
            title: banner.title || '',
            subtitle: banner.description || '',
            cta: 'Shop Now',
            path: banner.link_url || '/shop',
            image: banner.image_url ? imageUrl(banner.image_url) : defaultSlides[idx % defaultSlides.length].image,
            fallbackImage: defaultSlides[idx % defaultSlides.length].image,
            bg: defaultSlides[idx % defaultSlides.length].bg,
          }));

          if (Array.isArray(data.content?.offers)) {
            data.content.offers.forEach((offer, idx) => {
              apiSlides.push({
                id: offer._id || `offer-${idx}`,
                tag: 'Special Offer',
                title: offer.title || 'Special Offer',
                subtitle: offer.description || '',
                cta: 'Explore',
                path: offer.link_url || '/shop',
                image: offer.image_url ? imageUrl(offer.image_url) : defaultSlides[(idx + 1) % defaultSlides.length].image,
                bg: defaultSlides[(idx + 1) % defaultSlides.length].bg,
              });
            });
          }

          if (apiSlides.length > 0) {
            setSlides(apiSlides);
            setActiveSlide(0);
          }
        }
      } catch {
        // Fallback content remains available when offline.
      }
    }
    loadData();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (paused || slides.length <= 1) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [paused, slides.length]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `${API_BASE_URL}/api/products?${new URLSearchParams({ search: term, limit: 6 })}`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = await res.json();
          setSearchResults(data.products || []);
          setShowDropdown(true);
        }
      } catch {
        // ignore abort
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  function search(event) {
    event.preventDefault();
    const term = query.trim();
    setShowDropdown(false);
    navigate(term ? '/shop?' + new URLSearchParams({ search: term }) : '/shop');
  }

  function handleTouchStart(e) {
    touchStartX.current = e.touches[0].clientX;
    setPaused(true);
  }

  function handleTouchEnd(e) {
    if (touchStartX.current === null) return;
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 40) {
      setActiveSlide((prev) =>
        diff > 0 ? (prev + 1) % slides.length : (prev - 1 + slides.length) % slides.length
      );
    }
    touchStartX.current = null;
    setPaused(false);
  }

  function scrollRail(direction) {
    if (!railRef.current) return;
    const amount = railRef.current.clientWidth * 0.75;
    railRef.current.scrollBy({ left: direction * amount, behavior: 'smooth' });
  }

  return (
    <div className="gd-home">
      <div className="gd-shell">
        <h1 className="sr-only">Geethika Digital World gift shop</h1>
        <p className="gd-tagline">Products, Perfectly Personalized For You</p>
        <div className="gd-search-wrap" ref={searchBoxRef}>
          <form className="gd-search" onSubmit={search} role="search">
            <input
              type="search"
              value={query}
              onFocus={() => { if (query.trim().length >= 2) setShowDropdown(true); }}
              onChange={(e) => {
                setQuery(e.target.value);
                setShowDropdown(e.target.value.trim().length >= 2);
              }}
              aria-label="Search the gift shop"
              placeholder="Search for Photo Frames, Mugs, Personalized Gifts"
            />
            <button type="submit" aria-label="Submit search"><Search size={19} /></button>
          </form>

          {showDropdown && query.trim().length >= 2 && (
            <div className="gd-search-dropdown" role="listbox" aria-label="Search results">
              {searching ? (
                <div className="gd-search-empty">Searching...</div>
              ) : searchResults.length > 0 ? (
                <>
                  {searchResults.map((item) => (
                    <Link
                      key={item.id}
                      to={`/product/${item.id}`}
                      className="gd-search-item"
                      onClick={() => setShowDropdown(false)}
                    >
                      {item.image_url ? (
                        <img src={imageUrl(item.image_url)} alt="" />
                      ) : (
                        <div className="gd-search-thumb-empty" />
                      )}
                      <div className="gd-search-item-info">
                        <strong>{item.name}</strong>
                        {item.category_name && <span>{item.category_name}</span>}
                      </div>
                      <span className="gd-search-price">₹{Number(item.price).toLocaleString('en-IN')}</span>
                    </Link>
                  ))}
                  <button
                    type="button"
                    className="gd-search-view-all"
                    onClick={search}
                  >
                    See all results for &ldquo;{query.trim()}&rdquo; <ArrowRight size={14} />
                  </button>
                </>
              ) : (
                <div className="gd-search-empty">
                  No products found for &ldquo;{query.trim()}&rdquo;
                </div>
              )}
            </div>
          )}
        </div>

        {/* Category Icon Strip */}
        <nav aria-label="Product categories" className="gd-cat-strip">
          {quickCategories.map((cat) => {
            const Icon = cat.icon;
            return (
              <Link key={cat.slug} to={`/shop/${cat.slug}`} className="gd-cat-chip">
                <span className="gd-cat-icon">
                  <Icon size={20} />
                </span>
                <span className="gd-cat-label">{cat.name}</span>
              </Link>
            );
          })}
        </nav>

        {/* 1. Sliding Banner Carousel */}
        <section
          className="gd-carousel"
          aria-label="Featured highlights"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div className="gd-carousel-viewport">
            <div
              className="gd-carousel-track"
              style={{ transform: `translateX(-${activeSlide * 100}%)` }}
            >
              {slides.map((slide) => {
                const isImageOnly = !slide.title && !slide.subtitle;
                return (
                  <Link
                    key={slide.id}
                    to={slide.path}
                    className={`gd-slide ${isImageOnly ? 'is-image-only' : ''}`}
                    style={isImageOnly ? undefined : { background: slide.bg }}
                  >
                    {isImageOnly ? (
                      <img
                        src={slide.image}
                        alt="Featured banner"
                        className="gd-slide-full-img"
                        onError={(e) => {
                          const fb = slide.fallbackImage || '/assets/hero-bg.png';
                          if (!e.currentTarget.src.endsWith(fb)) {
                            e.currentTarget.src = fb;
                          }
                        }}
                      />
                    ) : (
                      <>
                        <div className="gd-slide-copy">
                          {slide.tag && <span className="gd-slide-tag">{slide.tag}</span>}
                          <h2>{slide.title}</h2>
                          {slide.subtitle && <p>{slide.subtitle}</p>}
                          <span className="gd-slide-cta">
                            {slide.cta} <ArrowRight size={15} />
                          </span>
                        </div>
                        {slide.image && (
                          <div className="gd-slide-media">
                            <img
                              src={slide.image}
                              alt=""
                              onError={(e) => {
                                const fb = slide.fallbackImage || '/assets/hero-bg.png';
                                if (!e.currentTarget.src.endsWith(fb)) {
                                  e.currentTarget.src = fb;
                                }
                              }}
                            />
                          </div>
                        )}
                      </>
                    )}
                  </Link>
                );
              })}
            </div>

            {slides.length > 1 && (
              <>
                <button
                  type="button"
                  className="gd-carousel-arrow gd-carousel-prev"
                  aria-label="Previous slide"
                  onClick={() => setActiveSlide((prev) => (prev - 1 + slides.length) % slides.length)}
                >
                  <ChevronLeft size={20} />
                </button>
                <button
                  type="button"
                  className="gd-carousel-arrow gd-carousel-next"
                  aria-label="Next slide"
                  onClick={() => setActiveSlide((prev) => (prev + 1) % slides.length)}
                >
                  <ChevronRight size={20} />
                </button>
              </>
            )}
          </div>

          {slides.length > 1 && (
            <div className="gd-carousel-dots" role="tablist" aria-label="Slide indicators">
              {slides.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === activeSlide}
                  aria-label={`Go to slide ${idx + 1}`}
                  className={`gd-dot ${idx === activeSlide ? 'is-active' : ''}`}
                  onClick={() => setActiveSlide(idx)}
                />
              ))}
            </div>
          )}
        </section>

        {/* 2. Shop by Occasion */}
        <ShopByOccasionSection />

        {/* 3. New in the shop (Horizontal Sliding Product Cards) */}
        {products.length > 0 && (
          <section className="gd-products" style={{ marginTop: 22 }}>
            <div className="gd-heading">
              <h2>New in the shop</h2>
              <div className="gd-heading-actions">
                <div className="gd-rail-arrows">
                  <button type="button" aria-label="Scroll products left" onClick={() => scrollRail(-1)}>
                    <ChevronLeft size={18} />
                  </button>
                  <button type="button" aria-label="Scroll products right" onClick={() => scrollRail(1)}>
                    <ChevronRight size={18} />
                  </button>
                </div>
                <Link to="/shop">View all <ArrowRight size={16} /></Link>
              </div>
            </div>
            <div className="gd-product-rail" ref={railRef}>
              {products.map(product => (
                <Link className="gd-product gd-rail-card" key={product.id} to={'/product/' + product.id}>
                  {product.image_url ? <img src={imageUrl(product.image_url)} alt="" loading="lazy" /> : <div className="gd-no-photo">Photo coming soon</div>}
                  <strong>{product.name}</strong>
                  <span>₹{Number(product.price).toLocaleString('en-IN')}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

      </div>

      {/* 4. Curated for Your Special Moments */}
      <TrendingSection />

      <div className="gd-shell" style={{ paddingTop: 26 }}>
        <section className="gd-studio">
          <div className="gd-heading"><h2>Explore Geethika</h2></div>
          <div className="gd-studio-grid">{studio.map(item => (
            <Link to={item.path} key={item.path}>
              <img src={item.image} alt="" loading="lazy" />
              <strong>{item.name}<ArrowUpRight size={18} /></strong>
            </Link>
          ))}</div>
        </section>
      </div>
    </div>
  );
}
