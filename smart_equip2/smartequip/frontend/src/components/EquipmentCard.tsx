import React from 'react';
import { Link } from 'react-router-dom';
import { MapPin, ArrowRight, Layers, Sprout, Tractor } from 'lucide-react';
import { Equipment } from '../types';
import EquipmentImage from './EquipmentImage';

interface EquipmentCardProps {
  equipment: Equipment;
  similarCount?: number;
}

export const EquipmentCard: React.FC<EquipmentCardProps> = ({ equipment }) => {
  const formatPrice = (val: number) => {
    return new Intl.NumberFormat('en-IN', {
      maximumFractionDigits: 0
    }).format(val);
  };

  const isTractor = equipment.category.toLowerCase() === 'tractor';
  const subtype = equipment.equipment_subtype || equipment.tractor_type;

  return (
    <div className="equipment-card">
      <div className="card-image-wrap">
        <EquipmentImage
          src={equipment.image_url}
          alt={equipment.name}
          category={equipment.category}
          equipmentSubtype={subtype}
          tractorType={equipment.tractor_type}
          village={equipment.village}
          units={equipment.units_available}
          className="card-image"
        />

        {/* Clean, Non-Overlapping Top Bar */}
        <div className="card-top-badges">
          <div className="availability-badges">
            {equipment.is_available_for_rent && (
              <span className="badge badge-rent">Rent</span>
            )}
            {equipment.is_available_for_purchase && (
              <span className="badge badge-buy">Buy</span>
            )}
          </div>
          <div className="category-pill">{equipment.category}</div>
        </div>
      </div>

      <div className="card-body">
        {/* Village Location */}
        <div className="card-village-bar">
          <div className="village-location">
            <MapPin size={15} className="text-emerald" />
            <span className="village-name">{equipment.village}</span>
            <span className="village-dist">({equipment.distance_from_bellary})</span>
          </div>
          {equipment.units_available > 1 && (
            <span className="units-stock-tag">
              <Layers size={12} />
              <span>{equipment.units_available} units</span>
            </span>
          )}
        </div>

        {/* Subtype Badge */}
        {subtype && (
          <div className="card-tractor-type-tag">
            {isTractor ? <Tractor size={14} className="text-emerald" /> : <Layers size={14} className="text-emerald" />}
            <span>Type: {subtype}</span>
          </div>
        )}

        <h3 className="card-title" title={equipment.name}>
          <Link to={`/equipment/${equipment.id}`}>{equipment.name}</Link>
        </h3>

        <p className="card-description">
          {equipment.description.length > 95
            ? `${equipment.description.substring(0, 95)}...`
            : equipment.description}
        </p>

        {equipment.suitable_crops && (
          <div className="crop-pill-row">
            <Sprout size={14} className="text-emerald" />
            <span className="crop-names">Crops: {equipment.suitable_crops}</span>
          </div>
        )}

        <div className="card-pricing">
          <div className="price-item">
            <span className="price-label">Rental Rate</span>
            <span className="price-val text-emerald">
              ₹{formatPrice(equipment.rental_price_per_day)}
              <small>/day</small>
            </span>
          </div>
          <div className="price-divider"></div>
          <div className="price-item">
            <span className="price-label">Purchase Price</span>
            <span className="price-val text-dark">
              ₹{formatPrice(equipment.purchase_price)}
            </span>
          </div>
        </div>

        <Link to={`/equipment/${equipment.id}`} className="btn btn-primary btn-block card-action">
          <span>{isTractor ? 'Rent this Tractor' : 'View Details & Enquire'}</span>
          <ArrowRight size={16} />
        </Link>
      </div>
    </div>
  );
};

export default EquipmentCard;
