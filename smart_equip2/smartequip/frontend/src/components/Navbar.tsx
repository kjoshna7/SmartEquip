import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, Tractor, User as UserIcon, LogOut, CheckCircle2, ShieldCheck, MapPin } from 'lucide-react';
import { checkHealth } from '../api';
import { useAuth } from '../context/AuthContext';
import AuthModal from './AuthModal';

export const Navbar: React.FC = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const { user, logout } = useAuth();
  const location = useLocation();

  useEffect(() => {
    checkHealth()
      .then(() => setApiOnline(true))
      .catch(() => setApiOnline(false));
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  return (
    <>
      <header className="site-header">
        <div className="header-container">
          <Link to="/" className="brand-logo">
            <span className="logo-icon">🌾</span>
            <div className="brand-text">
              <span className="brand-name">SmartEquip</span>
              <span className="brand-tagline">Bellary Village Hub • ಬಳ್ಳಾರಿ</span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="desktop-nav">
            <Link
              to="/"
              className={`nav-link ${location.pathname === '/' ? 'active' : ''}`}
            >
              Home
            </Link>

            <Link
              to="/equipment"
              className={`nav-link ${location.pathname.startsWith('/equipment') ? 'active' : ''}`}
            >
              Equipment Catalogue
            </Link>

            {user?.role === 'frontdesk' && (
              <Link
                to="/frontdesk"
                className={`nav-link ${location.pathname === '/frontdesk' ? 'active' : ''}`}
              >
                🏢 Front Desk
              </Link>
            )}

            {user?.role === 'admin' && (
              <Link
                to="/admin"
                className={`nav-link ${location.pathname === '/admin' ? 'active' : ''}`}
              >
                Administration
              </Link>
            )}

            {user && (
              <Link
                to="/dashboard"
                className={`nav-link ${location.pathname === '/dashboard' ? 'active' : ''}`}
              >
                {user.role === 'renter' ? '👨‍🌾 My Bookings' : user.role === 'lender' ? '🚜 Lender Hub' : 'Account'}
              </Link>
            )}

            {/* API Status Badge */}
            <div
              className={`api-status-pill ${
                apiOnline === true ? 'status-online' : apiOnline === false ? 'status-offline' : 'status-checking'
              }`}
              title="FastAPI Hub Server Status"
            >
              <span className="status-dot"></span>
              <span className="status-text">
                {apiOnline === true ? 'Bellary Hub Online' : 'Local Mode'}
              </span>
            </div>

            {/* Auth Profile / Login & Register Links */}
            {user ? (
              <div className="user-profile-menu">
                <Link to="/dashboard" className="user-pill-btn">
                  <div className="user-avatar-small">
                    <UserIcon size={14} />
                  </div>
                  <div className="user-pill-text">
                    <span className="user-pill-name">{user.name.split(' ')[0]}</span>
                    <span className="user-pill-role">
                      {user.role === 'renter' ? 'Renter' : user.role === 'lender' ? 'Lender' : 'FrontDesk'}
                    </span>
                  </div>
                </Link>
                <button onClick={logout} className="logout-icon-btn" title="Sign out">
                  <LogOut size={16} />
                </button>
              </div>
            ) : (
              <div className="nav-auth-buttons">
                <Link to="/login" className="btn btn-outline btn-sm">
                  Sign In
                </Link>
                <Link to="/signup" className="btn btn-primary btn-sm">
                  Register / ಸೈನ್ ಅಪ್
                </Link>
              </div>
            )}
          </nav>

          {/* Mobile Menu Hamburger */}
          <div className="mobile-actions">
            <button
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="mobile-nav">
            <Link to="/" className="mobile-nav-link">Home</Link>
            <Link to="/equipment" className="mobile-nav-link">Equipment Catalogue</Link>
            {user?.role === 'frontdesk' && (
              <Link to="/frontdesk" className="mobile-nav-link">🏢 Front Desk Operations</Link>
            )}
            {user?.role === 'admin' && <Link to="/admin" className="mobile-nav-link">Administration</Link>}
            {user && (
              <Link to="/dashboard" className="mobile-nav-link">
                {user.role === 'renter' ? '👨‍🌾 My Bookings' : '🚜 Lender Machinery Hub'}
              </Link>
            )}
            <div className="mobile-nav-footer">
              {user ? (
                <div className="mobile-user-row">
                  <div>
                    <strong>{user.name}</strong> ({user.village})
                  </div>
                  <button onClick={logout} className="btn btn-outline btn-sm">
                    Logout
                  </button>
                </div>
              ) : (
                <div className="mobile-auth-grid">
                  <Link to="/login" className="btn btn-outline btn-block mb-2">
                    Sign In (ಸೈನ್ ಇನ್)
                  </Link>
                  <Link to="/signup" className="btn btn-primary btn-block">
                    Register (ಸೈನ್ ಅಪ್)
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Auth Modal */}
      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
    </>
  );
};

export default Navbar;
