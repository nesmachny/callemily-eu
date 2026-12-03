// Test-only resolver: "@/lib/x" → <root>/lib/x.ts (what Next does from tsconfig
// paths) and "next/server" → "next/server.js" (the package has no exports map
// and Node's ESM resolver does not add the extension).
import { existsSync } from "node:fs"
import { fileURLToPath, pathToFileURL } from "node:url"

const root = new URL("../", import.meta.url)

export function resolve(specifier, context, nextResolve) {
  if (specifier === "next/server") return nextResolve("next/server.js", context)
  if (specifier.startsWith("@/")) {
    const base = fileURLToPath(new URL(specifier.slice(2), root))
    for (const ext of [".ts", ".tsx"]) {
      if (existsSync(base + ext)) return nextResolve(pathToFileURL(base + ext).href, context)
    }
  }
  return nextResolve(specifier, context)
}
