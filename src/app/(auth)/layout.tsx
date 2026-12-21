export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center"><h1 className="text-2xl font-bold text-brand-700">BrokerFlow AI</h1><p className="mt-1 text-sm text-slate-500">Lead management for real estate teams</p></div>
        {children}
      </div>
    </div>
  );
}
