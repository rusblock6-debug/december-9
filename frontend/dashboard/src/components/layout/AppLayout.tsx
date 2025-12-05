import { useEffect, useState, useCallback } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';

import { useAuthStore } from '../../store/authStore';
import { useDashboardStore } from '../../store/dashboardStore';
import { fetchLatestImport } from '../../services/api';
import { ImportHistory } from '../../types/domain';

// Timezone offset map
const TIMEZONE_OFFSETS: Record<string, number> = {
  'Europe/Kaliningrad': 2,
  'Europe/Moscow': 3,
  'Europe/Samara': 4,
  'Asia/Yekaterinburg': 5,
  'Asia/Omsk': 6,
  'Asia/Krasnoyarsk': 7,
  'Asia/Irkutsk': 8,
  'Asia/Yakutsk': 9,
  'Asia/Vladivostok': 10,
  'Asia/Magadan': 11,
  'Asia/Kamchatka': 12,
};

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `navbar-link ${isActive ? 'navbar-link--active' : ''}`;

export const AppLayout = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore((state) => ({ user: state.user, logout: state.logout }));
  const token = useAuthStore((state) => state.token);
  const { subscribe, disconnect, surfaces, loadSurfaces } = useDashboardStore((state) => ({
    subscribe: state.subscribe,
    disconnect: state.disconnect,
    surfaces: state.surfaces,
    loadSurfaces: state.loadSurfaces,
  }));
  
  const [latestImport, setLatestImport] = useState<ImportHistory | null>(null);
  const [showUserMenu, setShowUserMenu] = useState(false);

  // Get timezone from settings
  const defaultSurface = surfaces.find(s => s.attributes?.isDefaultDashboard === true) || surfaces[0];
  const systemTimezone = defaultSurface?.attributes?.timezone || 'Asia/Yekaterinburg';
  const timezoneOffset = TIMEZONE_OFFSETS[systemTimezone] || 5;

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // Load latest import info
  const loadLatestImport = useCallback(async () => {
    try {
      const importData = await fetchLatestImport();
      setLatestImport(importData);
    } catch (error) {
      console.error('Failed to load latest import:', error);
    }
  }, []);

  useEffect(() => {
    if (token) {
      subscribe(token);
      loadLatestImport();
      loadSurfaces(); // Load surfaces to get timezone
      return () => disconnect();
    }
    return undefined;
  }, [token, subscribe, disconnect, loadLatestImport, loadSurfaces]);

  // Expose refresh function for ImportWizard to call after import
  useEffect(() => {
    (window as any).__refreshLatestImport = loadLatestImport;
    return () => {
      delete (window as any).__refreshLatestImport;
    };
  }, [loadLatestImport]);

  const formatImportTime = useCallback((timestamp: string | null) => {
    if (!timestamp) return null;
    const date = new Date(timestamp);
    
    // Format time in the selected timezone
    const options: Intl.DateTimeFormatOptions = { 
      hour: '2-digit', 
      minute: '2-digit',
      timeZone: systemTimezone
    };
    const fullOptions: Intl.DateTimeFormatOptions = { 
      hour: '2-digit', 
      minute: '2-digit',
      second: '2-digit',
      timeZone: systemTimezone
    };
    const dateOptions: Intl.DateTimeFormatOptions = { 
      day: '2-digit', 
      month: '2-digit', 
      year: 'numeric',
      timeZone: systemTimezone
    };
    
    const time = date.toLocaleTimeString('ru-RU', options);
    const dateStr = date.toLocaleDateString('ru-RU', dateOptions);
    const fullTime = date.toLocaleTimeString('ru-RU', fullOptions);
    const tzOffset = `UTC+${timezoneOffset}`;
    
    return { time, dateStr, fullTime, tzOffset };
  }, [systemTimezone, timezoneOffset]);

  const importInfo = latestImport?.completed_at 
    ? formatImportTime(latestImport.completed_at)
    : null;

  return (
    <div className="app-layout">
      <header className="navbar">
        <div className="navbar__left">
          <NavLink to="/" className="navbar__brand">
            Волковский ГОК
          </NavLink>
          <nav className="navbar__nav">
            <NavLink to="/" className={navLinkClass} end>
              Карта
            </NavLink>
            <NavLink to="/scheme" className={navLinkClass}>
              Технологическая схема ОФ
            </NavLink>
            <NavLink to="/tasks" className={navLinkClass}>
              Реестр задач
            </NavLink>
            {user?.roles.includes('admin') && (
              <NavLink to="/admin" className={navLinkClass}>
                Админка
              </NavLink>
            )}
          </nav>
        </div>
        
        <div className="navbar__right">
          {importInfo && (
            <div className="navbar__import-info">
              <div className="import-info__row1">
                <span className="import-info__icon">↻</span>
                <span className="import-info__label">Обновлено</span>
                <span className="import-info__time">{importInfo.time}</span>
              </div>
              <div className="import-info__row2">
                {importInfo.dateStr} • {importInfo.fullTime} ({importInfo.tzOffset})
              </div>
            </div>
          )}
          
          {user && (
            <div className="navbar__user" onClick={() => setShowUserMenu(!showUserMenu)}>
              <span className="navbar__user-icon">👤</span>
              <span className="navbar__user-name">{user.fullName ?? user.email}</span>
              <span className="navbar__user-arrow">▾</span>
              
              {showUserMenu && (
                <div className="user-dropdown">
                  <div className="user-dropdown__info">
                    <div className="user-dropdown__name">{user.fullName ?? user.email}</div>
                    <div className="user-dropdown__role">{user.roles.join(', ')}</div>
                  </div>
                  <button className="user-dropdown__logout" onClick={handleLogout}>
                    Выйти
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>
      
      <main className="app-layout__content">
        <Outlet />
      </main>
    </div>
  );
};
