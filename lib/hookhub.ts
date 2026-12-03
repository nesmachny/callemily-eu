/**
 * Lead delivery through HookHub — the lead router with retries, a
 * per-attempt audit log and manual replay (hookhub.eurometrics.eu). The EU
 * instance runs on this same server, so the default URL is loopback.
 *
 * Role here: the owner email notification goes hub-first (the hub's
 * cloudflare_email destination sends from this site's own domain with the
 * same CF Email token); the route's direct send stays as the fallback.
 * FluentForms/CRM, Telegram and the visitor auto-reply are untouched.
 *
 * Returns false — never throws — when the hub did not take the lead, and says
 * why in the log (site/form only, never the lead's data). A missing
 * HOOKHUB_INGEST_KEY is logged on every call: a silent no-op here means every
 * lead quietly depends on the fallback alone.
 */
const HOOKHUB_URL = process.env.HOOKHUB_URL || "http://127.0.0.1:3005"
const HOOKHUB_INGEST_KEY = process.env.HOOKHUB_INGEST_KEY
const HOOKHUB_SITE = "callemily.eu"
const DEDUP_BUCKET_MS = 5 * 60 * 1000

export async function sendToHookHub(
  form: "lead",
  fields: Record<string, unknown>,
  dedupSeed: string,
): Promise<boolean> {
  if (!HOOKHUB_INGEST_KEY) {
    console.error(`[hookhub] HOOKHUB_INGEST_KEY is not set — ${HOOKHUB_SITE}/${form}: lead NOT sent to HookHub`)
    return false
  }
  const data = Object.fromEntries(
    Object.entries(fields).filter(([, v]) => v !== undefined && v !== null && v !== ""),
  )
  const bucket = Math.floor(Date.now() / DEDUP_BUCKET_MS)
  try {
    const res = await fetch(`${HOOKHUB_URL}/v1/leads`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${HOOKHUB_INGEST_KEY}`,
        "Idempotency-Key": `ce-${form}:${dedupSeed}:${bucket}`,
      },
      body: JSON.stringify({ site: HOOKHUB_SITE, form, data }),
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) console.error(`[hookhub] ${HOOKHUB_SITE}/${form}: lead rejected: ${res.status}`)
    return res.ok
  } catch (err) {
    console.error(`[hookhub] ${HOOKHUB_SITE}/${form}: unreachable:`, err)
    return false
  }
}
