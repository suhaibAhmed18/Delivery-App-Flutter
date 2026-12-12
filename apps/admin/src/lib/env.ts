import { z } from "zod";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * An origin (scheme, host, port; no path). It must use https, except on this
 * machine's loopback address: that traffic never leaves the computer, and it
 * lets a production build be tested against the local stack.
 */
function origin(name: string) {
  return z.string({ error: `${name} is not set` }).transform((value, ctx) => {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      ctx.addIssue({ code: "custom", message: `${name} is not a URL` });
      return z.NEVER;
    }
    const local = LOCAL_HOSTS.has(url.hostname);
    const secure = url.protocol === "https:" || (url.protocol === "http:" && local);
    if (!secure) {
      ctx.addIssue({ code: "custom", message: `${name} must use https` });
      return z.NEVER;
    }
    if ((url.pathname !== "/" && url.pathname !== "") || url.search || url.hash || url.username) {
      ctx.addIssue({ code: "custom", message: `${name} must be an origin, with no path` });
      return z.NEVER;
    }
    return url.origin;
  });
}

function schema(production: boolean) {
  return z.object({
    SUPABASE_URL: origin("SUPABASE_URL"),
    SUPABASE_PUBLISHABLE_KEY: z
      .string({ error: "SUPABASE_PUBLISHABLE_KEY is not set" })
      // A secret key here would hand every visitor's request full database
      // access; only the publishable key belongs on a web server.
      .regex(/^sb_publishable_[A-Za-z0-9_-]+$/, "SUPABASE_PUBLISHABLE_KEY must be a publishable key"),
    API_URL: origin("API_URL"),
    SUPPORT_EMAIL: production
      ? z.email("SUPPORT_EMAIL must be an email address").refine((v) => !v.endsWith("@example.com"), {
          message: "SUPPORT_EMAIL must be a real address in production",
        })
      : z.email("SUPPORT_EMAIL must be an email address").default("support@example.com"),
  });
}

export type Env = z.infer<ReturnType<typeof schema>>;

/** Reads and checks the settings; throws one message listing every problem. */
export function parseEnv(source: Record<string, string | undefined>, production: boolean): Env {
  const result = schema(production).safeParse(source);
  if (!result.success) {
    throw new Error(`Website settings: ${result.error.issues.map((i) => i.message).join("; ")}`);
  }
  return result.data;
}

let cached: Env | undefined;

/** The website's settings, checked once per server process. */
export function env(): Env {
  cached ??= parseEnv(process.env, process.env.NODE_ENV === "production");
  return cached;
}
