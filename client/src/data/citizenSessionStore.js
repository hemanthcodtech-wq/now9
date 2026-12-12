// Central Citizen Session & Active Constituency Sync for NowNine
// Synchronizes active mobile login / location with /api/v1/public/sessions/citizen
import { recordCustomerActivity } from './customerActivityStore.js';
import { publicService } from '../services/publicService.js';

export const ACTIVE_CITIZEN_SESSION_KEY = 'now9_active_citizen_session_v2';
export const CITIZEN_SESSION_EVENT = 'now9_citizen_session_updated';

let citizenBroadcastChannel = null;
try {
  if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
    citizenBroadcastChannel = new BroadcastChannel('now9_citizen_sync_channel');
  }
} catch {}

export function getConstituencyKeyFromLocation(location) {
  if (!location || location.isAllLocations || location.id === 'all-locations') return null;
  if (location.constituencyKey) return String(location.constituencyKey).toLowerCase();
  const assemblyRaw = String(location.assembly || '').toLowerCase();
  const text = `${location.id || ''} ${assemblyRaw} ${location.city || ''} ${location.locality || ''} ${location.district || ''}`.toLowerCase();
  if (text.includes('kaikaluru') || text.includes('kalidindi') || text.includes('pedalanka')) return 'kaikaluru';
  if (text.includes('visakhapatnam east') || text.includes('rushikonda') || assemblyRaw === 'visakhapatnam') return 'visakhapatnam';
  if (text.includes('vijayawada central') || text.includes('benz circle') || assemblyRaw === 'vijayawada') return 'vijayawada';
  if (text.includes('guntur west') || text.includes('brodipet') || assemblyRaw === 'guntur') return 'guntur';
  if (text.includes('l. b. nagar') || text.includes('lb nagar') || text.includes('almasguda')) return 'lbnagar';
  if (text.includes('jubilee hills') || text.includes('banjara hills')) return 'jubileehills';
  if (text.includes('serilingampally') || text.includes('gachibowli')) return 'serilingampally';
  if (text.includes('kukatpally')) return 'kukatpally';
  if (text.includes('mahabubnagar')) return 'mahabubnagar';
  if (text.includes('munugode')) return 'munugode';
  if (text.includes('gajwel')) return 'gajwel';
  if (text.includes('kurnool')) return 'kurnool';
  if (text.includes('chandragiri')) return 'chandragiri';
  if (text.includes('tirupati')) return 'tirupati';

  const cleanedAssembly = assemblyRaw
    .replace(/\s*assembly\s*constituency\s*/gi, '')
    .replace(/\s*constituency\s*/gi, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  if (cleanedAssembly && !cleanedAssembly.includes('auto')) return cleanedAssembly;
  if ((location?.state || '').toLowerCase().includes('andhra')) return 'visakhapatnam';
  return 'mahabubnagar';
}

export function getActiveCitizenSession() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(ACTIVE_CITIZEN_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function recordCitizenLogin({ location, userPhone = '', method = 'Mobile OTP' }) {
  if (typeof window === 'undefined') return null;
  const constituencyKey = getConstituencyKeyFromLocation(location);
  const locality = location?.locality || location?.city || 'Local Area';
  const assembly = location?.assembly || `${locality} Assembly Constituency`;
  const state = location?.state || 'Telangana';
  const district = location?.district || location?.city || '';

  const session = {
    id: `SES-${Date.now().toString().slice(-4)}`,
    constituencyKey,
    locality,
    assembly,
    district,
    state,
    parties: location?.parties || [],
    userPhone,
    method,
    loginTime: Date.now(),
    timestampFormatted: new Date().toLocaleTimeString(),
    status: 'Live Active Citizen'
  };

  try {
    localStorage.setItem(ACTIVE_CITIZEN_SESSION_KEY, JSON.stringify(session));
    window.dispatchEvent(new CustomEvent(CITIZEN_SESSION_EVENT, { detail: session }));
    if (citizenBroadcastChannel) {
      citizenBroadcastChannel.postMessage({ type: 'CITIZEN_LOGIN', session });
    }
    recordCustomerActivity({
      type: 'login',
      title: `Citizen Logged In (${assembly})`,
      detail: `Citizen signed in via ${method} from ${locality} (${state}).`,
      location: `${locality}, ${assembly}`,
      icon: '📍',
      badgeColor: 'emerald',
      badgeText: 'Live Citizen Login'
    });
  } catch {}

  publicService
    .recordCitizenSession({
      constituencyKey,
      locality,
      assembly,
      district,
      state,
      userPhone,
      method
    })
    .catch(() => {});

  return session;
}

export function subscribeCitizenSession(callback) {
  if (typeof window === 'undefined') return () => {};
  const handler = (e) => callback(e?.detail || getActiveCitizenSession());
  const channelHandler = (e) => {
    if (e?.data?.session) callback(e.data.session);
  };
  window.addEventListener(CITIZEN_SESSION_EVENT, handler);
  window.addEventListener('storage', handler);
  if (citizenBroadcastChannel) citizenBroadcastChannel.addEventListener('message', channelHandler);
  return () => {
    window.removeEventListener(CITIZEN_SESSION_EVENT, handler);
    window.removeEventListener('storage', handler);
    if (citizenBroadcastChannel) citizenBroadcastChannel.removeEventListener('message', channelHandler);
  };
}
