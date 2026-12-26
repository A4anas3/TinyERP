import type { ComponentType } from 'react';
import type { RouteObject } from 'react-router-dom';
import type { AppRole } from './auth';

export type MenuKey =
  | 'dashboard'
  | 'enquiries'
  | 'learners'
  | 'courses'
  | 'scheduling'
  | 'calls'
  | 'instructors'
  | 'vehicles'
  | 'training'
  | 'licence'
  | 'billing'
  | 'notifications'
  | 'reports'
  | 'settings';

export type NavGroupKey = 'overview' | 'operations' | 'training' | 'finance' | 'system';

export type NavIconName =
  | 'layout-dashboard'
  | 'phone-incoming'
  | 'users'
  | 'book-open'
  | 'calendar-clock'
  | 'phone-call'
  | 'user-check'
  | 'car'
  | 'clipboard-check'
  | 'id-card'
  | 'receipt'
  | 'bell'
  | 'bar-chart-3'
  | 'settings'
  | 'baby'
  | 'clock'
  | 'wallet'
  | 'graduation-cap';

/**
 * Frozen contract for WP8, WP9, and WP10 feature modules.
 * Each feature folder exports `routes: RouteObject[]` (and optionally `featureNavItems`).
 */
export interface MenuItemConfig {
  id: string;
  menuKey: MenuKey;
  label: string;
  path: string;
  group: NavGroupKey;
  order: number;
  icon: NavIconName;
  allowedRoles: readonly AppRole[];
  mobilePrimary?: boolean;
  badgeKey?: 'notifications';
}

export interface FeatureRouteContract {
  id: string;
  path: string;
  label: string;
  icon: NavIconName;
  order: number;
  allowedRoles: readonly AppRole[];
  lazy: () => Promise<{ default: ComponentType }>;
}

export interface FeatureModuleExport {
  routes: RouteObject[];
}
