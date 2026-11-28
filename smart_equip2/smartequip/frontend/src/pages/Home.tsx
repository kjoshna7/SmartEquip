import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  Tractor,
  ShieldCheck,
  Clock,
  Coins,
  ChevronRight,
  TrendingUp,
  MapPin,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  Layers,
  Bot
} from 'lucide-react';
import { getEquipment } from '../api';
import { Equipment } from '../types';
import EquipmentCard from '../components/EquipmentCard';
import { VILLAGES } from '../data/equipment';

export const Home: React.FC = () => {
  const [featuredEquipment, setFeaturedEquipment] = useState<Equipment[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    let mounted = true;
    getEquipment()
      .then((items) => {
        if (mounted) {
          setFeaturedEquipment(items.slice(0, 6));
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error('Failed to load equipment:', err);
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/equipment?q=${encodeURIComponent(searchQuery.trim())}`);
    } else {
      navigate('/equipment');
    }
  };

  const bellaryVillages = [
    { name: 'Siruguppa', dist: '45 km', crops: 'Paddy & Cotton Hub' },
    { name: 'Kampli', dist: '32 km', crops: 'Riverbed Paddy & Sugarcane' },
    { name: 'Kurugodu', dist: '24 km', crops: 'Black Cotton Soil & Chilli' },
    { name: 'Tekkalakote', dist: '40 km', crops: 'Tiller & Groundnut Basin' },
    { name: 'Hospet', dist: '62 km', crops: 'Heavy Machinery & Harvesters' },
    { name: 'Sandur', dist: '30 km', crops: 'Red Loam & Orchards' },
    { name: 'Moka', dist: '18 km', crops: 'Zero-Till Pulses & Maize' }
  ];

  const categories = [
    { name: 'Tractor', icon: '🚜', count: '7 Types (4WD, Cage, Haulage)' },
    { name: 'Harvester', icon: '🌾', count: '3 Types (Track Paddy & Combine)' },
    { name: 'Power tiller', icon: '🌱', count: '3 Types (Wetland Rotary & Weeder)' },
    { name: 'Seed drill', icon: '⚙️', count: '3 Types (Zero-Till & BBF Planter)' },
    { name: 'Rotavator', icon: '🔄', count: '3 Types (7ft Multi-Speed & Puddler)' },
    { name: 'Sprayer', icon: '💦', count: '3 Types (16ft Boom & 500L HTP)' },
    { name: 'Water pump', icon: '💧', count: '3 Types (5HP Diesel & Canal Lift)' }
  ];

  return (
    <div className="home-page">
      {/* Hero Section */}
      <section className="hero-section">
        <div className="hero-overlay"></div>
        <div className="hero-container">
          <div className="hero-content">
            <div className="hero-badge">
              <Sparkles size={16} />
              <span>Bellary District & Surrounding Villages Agricultural Network 🌾</span>
            </div>

            <h1 className="hero-title">
              Agricultural Machinery for <span className="highlight-text">Rent & Purchase</span> in Bellary
            </h1>

            <p className="kannada-hero-subtitle">
              ಬಳ್ಳಾರಿ, ಸಿರುಗುಪ್ಪ, ಕಂಪ್ಲಿ, ಕುರುಗೋಡು ಮತ್ತು ಸುತ್ತಮುತ್ತಲಿನ ಹಳ್ಳಿಗಳ ರೈತರಿಗಾಗಿ ವಿಶ್ವಾಸಾರ್ಹ ಕೃಷಿ ಯಂತ್ರೋಪಕರಣಗಳು.
            </p>

            <p className="hero-subtitle">
              Connecting local farmers with verified tractor, harvester, and tiller owners across Siruguppa, Kampli,
              Kurugodu, Hospet, and Sandur. Rent affordably or purchase modern farm implements directly.
            </p>

            {/* Quick Search Form */}
            <form onSubmit={handleSearchSubmit} className="hero-search-form">
              <div className="search-input-wrapper">
                <Search size={20} className="search-icon" />
                <input
                  type="text"
                  placeholder="Search machinery or village..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="hero-search-input"
                />
              </div>
              <button type="submit" className="btn btn-primary search-btn">
                <span>Find Machinery</span>
                <ChevronRight size={18} />
              </button>
            </form>

            {/* Quick Village Badges */}
            <div className="hero-village-chips">
              <span className="chips-label">📍 Quick Village Filter:</span>
              {bellaryVillages.map((v) => (
                <Link
                  key={v.name}
                  to={`/equipment?village=${encodeURIComponent(v.name)}`}
                  className="village-chip"
                >
                  {v.name} <small>({v.dist})</small>
                </Link>
              ))}
            </div>

            {/* Hero Quick Stats */}
            <div className="hero-stats">
              <div className="stat-item">
                <span className="stat-number">54+</span>
                <span className="stat-label">Machinery Units</span>
              </div>
              <div className="stat-separator"></div>
              <div className="stat-item">
                <span className="stat-number">10</span>
                <span className="stat-label">Bellary Villages</span>
              </div>
              <div className="stat-separator"></div>
              <div className="stat-item">
                <span className="stat-number">₹300+</span>
                <span className="stat-label">Daily Rates from</span>
              </div>
              <div className="stat-separator"></div>
              <div className="stat-item">
                <span className="stat-number">100%</span>
                <span className="stat-label">Verified Owners</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bellary Village Hubs Showcase */}
      <section className="village-hubs-section">
        <div className="section-container">
          <div className="section-header text-center">
            <span className="section-tag">Bellary District Rural Network</span>
            <h2 className="section-title">Serving Surrounding Agricultural Villages</h2>
            <p className="section-subtitle">
              Stationed machinery at local APMC yards and Raitha Samparka Kendras for rapid farm delivery.
            </p>
          </div>

          <div className="villages-grid">
            {bellaryVillages.map((v) => (
              <Link
                key={v.name}
                to={`/equipment?village=${encodeURIComponent(v.name)}`}
                className="village-card"
              >
                <div className="village-card-top">
                  <MapPin size={18} className="text-emerald" />
                  <span className="village-dist-pill">{v.dist} from Bellary</span>
                </div>
                <h3 className="village-card-name">{v.name}</h3>
                <p className="village-card-crops">{v.crops}</p>
                <div className="village-card-action">
                  <span>Browse Units</span>
                  <ArrowRight size={14} />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Equipment Categories */}
      <section className="categories-section">
        <div className="section-container">
          <div className="section-header text-center">
            <span className="section-tag">Machinery Types</span>
            <h2 className="section-title">Explore Equipment by Category</h2>
            <p className="section-subtitle">
              Tractors, paddy rubber-track harvesters, seed drills, and power tillers suited for Bellary crops.
            </p>
          </div>

          <div className="categories-grid">
            {categories.map((cat) => (
              <Link
                key={cat.name}
                to={`/equipment?category=${encodeURIComponent(cat.name)}`}
                className="category-card"
              >
                <div className="category-icon">{cat.icon}</div>
                <h3 className="category-title">{cat.name}</h3>
                <span className="category-count">{cat.count}</span>
                <span className="category-action">
                  <span>View listings</span>
                  <ArrowRight size={14} />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Machinery */}
      <section className="featured-section">
        <div className="section-container">
          <div className="section-header-flex">
            <div>
              <span className="section-tag">Ready for Dispatch</span>
              <h2 className="section-title">Featured Machinery in Bellary Region</h2>
              <p className="section-subtitle">
                Available in Siruguppa, Kampli, Kurugodu, and Tekkalakote hubs.
              </p>
            </div>
            <Link to="/equipment" className="btn btn-outline">
              <span>View All 16 Listings</span>
              <ArrowRight size={16} />
            </Link>
          </div>

          {loading ? (
            <div className="loading-grid">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="card-skeleton">
                  <div className="skeleton-image"></div>
                  <div className="skeleton-text" style={{ width: '80%' }}></div>
                  <div className="skeleton-text" style={{ width: '50%' }}></div>
                </div>
              ))}
            </div>
          ) : (
            <div className="equipment-grid">
              {featuredEquipment.map((equipment) => (
                <EquipmentCard key={equipment.id} equipment={equipment} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Front Desk & Copilot Feature Highlights */}
      <section className="frontdesk-callout-section">
        <div className="section-container">
          <div className="frontdesk-banner-card">
            <div className="frontdesk-banner-text">
              <span className="section-tag text-emerald-light">Front Desk Engineering & AI Assistance</span>
              <h2 className="text-white text-2xl font-bold mb-2">
                Centralized Dispatch & Intelligent Agri Copilot
              </h2>
              <p className="text-gray-200 mb-6">
                Are you an APMC coordinator or need live dispatch status? Visit the Front Desk console or talk with our Bellary Agri Copilot on the bottom right for instant agronomical suggestions.
              </p>
              <div className="banner-actions">
                <Link to="/frontdesk" className="btn btn-primary">
                  <span>Open Front Desk Portal</span>
                  <ArrowRight size={16} />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
