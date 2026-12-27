import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  LayoutDashboard,
  Plus,
  Settings,
} from 'lucide-react';

export interface NavItem {
  id: string;
  label: string;
  shortLabel: string;
  path: string;
  icon: LucideIcon;
  ownerOnly?: boolean;
  isCenterCta?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    shortLabel: 'Home',
    path: '/',
    icon: LayoutDashboard,
  },
  {
    id: 'add',
    label: '+ Add Data',
    shortLabel: 'Add',
    path: '/add',
    icon: Plus,
    isCenterCta: true,
  },
  {
    id: 'notifications',
    label: 'Notifications',
    shortLabel: 'Alerts',
    path: '/notifications',
    icon: Bell,
    ownerOnly: true,
  },
  {
    id: 'reports',
    label: 'Reports & Analytics',
    shortLabel: 'Reports',
    path: '/reports',
    icon: BarChart3,
    ownerOnly: true,
  },
  {
    id: 'houses',
    label: 'Houses & Batches',
    shortLabel: 'Houses',
    path: '/houses',
    icon: Building2,
    ownerOnly: true,
  },
  {
    id: 'audit-logs',
    label: 'Activity & Audit Logs',
    shortLabel: 'Audit Logs',
    path: '/audit-logs',
    icon: Activity,
    ownerOnly: true,
  },
  {
    id: 'settings',
    label: 'Settings & Setup',
    shortLabel: 'Settings',
    path: '/settings',
    icon: Settings,
    ownerOnly: true,
  },
];
