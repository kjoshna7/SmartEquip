import React, { useEffect, useState } from 'react';
import { CloudSun, Wind, Droplets, CheckCircle2, AlertTriangle, ShieldCheck, Info } from 'lucide-react';
import { getBellaryWeather } from '../api';
import { AgriWeather } from '../types';

export const BellaryWeatherBanner: React.FC = () => {
  const [weather, setWeather] = useState<AgriWeather | null>(null);
  const [activeTab, setActiveTab] = useState<'spraying' | 'harvesting' | 'plowing'>('spraying');

  useEffect(() => {
    getBellaryWeather().then(setWeather).catch(console.error);
  }, []);

  if (!weather) return null;

  return (
    <div className="bellary-weather-banner">
      <div className="weather-header-row">
        <div className="weather-main-badge">
          <CloudSun size={20} className="weather-icon-sun" />
          <span className="weather-temp">{weather.temp_c}°C</span>
          <span className="weather-condition">{weather.condition}</span>
          <span className="weather-loc">• {weather.location}</span>
        </div>

        <div className="weather-metrics-group">
          <div className="metric-chip">
            <Wind size={15} />
            <span>Wind: <strong>{weather.wind_speed_kmh} km/h {weather.wind_direction}</strong></span>
          </div>
          <div className="metric-chip">
            <Droplets size={15} />
            <span>Humidity: <strong>{weather.humidity_pct}%</strong></span>
          </div>
          <div className="metric-chip">
            <ShieldCheck size={15} className="text-emerald" />
            <span>Soil Moisture: <strong>{weather.soil_moisture_pct}%</strong></span>
          </div>
        </div>
      </div>

      <div className="weather-advisory-tabs">
        <span className="advisory-title-label">Today's Bellary Field Advisory:</span>
        <button
          type="button"
          className={`advisory-tab-chip ${activeTab === 'spraying' ? 'active' : ''}`}
          onClick={() => setActiveTab('spraying')}
        >
          <span className="status-dot optimal"></span>
          Spraying: <strong>{weather.advisories.spraying.status}</strong>
        </button>

        <button
          type="button"
          className={`advisory-tab-chip ${activeTab === 'harvesting' ? 'active' : ''}`}
          onClick={() => setActiveTab('harvesting')}
        >
          <span className="status-dot favorable"></span>
          Harvesting: <strong>{weather.advisories.harvesting.status}</strong>
        </button>

        <button
          type="button"
          className={`advisory-tab-chip ${activeTab === 'plowing' ? 'active' : ''}`}
          onClick={() => setActiveTab('plowing')}
        >
          <span className="status-dot ready"></span>
          Plowing & Rotavator: <strong>{weather.advisories.plowing.status}</strong>
        </button>
      </div>

      <div className="advisory-detail-alert">
        <Info size={16} className="text-emerald shrink-0" />
        <span className="advisory-text">
          <strong>{weather.advisories[activeTab].badge}:</strong> {weather.advisories[activeTab].detail}
        </span>
      </div>
    </div>
  );
};
