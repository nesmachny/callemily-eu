// Run: pnpm test  (node --test; Node 22.18+ strips the types from the .ts files)
import assert from "node:assert/strict"
import { beforeEach, test } from "node:test"

import { LEAD, TEAM, captured, channels, request, reset, state } from "./helpers.mjs"

process.env.HOOKHUB_INGEST_KEY = "test-key"
process.env.CF_ACCOUNT_ID = "test-account"
process.env.CF_EMAIL_TOKEN = "test-token"
process.env.NOTIFY_EMAILS = TEAM
process.env.TG_BOT_TOKEN = "test-token"
process.env.TG_CHAT_ID = "1"

const { POST } = await import("../app/api/submit-form/route.ts")

beforeEach(() => reset())

test("hub accepted: success, no direct team email, auto-reply sent", async () => {
  const { result: res } = await captured(() => POST(request()))
  assert.equal(res.status, 200)
  assert.equal((await res.json()).success, true)
  assert.deepEqual(channels(), ["autoreply", "crm", "fluentforms", "hub", "telegram"])
})

test("hub down, fallback email accepted: success", async () => {
  reset({ hub: 503 })
  const { result: res } = await captured(() => POST(request()))
  assert.equal(res.status, 200)
  assert.ok(state.calls.some((c) => c.channel === "team-email" && c.to === TEAM))
  assert.ok(state.calls.some((c) => c.channel === "autoreply"))
})

test("hub down, Cloudflare answers success:false: 502, logged, no auto-reply", async () => {
  reset({ hub: 500, "team-email": "cf-fail" })
  const { result: res, lines } = await captured(() => POST(request()))
  assert.equal(res.status, 502)
  const body = await res.json()
  assert.equal(body.success, false)
  assert.match(body.message, /hello@callemily\.eu/)
  assert.ok(!state.calls.some((c) => c.channel === "autoreply"))
  assert.ok(lines.some((l) => l.includes("[email]")), "the failed send must be logged")
  assert.ok(lines.some((l) => l.includes("NOT DELIVERED")))
})

test("hub unreachable and Cloudflare unreachable: 502", async () => {
  reset({ hub: "throw", "team-email": "throw" })
  const { result: res } = await captured(() => POST(request()))
  assert.equal(res.status, 502)
})

test("hub down and Cloudflare answers 500: 502", async () => {
  reset({ hub: 401, "team-email": 500 })
  const { result: res } = await captured(() => POST(request()))
  assert.equal(res.status, 502)
})

test("auto-reply failing does not fail a delivered lead, and is logged", async () => {
  reset({ autoreply: "cf-fail" })
  const { result: res, lines } = await captured(() => POST(request()))
  assert.equal(res.status, 200)
  assert.ok(lines.some((l) => l.includes("[email]")))
})

test("log lines never contain the visitor's name, phone or email", async () => {
  reset({ hub: 500, "team-email": "cf-fail", autoreply: "cf-fail" })
  const { lines } = await captured(() => POST(request()))
  assert.ok(lines.length > 0)
  for (const secret of [LEAD.name, LEAD.phone, LEAD.email]) {
    assert.ok(!lines.some((l) => l.includes(secret)), `log leaks ${secret}`)
  }
})

test("the fallback email call carries a timeout signal", async () => {
  reset({ hub: 500 })
  await captured(() => POST(request()))
  const call = state.calls.find((c) => c.channel === "team-email")
  assert.ok(call?.hasSignal)
})

test("validation still answers 400 before anything is sent", async () => {
  const { result: res } = await captured(() => POST(request({ name: "", phone: "1" })))
  assert.equal(res.status, 400)
  assert.deepEqual(channels(), [])
})
