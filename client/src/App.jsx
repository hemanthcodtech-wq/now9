import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { AppRoutes } from './routes';
import ErrorBoundary from './components/ErrorBoundary';

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AppProvider>
          <div className="min-h-screen bg-[#070709] text-white font-sans antialiased selection:bg-amber-400 selection:text-black">
            <AppRoutes />
          </div>
        </AppProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
