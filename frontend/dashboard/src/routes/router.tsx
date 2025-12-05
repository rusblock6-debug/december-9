import { createBrowserRouter, createRoutesFromElements, Route } from 'react-router-dom';

import { AppLayout } from '../components/layout/AppLayout';
import { RequireAuth } from './RequireAuth';
import { AdminPage } from '../pages/AdminPage';
import { LoginPage } from '../pages/LoginPage';
import { MainDashboardPage } from '../pages/MainDashboardPage';
import { SettingsPage } from '../pages/SettingsPage';
import { TasksRegistryPage } from '../pages/TasksRegistryPage';
import { TechSchemePage } from '../pages/TechSchemePage';

export const router = createBrowserRouter(
  createRoutesFromElements(
    <>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<MainDashboardPage />} />
          <Route path="/tasks" element={<TasksRegistryPage />} />
          <Route path="/scheme" element={<TechSchemePage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>
    </>
  )
);

