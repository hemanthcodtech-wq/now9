import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected application error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#070709] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-[#111218] border border-amber-500/40 p-6 text-center space-y-4 shadow-2xl">
            <div className="w-12 h-12 rounded-full bg-amber-500/15 border border-amber-400 text-amber-400 flex items-center justify-center mx-auto text-xl font-black">
              !
            </div>
            <h1 className="text-lg font-black text-white">Something went wrong</h1>
            <p className="text-xs text-gray-400">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F8CD55] to-[#E3A336] text-black font-extrabold text-xs cursor-pointer"
            >
              Reload NOW 9
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
