"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { markMfaEnrolled } from "@/lib/auth/mfa-actions";
import { signOut } from "@/lib/auth/actions";

export function MfaSetupClient() {
  const [qrCodeSvg, setQrCodeSvg] = useState<string>("");
  const [secret, setSecret] = useState<string>("");
  const [factorId, setFactorId] = useState<string>("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<"enroll" | "verify">("enroll");

  const router = useRouter();
  // Using useState to avoid recreating the client on every render
  const [supabase] = useState(() => createClient());

  useEffect(() => {
    async function beginEnrollment() {
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp' });
      if (error) {
        setError(error.message);
        return;
      }
      setQrCodeSvg(data.totp.qr_code);
      setSecret(data.totp.secret);
      setFactorId(data.id);
      setStep("verify");
    }
    beginEnrollment();
  }, [supabase.auth.mfa]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code || code.length < 6) return;
    setLoading(true);
    setError(null);

    const challenge = await supabase.auth.mfa.challenge({ factorId });
    if (challenge.error) {
      setError(challenge.error.message);
      setLoading(false);
      return;
    }

    const verify = await supabase.auth.mfa.verify({
      factorId,
      challengeId: challenge.data.id,
      code,
    });

    if (verify.error) {
      setError(verify.error.message);
      setLoading(false);
      return;
    }

    // Now update database
    const markRes = await markMfaEnrolled();
    if (!markRes.ok) {
      setError(markRes.error || "Failed to update enrollment status.");
      setLoading(false);
      return;
    }

    // Success! Redirect to dashboard
    router.replace("/");
  };

  return (
    <div className="w-full max-w-md p-8 border border-border rounded-[var(--radius-panel)] bg-surface shadow-[var(--shadow-card)]">
      <div className="mx-auto w-12 h-12 bg-blue-500/20 rounded-full flex items-center justify-center mb-6">
        <span className="text-blue-500 text-2xl">🛡️</span>
      </div>
      
      <h1 className="text-2xl font-bold text-text mb-2 text-center tracking-tight">Set up 2FA</h1>
      
      {step === "enroll" && !error ? (
        <div className="flex justify-center items-center py-10">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-muted border-t-transparent" />
        </div>
      ) : error && step === "enroll" ? (
        <div className="text-sm text-danger bg-danger/10 p-3 rounded-[var(--radius-control)] text-center mb-6">
          {error}
        </div>
      ) : (
        <>
          <p className="text-muted text-sm mb-6 text-center leading-relaxed">
            Scan this QR code with an authenticator app like Google Authenticator or Authy.
          </p>

          <div className="flex justify-center mb-6">
             <div className="p-4 bg-white rounded-lg border border-border inline-block"
               dangerouslySetInnerHTML={{ __html: qrCodeSvg }} />
          </div>

          <div className="text-center mb-6">
            <span className="text-xs text-muted block mb-1">Manual entry code:</span>
            <code className="text-sm font-mono bg-bg px-2 py-1 rounded text-text select-all">{secret}</code>
          </div>

          <form onSubmit={handleVerify} className="space-y-4">
            <div>
              <label htmlFor="code" className="block text-sm font-medium text-text mb-1.5">
                Verification Code
              </label>
              <input
                id="code"
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                className="w-full h-11 px-4 rounded-[var(--radius-control)] border border-border bg-bg text-text focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono tracking-widest text-center text-lg"
              />
            </div>
            {error && (
              <div className="text-sm text-danger bg-danger/10 p-3 rounded-[var(--radius-control)]">
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={loading || code.length < 6}
              className="w-full h-11 inline-flex items-center justify-center rounded-[var(--radius-control)] bg-blue-600 text-white hover:bg-blue-700 transition-colors font-medium disabled:opacity-50"
            >
              {loading ? "Verifying..." : "Verify & Continue"}
            </button>
          </form>
        </>
      )}
      
      <form action={signOut} className="mt-6">
        <button type="submit" className="w-full text-sm text-muted hover:text-text transition-colors text-center">
          Sign out for now
        </button>
      </form>
    </div>
  );
}
