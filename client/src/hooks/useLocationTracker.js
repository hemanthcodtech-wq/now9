import { useState, useCallback, useEffect } from 'react';
import {
  DEFAULT_DETECTED_LOCATION,
  fetchLiveUserAddress
} from '../data/locationConstituencyData';
import { recordCustomerActivity } from '../data/customerActivityStore';
import { recordCitizenLogin } from '../data/citizenSessionStore';

export function useLocationTracker({ disabled = false } = {}) {
  const [currentLocation, setCurrentLocation] = useState(null);
  const [isLocating, setIsLocating] = useState(!disabled);
  const [locationToast, setLocationToast] = useState(null);

  const detectLiveGpsLocation = useCallback(() => {
    if (disabled) {
      setIsLocating(false);
      return;
    }

    setIsLocating(true);

    const finishLocating = (resolvedLocation = null) => {
      const finalLoc = resolvedLocation || DEFAULT_DETECTED_LOCATION;
      setCurrentLocation(finalLoc);
      recordCustomerActivity({
        type: 'location',
        title: 'Citizen Geofence Synced',
        detail: `Citizen location in ${finalLoc.locality || finalLoc.city} (${finalLoc.assembly})`,
        location: `${finalLoc.locality || finalLoc.city}, ${finalLoc.assembly}`,
        icon: '📍',
        badgeColor: 'sky',
        badgeText: 'GPS Verified'
      });
      recordCitizenLogin({
        location: finalLoc,
        method: resolvedLocation ? 'Auto GPS Detection' : 'Live Citizen Session'
      });
      setIsLocating(false);
    };

    if (typeof window !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const resolved = await fetchLiveUserAddress(pos.coords.latitude, pos.coords.longitude);
            finishLocating(resolved);
            setLocationToast({
              title: `📍 Located: ${resolved.locality || resolved.city}, ${resolved.city}`,
              subtitle: `${resolved.assembly} • ${resolved.parties?.length || 0} Political Parties Active`
            });
            setTimeout(() => setLocationToast(null), 4500);
          } catch {
            finishLocating(null);
          }
        },
        () => finishLocating(null),
        { timeout: 10000, enableHighAccuracy: true, maximumAge: 0 }
      );
    } else {
      finishLocating(null);
    }
  }, [disabled]);

  const handleLocationChange = useCallback((newLoc) => {
    setCurrentLocation(newLoc);
    if (newLoc) {
      recordCustomerActivity({
        type: 'location',
        title: 'Constituency Changed',
        detail: `Citizen selected ${newLoc.locality || newLoc.assembly} (${newLoc.district || newLoc.state || ''})`,
        location: `${newLoc.locality || newLoc.city || ''}, ${newLoc.assembly || ''}`,
        icon: '📍',
        badgeColor: 'sky',
        badgeText: 'Constituency Selection'
      });
      recordCitizenLogin({
        location: newLoc,
        method: 'Manual Constituency Selection'
      });
    }
  }, []);

  useEffect(() => {
    if (disabled) {
      setIsLocating(false);
      return;
    }
    detectLiveGpsLocation();
  }, [disabled, detectLiveGpsLocation]);

  return {
    currentLocation,
    isLocating,
    locationToast,
    setLocationToast,
    detectLiveGpsLocation,
    handleLocationChange
  };
}
