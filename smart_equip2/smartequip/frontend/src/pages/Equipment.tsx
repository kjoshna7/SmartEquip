import { BellaryWeatherBanner } from '../components/BellaryWeatherBanner';
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  Filter,
  ArrowUpDown,
  RotateCcw,
  MapPin,
  Tractor,
  Layers,
  Sprout,
  AlertCircle
} from 'lucide-react';
import { getEquipment, getVillages } from '../api';
import { CATEGORIES, VILLAGES, CATEGORY_SUBTYPES } from '../data/equipment';
import { Equipment } from '../types';
import EquipmentCard from '../components/EquipmentCard';

export const EquipmentPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [equipmentList, setEquipmentList] = useState<Equipment[]>([]);
  const [villages, setVillages] = useState<string[]>(VILLAGES);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const queryParam = searchParams.get('q') || '';
  const categoryParam = searchParams.get('category') || 'All';
  const subtypeParam = searchParams.get('subtype') || searchParams.get('tractor_type') || 'All';
  const villageParam = searchParams.get('village') || 'All';
  const sortParam = searchParams.get('sort') || 'default';

  const [searchInput, setSearchInput] = useState(queryParam);

  useEffect(() => {
    setSearchInput(queryParam);
  }, [queryParam]);

  useEffect(() => {
    getVillages().then(setVillages).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    getEquipment({
      q: queryParam || undefined,
      category: categoryParam !== 'All' ? categoryParam : undefined,
      subtype: subtypeParam !== 'All' ? subtypeParam : undefined,
      village: villageParam !== 'All' ? villageParam : undefined,
      sort: sortParam !== 'default' ? sortParam : undefined
    })
      .then((data) => {
        if (active) {
          setEquipmentList(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          console.error(err);
          setError('Failed to load equipment from server. Showing local Bellary catalogue.');
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [queryParam, categoryParam, subtypeParam, villageParam, sortParam]);

  const handleCategoryChange = (category: string) => {
    const nextParams = new URLSearchParams(searchParams);
    if (category === 'All') {
      nextParams.delete('category');
      nextParams.delete('subtype');
      nextParams.delete('tractor_type');
    } else {
      nextParams.set('category', category);
      nextParams.delete('subtype');
      nextParams.delete('tractor_type');
    }
    setSearchParams(nextParams);
  };

  const handleSubtypeChange = (subtype: string) => {
    const nextParams = new URLSearchParams(searchParams);
    if (subtype === 'All' || subtype.startsWith('All ')) {
      nextParams.delete('subtype');
      nextParams.delete('tractor_type');
    } else {
      nextParams.set('subtype', subtype);
      nextParams.delete('tractor_type');
    }
    setSearchParams(nextParams);
  };

  const handleVillageChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    const nextParams = new URLSearchParams(searchParams);
    if (val === 'All') nextParams.delete('village');
    else nextParams.set('village', val);
    setSearchParams(nextParams);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextParams = new URLSearchParams(searchParams);
    if (searchInput.trim()) nextParams.set('q', searchInput.trim());
    else nextParams.delete('q');
    setSearchParams(nextParams);
  };

  const handleClearSearch = () => {
    setSearchInput('');
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('q');
    setSearchParams(nextParams);
  };

  const handleSortChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    const nextParams = new URLSearchParams(searchParams);
    if (val === 'default') nextParams.delete('sort');
    else nextParams.set('sort', val);
    setSearchParams(nextParams);
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setSearchParams({});
  };

  const currentCategorySubtypes = categoryParam !== 'All' && CATEGORY_SUBTYPES[categoryParam]
    ? CATEGORY_SUBTYPES[categoryParam]
    : null;

  const totalUnits = equipmentList.reduce((acc, curr) => acc + (curr.units_available || 1), 0);
  const hasActiveFilters = Boolean(
    queryParam ||
    (categoryParam && categoryParam !== 'All') ||
    (subtypeParam && subtypeParam !== 'All') ||
    (villageParam && villageParam !== 'All') ||
    (sortParam && sortParam !== 'default')
  );

  return (
    <div className="equipment-page">
      {/* Header */}
      <div className="catalogue-header">
        <div className="section-container">
          <div className="catalogue-header-content">
            <span className="section-tag">Bellary District Machinery Catalogue</span>
            <h1 className="catalogue-title">Agricultural Equipment in Bellary & Nearby Villages</h1>
            <p className="catalogue-subtitle">
              Browse 4WD plowing tractors, wetland paddy puddling tractors with cage wheels, haulage tractors, combine harvesters, rotavators, and sprayers stationed in Siruguppa, Kampli, Kurugodu, Hospet, and Sandur.
            </p>
          </div>
        </div>
      </div>

      <div className="section-container mt-4 mb-2">
        <BellaryWeatherBanner />
      </div>

      <div className="section-container catalogue-main">
        {/* Search, Village & Sort Controls */}
        <div className="catalogue-toolbar">
          <form onSubmit={handleSearchSubmit} className="toolbar-search-form">
            <div className="search-input-box">
              <Search size={18} className="search-icon" />
              <input
                type="text"
                placeholder="Search machinery, brand, or village..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="search-input"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="clear-search-btn"
                >
                  ✕
                </button>
              )}
            </div>
            <button type="submit" className="btn btn-primary">
              <span>Search</span>
            </button>
          </form>

          {/* Village Filter Dropdown & Sorting */}
          <div className="toolbar-actions">
            <div className="filter-select-box">
              <MapPin size={16} className="text-emerald" />
              <select
                value={villageParam}
                onChange={handleVillageChange}
                className="village-select"
                aria-label="Filter by Bellary Village"
              >
                <option value="All">All Bellary Villages</option>
                {villages.filter(v => v !== 'All').map(v => (
                  <option key={v} value={v}>{v} Hub</option>
                ))}
              </select>
            </div>

            <div className="sort-box">
              <ArrowUpDown size={16} className="sort-icon" />
              <select
                value={sortParam}
                onChange={handleSortChange}
                className="sort-select"
                aria-label="Sort equipment"
              >
                <option value="default">Default Order</option>
                <option value="price_asc">Rental: Low to High</option>
                <option value="price_desc">Rental: High to Low</option>
                <option value="units_desc">Most Units Available</option>
                <option value="purchase_asc">Purchase: Low to High</option>
              </select>
            </div>

            {hasActiveFilters && (
              <button
                onClick={handleResetFilters}
                className="btn btn-outline btn-reset"
                title="Reset filters"
              >
                <RotateCcw size={15} />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Category Pills Bar */}
        <div className="category-pills-bar">
          <div className="category-pills-label">
            <Filter size={15} />
            <span>Categories:</span>
          </div>
          <div className="category-pills-list">
            {CATEGORIES.map((cat) => {
              const isSelected =
                (cat === 'All' && (!categoryParam || categoryParam === 'All')) ||
                cat.toLowerCase() === categoryParam.toLowerCase();

              const subtypeCount = CATEGORY_SUBTYPES[cat]?.length ? CATEGORY_SUBTYPES[cat].length - 1 : 0;

              return (
                <button
                  key={cat}
                  onClick={() => handleCategoryChange(cat)}
                  className={`pill-btn ${isSelected ? 'active' : ''}`}
                >
                  {cat === 'All'
                    ? 'All Machinery (25)'
                    : cat === 'Tractor'
                    ? '🚜 Tractor (7 Types)'
                    : subtypeCount > 0
                    ? `${cat} (${subtypeCount} Types)`
                    : cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* DEDICATED MACHINERY SUBTYPES FILTER BAR (When a Category with Subtypes is Active) */}
        {currentCategorySubtypes && (
          <div className="tractor-subtypes-bar">
            <div className="tractor-subtypes-label">
              <Layers size={15} className="text-emerald" />
              <span>Filter {categoryParam} by Type:</span>
            </div>
            <div className="tractor-subtypes-list">
              {currentCategorySubtypes.map((type) => {
                const isSelected =
                  (type.startsWith('All ') && subtypeParam === 'All') ||
                  type.toLowerCase() === subtypeParam.toLowerCase();

                return (
                  <button
                    key={type}
                    onClick={() => handleSubtypeChange(type)}
                    className={`subtype-pill-btn ${isSelected ? 'active' : ''}`}
                  >
                    {type}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Status / Count bar */}
        <div className="results-status-bar">
          <div className="results-count">
            Showing <strong>{equipmentList.length}</strong> machinery listings (
            <strong>{totalUnits} physical units</strong> available in Bellary)
            {villageParam !== 'All' && (
              <span className="filter-badge">📍 {villageParam}</span>
            )}
            {categoryParam !== 'All' && (
              <span className="filter-badge">🚜 {categoryParam}</span>
            )}
            {subtypeParam !== 'All' && (
              <span className="filter-badge">⚙️ {subtypeParam}</span>
            )}
          </div>
        </div>

        {error && (
          <div className="alert alert-warning mb-4">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {/* Equipment Grid or Empty State */}
        {loading ? (
          <div className="loading-grid">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="card-skeleton">
                <div className="skeleton-image"></div>
                <div className="skeleton-text" style={{ width: '80%' }}></div>
                <div className="skeleton-text" style={{ width: '40%' }}></div>
              </div>
            ))}
          </div>
        ) : equipmentList.length > 0 ? (
          <div className="equipment-grid">
            {equipmentList.map((equipment) => (
              <EquipmentCard key={equipment.id} equipment={equipment} />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <div className="empty-state-icon">🚜</div>
            <h3 className="empty-state-title">No machinery found matching your criteria</h3>
            <p className="empty-state-desc">
              We couldn't find matching equipment in {villageParam !== 'All' ? villageParam : 'Bellary'}. Try selecting "All Tractor Types" or reset filters.
            </p>
            <button onClick={handleResetFilters} className="btn btn-primary">
              <RotateCcw size={16} />
              <span>Reset All Filters</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default EquipmentPage;
