import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#F5F6F8] text-[#1E293B] flex items-center justify-center p-6">
      <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-4 shadow-xs">
        <div className="text-xs font-mono font-semibold text-teal-700">404</div>
        <h1 className="text-lg font-bold text-slate-900">Page not found</h1>
        <p className="text-xs text-slate-600">
          The page you requested could not be found. Return to the TruckBuddy workspace.
        </p>
        <Link
          href="/"
          className="inline-flex items-center justify-center w-full min-h-[44px] rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors"
        >
          Back to Home
        </Link>
      </div>
    </div>
  );
}
