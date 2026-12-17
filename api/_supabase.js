// Talks to Supabase's REST API with the service key, which stays on the server.
// The rankings table has row level security on and no public policies, so the
// browser can only read and write through /api/rankings and /api/submit.

const URL_ = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

export function supabase(path, init = {}) {
  if (!URL_ || !KEY) throw new Error("Supabase isn't configured");
  return fetch(`${URL_}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: KEY,
      authorization: `Bearer ${KEY}`,
      "content-type": "application/json",
      ...(init.headers || {}),
    },
  });
}
