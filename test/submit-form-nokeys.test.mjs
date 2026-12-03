// HOOKHUB_INGEST_KEY and the Cloudflare Email credentials missing. Separate
// file: both libs read their env at module load and node --test gives each
// file its own process.
import assert from "node:assert/strict"
import { beforeEach, test } from "node:test"

import { captured, request, reset, state } from "./helpers.mjs"

process.env.HOOKHUB_INGEST_KEY = ""
process.env.CF_ACCOUNT_ID = ""
process.env.CF_EMAIL_TOKEN = ""

const { POST } = await import("../app/api/submit-form/route.ts")
const { sendToHookHub } = await import("../lib/hookhub.ts")
const { sendEmail } = await import("../lib/email.ts")

beforeEach(() => reset())

test("sendToHookHub without a key: false, one loud log line with site/form, no request", async () => {
  const { result, lines } = await captured(() => sendToHookHub("lead", { name: "Test Person" }, "seed"))
  assert.equal(result, false)
  assert.equal(state.calls.length, 0)
  assert.equal(lines.length, 1)
  assert.ok(lines[0].includes("HOOKHUB_INGEST_KEY"))
  assert.ok(lines[0].includes("callemily.eu/lead"))
  assert.ok(!lines[0].includes("Test Person"))
})

test("sendEmail without credentials: ok:false and a log line", async () => {
  const { result, lines } = await captured(() => sendEmail({ from: "a@b.c", to: "x@y.z", subject: "s", html: "<p>h</p>" }))
  assert.equal(result.ok, false)
  assert.equal(state.calls.length, 0)
  assert.ok(lines.some((l) => l.includes("[email]") && l.includes("CF_ACCOUNT_ID")))
  assert.ok(!lines.some((l) => l.includes("x@y.z")))
})

test("no hub key and no mail credentials: nobody can receive the lead — 502", async () => {
  const { result: res, lines } = await captured(() => POST(request()))
  assert.equal(res.status, 502)
  assert.equal((await res.json()).success, false)
  assert.ok(lines.some((l) => l.includes("HOOKHUB_INGEST_KEY")))
})
