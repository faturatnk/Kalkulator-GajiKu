import React from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { isCapacitorNative } from './utils/nativeFileDownload';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan saat memuat tampilan.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('AppErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#f5faff] flex items-center justify-center p-6 text-slate-900">
          <div className="w-full max-w-md bg-white border border-sky-200 rounded-2xl p-6 shadow-xs text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 font-bold text-lg">
              !
            </div>
            <div className="space-y-1.5">
              <h1 className="font-display text-lg font-bold text-slate-900">
                Terjadi Kendala Tampilan
              </h1>
              <p className="text-xs text-slate-600 leading-relaxed">
                Aplikasi mengalami error tak terduga. Data tersimpan Anda tetap aman di perangkat.
              </p>
              {this.state.message && (
                <p className="text-[11px] font-mono text-rose-700 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2 break-words">
                  {this.state.message}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full h-10 px-4 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors cursor-pointer"
            >
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

// Nonaktifkan pinch-zoom (multi-touch / Safari gesture / Ctrl+wheel) agar tampilan aplikasi tetap fix
if (typeof window !== 'undefined') {
  const preventMultiTouchZoom = (event: TouchEvent) => {
    if (event.touches.length > 1) {
      event.preventDefault();
    }
  };
  document.addEventListener('touchstart', preventMultiTouchZoom, { passive: false });
  document.addEventListener('touchmove', preventMultiTouchZoom, { passive: false });

  const preventGestureZoom = (event: Event) => {
    event.preventDefault();
  };
  document.addEventListener('gesturestart', preventGestureZoom, { passive: false });
  document.addEventListener('gesturechange', preventGestureZoom, { passive: false });
  document.addEventListener('gestureend', preventGestureZoom, { passive: false });

  document.addEventListener(
    'wheel',
    (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
      }
    },
    { passive: false }
  );
}

if (!isCapacitorNative()) {
  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
