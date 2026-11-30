import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, UserRegister } from '../types';
import { demoLogin, loginUser, registerUser } from '../api';

interface AuthContextType {
  user: User | null;
  loginDemo: (role: 'renter' | 'lender' | 'frontdesk') => Promise<void>;
  loginCustom: (email: string, pass: string) => Promise<User>;
  register: (data: UserRegister) => Promise<User>;
  logout: () => void;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('smartequip_user');
    if (saved) {
      try {
        const parsedUser = JSON.parse(saved) as User;
        if (
          parsedUser.email_verified === false &&
          ['renter', 'lender', 'farmer', 'owner'].includes(parsedUser.role)
        ) {
          localStorage.removeItem('smartequip_user');
          return null;
        }
        return parsedUser;
      } catch (e) {
        return null;
      }
    }
    return null;
  });

  const [loading, setLoading] = useState(false);

  const loginDemo = async (role: 'renter' | 'lender' | 'frontdesk') => {
    setLoading(true);
    try {
      const u = await demoLogin(role);
      setUser(u);
      localStorage.setItem('smartequip_user', JSON.stringify(u));
    } catch (e) {
      // Fallback local demo profile if backend offline
      let fallbackUser: User;
      if (role === 'renter') {
        fallbackUser = {
          id: 1,
          name: 'Basavaraj Patil (ಬಸವರಾಜ್ ಪಾಟೀಲ್)',
          email: 'renter@smartequip.in',
          role: 'renter',
          village: 'Kurugodu',
          phone: '+91 94482 11223'
        };
      } else if (role === 'lender') {
        fallbackUser = {
          id: 2,
          name: 'Manjunath Gowda (ಮಂಜುನಾಥ್ ಗೌಡ)',
          email: 'lender@smartequip.in',
          role: 'lender',
          village: 'Siruguppa',
          phone: '+91 98450 33445'
        };
      } else {
        fallbackUser = {
          id: 3,
          name: 'Bellary Front Desk Officer',
          email: 'frontdesk@smartequip.in',
          role: 'frontdesk',
          village: 'Bellary City Hub',
          phone: '+91 83922 45000'
        };
      }
      setUser(fallbackUser);
      localStorage.setItem('smartequip_user', JSON.stringify(fallbackUser));
    } finally {
      setLoading(false);
    }
  };

  const loginCustom = async (email: string, pass: string) => {
    setLoading(true);
    try {
      const u = await loginUser(email, pass);
      setUser(u);
      localStorage.setItem('smartequip_user', JSON.stringify(u));
      return u;
    } finally {
      setLoading(false);
    }
  };

  const register = async (data: UserRegister) => {
    setLoading(true);
    try {
      return await registerUser(data);
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('smartequip_user');
  };

  return (
    <AuthContext.Provider value={{ user, loginDemo, loginCustom, register, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
