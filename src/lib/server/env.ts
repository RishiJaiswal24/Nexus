export class MissingApiKeyError extends Error {
  constructor() {
    super(
      "GEMINI_API_KEY is not configured. Add it to .env.local (see .env.example) and restart the dev server."
    );
    this.name = "MissingApiKeyError";
  }
}

let loggedKeyStatus = false;

/**
 * Logs, once per server process, whether GEMINI_API_KEY was actually picked
 * up — never the key itself, just presence + length so it's obvious from
 * the terminal whether this is a "key not configured" problem or something
 * downstream (bad key value, model name, network). Most "I already set it"
 * reports turn out to be: the dev server was started before the key was
 * added (env files are only read at process boot, not hot-reloaded), the
 * file isn't literally named .env.local at the project root, or a
 * container/deploy environment isn't passing the var through at all.
 */
function logKeyStatusOnce() {
  if (loggedKeyStatus) return;
  loggedKeyStatus = true;
  const key = process.env.GEMINI_API_KEY;
  if (key) {
    console.log(`[gemini] GEMINI_API_KEY detected (${key.length} chars) — server process sees it.`);
  } else {
    console.warn(
      "[gemini] GEMINI_API_KEY NOT detected in process.env at server boot. " +
        "If you just added it to .env.local, fully restart `next dev`/`next start` " +
        "(env files are only read at process startup, not hot-reloaded). " +
        "Also confirm the file is named exactly .env.local and sits next to package.json, " +
        "and — if running in Docker/CI/a deploy platform — that the var is actually passed into that environment."
    );
  }
}

export function getGeminiApiKey(): string {
  logKeyStatusOnce();
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new MissingApiKeyError();
  return key;
}
