import React from 'react';
import { Link } from 'react-router-dom';
import { Phone, Mail, MapPin, Heart, ShieldCheck, Clock, Tractor } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="site-footer">
      <div className="footer-container">
        <div className="footer-grid">
          {/* Brand Info */}
          <div className="footer-col brand-col">
            <div className="footer-brand">
              <span className="footer-logo">🌾</span>
              <span className="footer-name">SmartEquip</span>
            </div>
            <p className="footer-desc">
              SmartEquip empowers farmers and agricultural communities by providing easy, affordable, and flexible access to modern farming equipment for rent or direct purchase.
            </p>
            <div className="footer-trust">
              <div className="trust-badge">
                <ShieldCheck size={16} className="text-emerald" />
                <span>Owner verification status</span>
              </div>
              <div className="trust-badge">
                <Clock size={16} className="text-emerald" />
                <span>Instant Enquiries</span>
              </div>
            </div>
          </div>

          {/* Quick Links */}
          <div className="footer-col">
            <h4 className="footer-heading">Quick Links</h4>
            <ul className="footer-links">
              <li><Link to="/">Home</Link></li>
              <li><Link to="/equipment">Equipment Catalogue</Link></li>
              <li><Link to="/equipment?category=Tractor">Tractors for Rent</Link></li>
              <li><Link to="/equipment?category=Harvester">Harvesters</Link></li>
              <li><Link to="/equipment?category=Power+tiller">Power Tillers</Link></li>
            </ul>
          </div>

          {/* Equipment Categories */}
          <div className="footer-col">
            <h4 className="footer-heading">Popular Categories</h4>
            <ul className="footer-links">
              <li><Link to="/equipment?category=Seed+drill">Seed Drills</Link></li>
              <li><Link to="/equipment?category=Rotavator">Rotavators</Link></li>
              <li><Link to="/equipment?category=Sprayer">Boom Sprayers</Link></li>
              <li><Link to="/equipment?category=Mini+tractor">Mini Tractors</Link></li>
              <li><Link to="/equipment?category=Water+pump">Irrigation Pumps</Link></li>
            </ul>
          </div>

          {/* Contact & Support */}
          <div className="footer-col">
            <h4 className="footer-heading">Contact & Support</h4>
            <div className="contact-info">
              <div className="contact-item">
                <MapPin size={18} className="contact-icon" />
                <span>Agricultural Machinery Hub, India</span>
              </div>
              <div className="contact-item">
                <Phone size={18} className="contact-icon" />
                <span>+91 98765 43210 / 1800-AGRI-HELP</span>
              </div>
              <div className="contact-item">
                <Mail size={18} className="contact-icon" />
                <span>support@smartequip.agri</span>
              </div>
            </div>
          </div>
        </div>

        <div className="footer-bottom">
          <p>© {new Date().getFullYear()} SmartEquip Platform. All rights reserved. Designed for Farmers & Agri-Entrepreneurs.</p>
          <div className="bottom-links">
            <span>Academic Demonstration Project</span>
            <span>•</span>
            <span>FastAPI + SQLite + React</span>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
