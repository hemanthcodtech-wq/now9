// Central Customer / Citizen Live Activity Store for NowNine
// Persists citizen interactions to MongoDB /api/v1/public/activity
import { publicService } from '../services/publicService.js';

export const CUSTOMER_ACTIVITY_KEY = 'now9_customer_activities_v1';
export const CUSTOMER_ACTIVITY_EVENT = 'now9_customer_activity_event';

export const INITIAL_ACTIVITIES = [];

export function getCustomerActivities() {
  if (typeof window === 'undefined') return INITIAL_ACTIVITIES;
  try {
    const raw = localStorage.getItem(CUSTOMER_ACTIVITY_KEY);
    if (!raw) return INITIAL_ACTIVITIES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : INITIAL_ACTIVITIES;
  } catch {
    return INITIAL_ACTIVITIES;
  }
}

let counter = Date.now() % 10000;

export function recordCustomerActivity({
  type = 'general',
  title = 'Customer Interaction',
  detail = '',
  location = 'Citizen App',
  icon = '⚡',
  badgeColor = 'amber',
  badgeText = 'Activity',
  metadata = {}
}) {
  if (typeof window === 'undefined') return null;
  counter += 1;
  const newActivity = {
    id: `ACT-${counter}`,
    type,
    title,
    detail,
    location,
    time: 'Just now',
    timestamp: Date.now(),
    icon,
    badgeColor,
    badgeText,
    metadata
  };

  const updated = [newActivity, ...getCustomerActivities()].slice(0, 80);
  try {
    localStorage.setItem(CUSTOMER_ACTIVITY_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent(CUSTOMER_ACTIVITY_EVENT, { detail: { newActivity, activities: updated } }));
  } catch {}

  publicService
    .recordActivity({ type, title, detail, location, icon, badgeColor, badgeText, metadata })
    .catch(() => {});

  return newActivity;
}

export function clearCustomerActivities() {
  if (typeof window === 'undefined') return [];
  try {
    localStorage.setItem(CUSTOMER_ACTIVITY_KEY, JSON.stringify([]));
    window.dispatchEvent(new CustomEvent(CUSTOMER_ACTIVITY_EVENT, { detail: { newActivity: null, activities: [] } }));
  } catch {}
  return [];
}

export function subscribeCustomerActivities(callback) {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback(getCustomerActivities());
  window.addEventListener(CUSTOMER_ACTIVITY_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(CUSTOMER_ACTIVITY_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}
