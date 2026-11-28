import React, { useState } from 'react';
import { AlertTriangle, Camera } from 'lucide-react';

interface EquipmentImageProps {
  src?: string;
  alt: string;
  category: string;
  equipmentSubtype?: string;
  tractorType?: string;
  village?: string;
  units?: number;
  className?: string;
}

export const EquipmentImage: React.FC<EquipmentImageProps> = ({
  src,
  alt,
  category,
  className = 'card-image'
}) => {
  const [imgError, setImgError] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);

  // If a valid real photo source is provided and has not failed, display the real photograph
  if (src && !imgError) {
    return (
      <div className={`${className} machinery-real-photo-wrap`}>
        <img
          src={src}
          alt={alt}
          className={`machinery-real-photo ${imgLoaded ? 'loaded' : 'loading'}`}
          onLoad={() => setImgLoaded(true)}
          onError={() => setImgError(true)}
          loading="lazy"
        />
      </div>
    );
  }

  // If photo is not provided or failed to load, show prominent error state as requested
  return (
    <div className={`${className} machinery-error-box`}>
      <div className="error-box-content">
        <div className="error-icon-wrap">
          <AlertTriangle size={36} className="error-triangle-icon" />
        </div>
        <h4 className="error-title">⚠️ Real {category} Photo Missing</h4>
        <p className="error-desc">
          No real-world photo uploaded by owner yet. Authentic photo of this {category.toLowerCase()} is required before rental confirmation.
        </p>
        <div className="error-badge-tag">
          <Camera size={13} />
          <span>Owner Photo Upload Required</span>
        </div>
      </div>
    </div>
  );
};

export default EquipmentImage;
