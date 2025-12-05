import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';

import { useAuthStore } from '../store/authStore';

export const RequireAuth = () => {
  const location = useLocation();
  const { token, user, loading, initialized, bootstrap } = useAuthStore((state) => ({
    token: state.token,
    user: state.user,
    loading: state.loading,
    initialized: state.initialized,
    bootstrap: state.bootstrap,
  }));

  useEffect(() => {
    if (!initialized) {
      void bootstrap();
    }
  }, [initialized, bootstrap]);

  if (!initialized || loading) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
        <span style={{ fontSize: 18, color: '#666' }}>Загрузка…</span>
      </div>
    );
  }

  if (!token || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
};




