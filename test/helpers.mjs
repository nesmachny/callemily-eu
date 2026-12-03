// Shared stubs for the /api/submit-form tests. Every outbound call the route
// makes goes through fetch, so one stub covers HookHub, Cloudflare Email,
// FluentForms, FluentCRM and Telegram. Nothing here touches the network.
import { register } from "node:module"

register("./next-loader.mjs", import.meta.url)

export const TEAM = "team@example.com"
export const LEAD = { name: "Test Person", phone: "+351000000000", email: "visitor@example.com", company: "Test", source: "cta-section" }

export const state = {
  /** { channel, to?, hasSignal } in call order */
  calls: [],
  /** channel -> status code | "throw" | "cf-fail" (HTTP 200 with success:false) */
  replies: {},
}

function channelOf(url, init) {
  if (url.includes("/v1/leads")) return { channel: "hub" }
  if (url.includes("/email/sending/send")) {
    const { to } = JSON.parse(init.body)
    return { channel: to === LEAD.email ? "autoreply" : "team-email", to }
  }
  if (url.includes("api.telegram.org")) return { channel: "telegram" }
  if (url.includes("/fluentform/")) return { channel: "fluentforms" }
  if (url.includes("/fluent-crm/")) return { channel: "crm" }
  return { channel: "unknown" }
}

globalThis.fetch = async (url, init = {}) => {
  const call = channelOf(String(url), init)
  state.calls.push({ ...call, hasSignal: init.signal instanceof AbortSignal })
  const reply = state.replies[call.channel] ?? 200
  if (reply === "throw") throw new TypeError("fetch failed")
  if (reply === "cf-fail") {
    return new Response(JSON.stringify({ success: false, errors: [{ code: 10001, message: `rejected ${call.to}` }] }), { status: 200 })
  }
  return new Response(JSON.stringify({ success: reply < 300 }), { status: reply })
}

export function reset(replies = {}) {
  state.calls = []
  state.replies = replies
}

export const channels = () => state.calls.map((c) => c.channel).sort()

/** Runs fn with console silenced; returns its result and the captured error/warn lines. */
export async function captured(fn) {
  const lines = []
  const { error, warn } = console
  console.error = (...a) => lines.push(a.map(String).join(" "))
  console.warn = (...a) => lines.push(a.map(String).join(" "))
  try {
    return { result: await fn(), lines }
  } finally {
    console.error = error
    console.warn = warn
  }
}

export function request(body = LEAD) {
  return new Request("https://callemily.eu/api/submit-form", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}
