import Link from "next/link";

export default function MfaSetupPage() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4 bg-bg">
      <div className="w-full max-w-md p-8 border border-border rounded-[var(--radius-panel)] bg-surface text-center shadow-[var(--shadow-card)]">
        <div className="mx-auto w-12 h-12 bg-danger/20 rounded-full flex items-center justify-center mb-6">
          <span className="text-danger text-2xl">🔒</span>
        </div>
        
        <h1 className="text-2xl font-bold text-text mb-4 tracking-tight">2FA Required</h1>
        
        <p className="text-muted text-base mb-6 leading-relaxed">
          Administrator roles require Two-Factor Authentication. You must complete your security setup to access the dashboard.
        </p>
        
        <div className="text-sm font-medium text-warning mb-8 p-4 bg-warning/10 border border-warning/20 rounded-[var(--radius-control)]">
          (Note: Module 9 implements the enforcement. Actual enrolment flow is slated for a future module.)
        </div>
        
        <form action="/api/auth/signout" method="POST">
          <button type="submit" className="w-full h-11 inline-flex items-center justify-center rounded-[var(--radius-control)] bg-surface-raised border border-border text-text hover:bg-border transition-colors font-medium">
            Sign out for now
          </button>
        </form>
      </div>
    </div>
  );
}
