import React, { Suspense, lazy, useCallback, useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import MobileShellLayout from '../layouts/MobileShellLayout';
import {
  ScreenLogin,
  Screen1Splash,
  Screen2Home,
  Screen3Survey,
  Screen4LiveDebates,
  Screen5ShortVideos,
  Screen6CommonPeople,
  Screen8ShortVideoPlayer,
  Screen9LiveDebateDetail,
  ScreenNews,
  ScreenBigBoss
} from '../components/NowNineReferenceScreens';
import { useAppContext } from '../context/AppContext';
import { ROUTES, resolveRouteFromScreenId } from './routeConfig';

const NowNineAdminDashboard = lazy(() => import('../components/NowNineAdminDashboard'));

function RouteLoader() {
  return (
    <div className="w-full min-h-screen bg-[#070709] text-amber-300 flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-amber-400 border-t-transparent animate-spin" />
        <span className="text-xs font-bold tracking-wider uppercase">Loading NOW 9...</span>
      </div>
    </div>
  );
}

export default function AppRoutes() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    currentLocation,
    handleLocationChange,
    isLocating,
    detectLiveGpsLocation,
    selectedSurveyParty,
    setSelectedSurveyParty
  } = useAppContext();

  const handleNav = useCallback(
    (targetId) => {
      navigate(resolveRouteFromScreenId(targetId));
    },
    [navigate]
  );

  // Preserve legacy ?admin=true, ?screen=admin, and #admin deep links
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const hash = (location.hash || '').toLowerCase();
    if (
      (params.get('admin') === 'true' ||
        params.get('screen') === 'admin' ||
        hash === '#admin' ||
        hash === '#/admin') &&
      location.pathname !== ROUTES.ADMIN &&
      !location.pathname.startsWith(`${ROUTES.ADMIN}/`)
    ) {
      navigate(ROUTES.ADMIN_DASHBOARD, { replace: true });
    }
  }, [location.search, location.hash, location.pathname, navigate]);

  const sharedLocationProps = {
    currentLocation,
    onLocationChange: handleLocationChange,
    isLocating,
    onDetectLiveGps: detectLiveGpsLocation
  };

  const loginElement = (
    <ScreenLogin
      onLoginSuccess={() => handleNav('home')}
      onSkipToHome={() => handleNav('home')}
      onNavigate={handleNav}
      {...sharedLocationProps}
    />
  );

  return (
    <Suspense fallback={<RouteLoader />}>
      <Routes>
        {/* Redirect legacy /admin/news route completely to /admin/jobs */}
        <Route path="/admin/news" element={<Navigate to={ROUTES.ADMIN_JOBS} replace />} />
        <Route path="/admin/news/*" element={<Navigate to={ROUTES.ADMIN_JOBS} replace />} />

        {/* Full-screen Lazy-Loaded Admin Command Center */}
        <Route
          path={`${ROUTES.ADMIN}/*`}
          element={
            <NowNineAdminDashboard
              onClose={() => navigate(ROUTES.HOME)}
              onSwitchToMobile={() => navigate(ROUTES.HOME)}
              currentLocation={currentLocation}
            />
          }
        />

        {/* Mobile Chassis Citizen Routes */}
        <Route element={<MobileShellLayout />}>
          <Route path={ROUTES.ROOT} element={loginElement} />
          <Route path={ROUTES.LOGIN} element={loginElement} />
          <Route
            path={ROUTES.SPLASH}
            element={
              <Screen1Splash
                onGetStarted={() => handleNav('login')}
                onNavigate={handleNav}
              />
            }
          />
          <Route
            path={ROUTES.HOME}
            element={
              <Screen2Home
                onNavigate={handleNav}
                {...sharedLocationProps}
                selectedParty={selectedSurveyParty}
                onSelectSurveyParty={setSelectedSurveyParty}
              />
            }
          />
          <Route
            path={ROUTES.SURVEY}
            element={
              <Screen3Survey
                onBack={() => handleNav('home')}
                onFinish={() => handleNav('home')}
                onNavigate={handleNav}
                selectedParty={selectedSurveyParty}
                {...sharedLocationProps}
                onSelectSurveyParty={setSelectedSurveyParty}
              />
            }
          />
          <Route
            path={ROUTES.LIVE_DEBATES}
            element={
              <Screen4LiveDebates
                onBack={() => handleNav('home')}
                onSelectDebate={() => handleNav('debate-detail')}
                onNavigate={handleNav}
              />
            }
          />
          <Route
            path={ROUTES.DEBATE_DETAIL}
            element={
              <Screen9LiveDebateDetail
                onBack={() => handleNav('live-debates')}
                onNavigate={handleNav}
              />
            }
          />
          <Route
            path={ROUTES.JOBS}
            element={
              <ScreenNews
                onBack={() => handleNav('home')}
                onNavigate={handleNav}
              />
            }
          />
          <Route path="/news" element={<Navigate to={ROUTES.JOBS} replace />} />
          <Route
            path={ROUTES.SHORT_VIDEOS}
            element={
              <Screen5ShortVideos
                onBack={() => handleNav('home')}
                onSelectShort={() => handleNav('video-player')}
                onNavigate={handleNav}
              />
            }
          />
          <Route
            path={ROUTES.VIDEO_PLAYER}
            element={
              <Screen8ShortVideoPlayer
                onBack={() => handleNav('short-videos')}
                onNavigate={handleNav}
              />
            }
          />
          <Route
            path={ROUTES.COMMON_PEOPLE}
            element={
              <Screen6CommonPeople
                onBack={() => handleNav('home')}
                onNavigate={handleNav}
                onSelectStory={() => handleNav('video-player')}
                currentLocation={currentLocation}
              />
            }
          />
          <Route
            path={ROUTES.SHOWS}
            element={
              <ScreenBigBoss
                onBack={() => handleNav('home')}
                onNavigate={handleNav}
              />
            }
          />
          <Route path="/boss-of-house" element={<Navigate to={ROUTES.SHOWS} replace />} />
          <Route path="*" element={<Navigate to={ROUTES.HOME} replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
