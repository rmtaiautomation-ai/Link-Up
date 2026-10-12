import { z } from "zod";

/**
 * Environment validation.
 *
 * Rules this file enforces (Module 1 plan, §2 "Portability guarantee"):
 *  - Every secret arrives through an environment variable, never a literal.
 *  - A missing or malformed key is a loud startup failure, not a runtime mystery.
 *  - The service-role key is server-only and must never be read from client code.
 */

const clientSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({
    error: "NEXT_PUBLIC_SUPABASE_URL must be the full https URL of the Supabase project.",
  }),
  // Supabase renamed the browser key from "anon" to "publishable" (sb_publishable_…).
  // The variable follows the dashboard so there is nothing to translate when copying.
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .min(20, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is missing or truncated."),
  NEXT_PUBLIC_SITE_URL: z.url().default("http://localhost:3000"),
});

const serverSchema = z.object({
  // Formerly the "service_role" key (sb_secret_…). Bypasses RLS entirely.
  SUPABASE_SECRET_KEY: z
    .string()
    .min(20, "SUPABASE_SECRET_KEY is missing or truncated.")
    .optional()
    .refine((v) => v === undefined || !v.startsWith("sb_publishable_"), {
      error:
        "SUPABASE_SECRET_KEY holds a publishable key. The secret key starts with sb_secret_ and is revealed under Settings -> API Keys.",
    }),
  CALCOM_WEBHOOK_SECRET: z.string().optional(),
  CALCOM_ORG_ID: z.string().uuid().optional(),
});

function parse<T extends z.ZodType>(schema: T, source: unknown, scope: string): z.infer<T> {
  const result = schema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("\n");
    throw new Error(
      `Invalid ${scope} environment configuration.\n${details}\n\n` +
        `Copy .env.example to .env.local and fill in the values. Never commit .env.local.`,
    );
  }
  return result.data;
}

/** Safe to read from the browser. Values are inlined at build time by Next.js. */
export const clientEnv = parse(
  clientSchema,
  {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  },
  "client",
);

/**
 * Server-only. Throws if called from the browser bundle so a service-role key
 * can never be leaked by an accidental import into a client component.
 */
export function serverEnv() {
  if (typeof window !== "undefined") {
    throw new Error("serverEnv() was called in the browser. Server secrets stay on the server.");
  }
  return parse(
    serverSchema,
    { 
      SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
      CALCOM_WEBHOOK_SECRET: process.env.CALCOM_WEBHOOK_SECRET,
      CALCOM_ORG_ID: process.env.CALCOM_ORG_ID,
    },
    "server",
  );
}
