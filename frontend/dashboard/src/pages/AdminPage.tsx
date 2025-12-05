import { useState, useEffect } from 'react';
import { Navigate } from 'react-router-dom';

import { MapsTab } from '../components/admin/MapsTab';
import { ObjectsTab } from '../components/admin/ObjectsTab';
import { GeometryTab } from '../components/admin/GeometryTab';
import { UsersTab } from '../components/admin/UsersTab';
import { RolesTab } from '../components/admin/RolesTab';
import { SystemSettingsTab } from '../components/admin/SystemSettingsTab';
import { TasksTab } from '../components/admin/TasksTab';
import { TechSchemeTab } from '../components/admin/TechSchemeTab';
import { useAuthStore } from '../store/authStore';
import { useDashboardStore } from '../store/dashboardStore';

export const AdminPage = () => {
  const [activeTab, setActiveTab] = useState<'objects' | 'geometry' | 'maps' | 'users' | 'roles' | 'settings' | 'tasks' | 'scheme'>('objects');
  const user = useAuthStore((state) => state.user);
  const loadOverview = useDashboardStore((state) => state.loadOverview);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // Проверка прав доступа
  if (!user?.roles.includes('admin')) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="admin-page">
      <div className="admin-tabs">
        <button
          className={`admin-tab ${activeTab === 'objects' ? 'admin-tab--active' : ''}`}
          onClick={() => setActiveTab('objects')}
        >
          Объекты
        </button>
        <button
          className={`admin-tab ${activeTab === 'geometry' ? 'admin-tab--active' : ''}`}
          onClick={() => setActiveTab('geometry')}
        >
          Геометрия
        </button>
        <button
          className={`admin-tab ${activeTab === 'maps' ? 'admin-tab--active' : ''}`}
          onClick={() => setActiveTab('maps')}
        >
          Карты
        </button>
        <button
          className={`admin-tab ${activeTab === 'users' ? 'admin-tab--active' : ''}`}
          onClick={() => setActiveTab('users')}
        >
          Пользователи
        </button>
        <button
          className={`admin-tab ${activeTab === 'roles' ? 'admin-tab--active' : ''}`}
          onClick={() => setActiveTab('roles')}
        >
          Роли
        </button>
        <button
          className={`admin-tab ${activeTab === 'settings' ? 'admin-tab--active' : ''}`}
          onClick={() => setActiveTab('settings')}
        >
          Настройки системы
        </button>
        <button
          className={`admin-tab ${activeTab === 'tasks' ? 'admin-tab--active' : ''}`}
          onClick={() => setActiveTab('tasks')}
        >
          Реестр задач
        </button>
        <button
          className={`admin-tab ${activeTab === 'scheme' ? 'admin-tab--active' : ''}`}
          onClick={() => setActiveTab('scheme')}
        >
          Технологическая схема
        </button>
      </div>

      <div className="admin-tab-content">
        {activeTab === 'objects' && <ObjectsTab />}
        {activeTab === 'geometry' && <GeometryTab />}
        {activeTab === 'maps' && <MapsTab />}
        {activeTab === 'users' && <UsersTab />}
        {activeTab === 'roles' && <RolesTab />}
        {activeTab === 'settings' && <SystemSettingsTab />}
        {activeTab === 'tasks' && <TasksTab />}
        {activeTab === 'scheme' && <TechSchemeTab />}
      </div>
    </div>
  );
};

