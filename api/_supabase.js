// Talks to Supabase's REST API with the secret key, which stays on the server.
// The rankings table has row level security on and no public policies, so the
// browser can only read and write through /api/rankings and /api/submit.
// Supabase's new secret keys (sb_secret_...) go in the apikey header only.

const URL_ = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

export function supabase(path, init = {}) {
  if (!URL_ || !KEY) throw new Error("Supabase isn't configured");
  const headers = { apikey: KEY, "content-type": "application/json", ...(init.headers || {}) };
  // legacy service_role keys are JWTs and also need the Authorization header
  if (KEY.startsWith("eyJ")) headers.authorization = `Bearer ${KEY}`;
  return fetch(`${URL_.replace(/\/+$/, "")}/rest/v1/${path}`, { ...init, headers });
}
