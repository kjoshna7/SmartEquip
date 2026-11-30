import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, useLocation, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import Home from './pages/Home';
import EquipmentPage from './pages/Equipment';
import EquipmentDetails from './pages/EquipmentDetails';
import FrontDesk from './pages/FrontDesk';
import Dashboard from './pages/Dashboard';
import Login from './pages/Login';
import Signup from './pages/Signup';
import AdminDashboard from './pages/AdminDashboard';
import AgriCopilot from './components/AgriCopilot';
import { AuthProvider, useAuth } from './context/AuthContext';

const FrontDeskRoute: React.FC = () => {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (user.role !== 'frontdesk') {
    return <Navigate to="/dashboard" replace />;
  }
  return <FrontDesk />;
};

const ScrollToTop = () => {
  const { pathname, search } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname, search]);

  return null;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ScrollToTop />
        <div className="app-container">
          <Navbar />
          <main className="main-content">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/equipment" element={<EquipmentPage />} />
              <Route path="/equipment/:id" element={<EquipmentDetails />} />
              <Route path="/frontdesk" element={<FrontDeskRoute />} />
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="*" element={<Home />} />
            </Routes>
          </main>
          <Footer />

          {/* Floating Bellary Agri Copilot */}
          <AgriCopilot />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
