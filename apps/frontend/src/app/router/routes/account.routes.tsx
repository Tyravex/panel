import { ServiceScheduleHistoryPage } from '@/pages/services/ServiceScheduleHistoryPage';
import { ServiceDomainsPage } from '@/pages/services/ServiceDomainsPage';
import { ServiceFileEditorPage } from '@/pages/services/ServiceFileEditorPage';
import { ServiceEnvironmentPage } from '@/pages/services/ServiceEnvironmentPage';
import type { RouteObject } from 'react-router-dom';
import { ServiceConfigurationPage } from '@/pages/services/ServiceConfigurationPage';
import { DashboardPage } from '@/pages/dashboard/DashboardPage';
import { ProfilePage } from '@/pages/profile/ProfilePage';
import { SettingsPage } from '@/pages/settings';
import { ServiceDetailsPage } from '@/pages/dashboard/ServiceDetailsPage';
import { EggTagsPage } from '@/pages/settings/EggTagsPage';
import { NotificationsPage } from '@/pages/notifications/NotificationsPage';

export const accountRoutes: RouteObject[] = [
  { path: '/services/:id/domains', element: <ServiceDomainsPage /> },
  { path: '/', element: <DashboardPage /> },
  { path: '/dashboard', element: <DashboardPage /> },
  { path: '/profile', element: <ProfilePage /> },
  { path: '/settings', element: <SettingsPage /> },
  { path: '/notifications', element: <NotificationsPage /> },
  { path: '/settings/egg-tags', element: <EggTagsPage /> },
  { path: '/services/:id', element: <ServiceDetailsPage /> },
  { path: '/services/:id/files/edit', element: <ServiceFileEditorPage /> },
  { path: '/services/:id/schedules/history', element: <ServiceScheduleHistoryPage /> },
  { path: '/services/:id/environment', element: <ServiceEnvironmentPage /> },
  { path: '/services/:id/configuration', element: <ServiceConfigurationPage /> },
];
