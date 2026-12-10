export interface AuthorizePageParams {
  clientName: string;
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  state: string;
  scope: string;
  csrfToken: string;
  actionUrl: string;
  errorMessage?: string;
  pairingCodeValue?: string;
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatRedirectOrigin(redirectUri: string): string {
  try {
    const parsed = new URL(redirectUri);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.host;
    }
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return redirectUri;
  }
}

function describeScopes(scope: string): Array<{ title: string; detail: string }> {
  const scopes = new Set(
    scope
      .split(/\s+/)
      .map((s) => s.trim())
      .filter(Boolean),
  );
  const items: Array<{ title: string; detail: string }> = [];

  if (scopes.has("bookmarks:read") || scopes.size === 0) {
    items.push({
      title: "Read & search visible bookmarks",
      detail:
        "Inspect folders, search titles and URLs, detect duplicates, and export backups. Private folders stay completely invisible.",
    });
  }
  if (scopes.has("bookmarks:write") || scopes.size === 0) {
    items.push({
      title: "Single-item edits & proposed batch plans",
      detail:
        "Add or edit a single bookmark, or propose multi-bookmark plans that require your explicit click-to-approve in Chrome before anything changes.",
    });
  }
  items.push({
    title: "Instant revocation & zero cloud storage",
    detail:
      "Bookmark data never touches the relay database and you can revoke this agent anytime from the AgentMarks Side Panel.",
  });
  return items;
}

const BASE_STYLES = `
  :root {
    --paper: #F7F5F0;
    --card: #FFFFFF;
    --ink: #171614;
    --ink-muted: #5A564E;
    --ink-subtle: #8A8478;
    --vermilion: #D94E28;
    --vermilion-dark: #BA3E1C;
    --border: rgba(23, 22, 20, 0.12);
    --border-strong: rgba(23, 22, 20, 0.22);
    --error-bg: #FDF2EE;
    --error-border: rgba(217, 78, 40, 0.32);
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    min-height: 100%;
    background: var(--paper);
    color: var(--ink);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Inter", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  body {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 28px 16px;
    background-image:
      radial-gradient(circle at 12% 10%, rgba(217, 78, 40, 0.055), transparent 36%),
      radial-gradient(circle at 88% 92%, rgba(23, 22, 20, 0.035), transparent 40%);
  }
  .sheet {
    position: relative;
    width: 100%;
    max-width: 452px;
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 14px;
    box-shadow:
      0 1px 2px rgba(23, 22, 20, 0.05),
      0 14px 36px rgba(23, 22, 20, 0.08);
    overflow: hidden;
  }
  .ribbon-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 18px 24px 16px;
    border-bottom: 1px solid var(--border);
    background: linear-gradient(180deg, #FCFBF8 0%, #FFFFFF 100%);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 650;
    font-size: 15px;
    letter-spacing: -0.015em;
    color: var(--ink);
  }
  .badge {
    font-family: ui-monospace, "SF Mono", SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--ink-muted);
    background: var(--paper);
    border: 1px solid var(--border);
    padding: 3px 8px;
    border-radius: 999px;
  }
  .body {
    padding: 24px;
  }
  h1 {
    margin: 0 0 8px;
    font-family: Georgia, "Iowan Old Style", "Times New Roman", serif;
    font-size: 24px;
    line-height: 1.22;
    font-weight: 600;
    letter-spacing: -0.02em;
    color: var(--ink);
  }
  .subtitle {
    margin: 0 0 20px;
    font-size: 14px;
    line-height: 1.5;
    color: var(--ink-muted);
  }
  .agent-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: 600;
    color: var(--ink);
    background: var(--paper);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 2px 8px;
    font-size: 13.5px;
  }
  .error-banner {
    margin: 0 0 18px;
    padding: 11px 13px;
    border-radius: 9px;
    background: var(--error-bg);
    border: 1px solid var(--error-border);
    color: #9C2E12;
    font-size: 13px;
    line-height: 1.45;
  }
  .field {
    margin-bottom: 18px;
  }
  .field label {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-bottom: 8px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--ink);
  }
  .field .hint {
    font-weight: 400;
    color: var(--ink-subtle);
    font-size: 12px;
  }
  .code-input {
    width: 100%;
    padding: 14px 16px;
    font-family: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 26px;
    font-weight: 600;
    letter-spacing: 0.28em;
    text-align: center;
    color: var(--ink);
    background: var(--paper);
    border: 1.5px solid var(--border-strong);
    border-radius: 10px;
    outline: none;
    transition: border-color 140ms ease, box-shadow 140ms ease, background-color 140ms ease;
  }
  .code-input::placeholder {
    color: rgba(23, 22, 20, 0.24);
    letter-spacing: 0.28em;
  }
  .code-input:focus {
    background: #FFFFFF;
    border-color: var(--vermilion);
    box-shadow: 0 0 0 3px rgba(217, 78, 40, 0.14);
  }
  .permissions {
    margin: 0 0 22px;
    padding: 14px 16px;
    background: var(--paper);
    border: 1px solid var(--border);
    border-radius: 10px;
  }
  .permissions-heading {
    margin: 0 0 10px;
    font-size: 11px;
    font-weight: 650;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--ink-subtle);
  }
  .permissions ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .permissions li {
    display: flex;
    gap: 10px;
    align-items: flex-start;
  }
  .dot {
    flex: 0 0 auto;
    width: 6px;
    height: 6px;
    margin-top: 6px;
    border-radius: 999px;
    background: var(--vermilion);
  }
  .perm-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--ink);
    line-height: 1.35;
  }
  .perm-detail {
    font-size: 12px;
    color: var(--ink-muted);
    line-height: 1.45;
    margin-top: 2px;
  }
  .actions {
    display: flex;
    gap: 10px;
  }
  button {
    flex: 1;
    appearance: none;
    border-radius: 9px;
    padding: 11px 16px;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: background-color 140ms ease, border-color 140ms ease, transform 80ms ease;
  }
  button:active {
    transform: translateY(1px);
  }
  .btn-primary {
    background: var(--vermilion);
    color: #FFFFFF;
    border: 1px solid var(--vermilion);
  }
  .btn-primary:hover {
    background: var(--vermilion-dark);
    border-color: var(--vermilion-dark);
  }
  .btn-secondary {
    background: #FFFFFF;
    color: var(--ink);
    border: 1px solid var(--border-strong);
  }
  .btn-secondary:hover {
    background: var(--paper);
  }
  .footer {
    padding: 12px 24px;
    border-top: 1px solid var(--border);
    background: #FCFBF8;
    font-size: 11.5px;
    color: var(--ink-subtle);
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }
  .footer code {
    font-family: ui-monospace, "SF Mono", SFMono-Regular, Menlo, monospace;
    color: var(--ink-muted);
  }
`;

const RIBBON_SVG = `
  <svg width="20" height="22" viewBox="0 0 20 22" fill="none" aria-hidden="true">
    <path d="M3.5 2.25C3.5 1.55964 4.05964 1 4.75 1H15.25C15.9404 1 16.5 1.55964 16.5 2.25V20.25L10 15.75L3.5 20.25V2.25Z" fill="#D94E28"/>
    <path d="M7 6.5H13M7 9.75H11.5" stroke="#FFF9F5" stroke-width="1.5" stroke-linecap="round"/>
  </svg>
`;

export function renderAuthorizePage(params: AuthorizePageParams): string {
  const safeClientName = escapeHtml(params.clientName);
  const safeOrigin = escapeHtml(formatRedirectOrigin(params.redirectUri));
  const permissionsHtml = describeScopes(params.scope)
    .map(
      (item) => `
      <li>
        <span class="dot" aria-hidden="true"></span>
        <div>
          <div class="perm-title">${escapeHtml(item.title)}</div>
          <div class="perm-detail">${escapeHtml(item.detail)}</div>
        </div>
      </li>`,
    )
    .join("");

  const errorBlock = params.errorMessage
    ? `<div class="error-banner" role="alert">${escapeHtml(params.errorMessage)}</div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Pair Agent · AgentMarks</title>
  <style>${BASE_STYLES}</style>
</head>
<body>
  <main class="sheet">
    <header class="ribbon-bar">
      <div class="brand">
        ${RIBBON_SVG}
        <span>AgentMarks</span>
      </div>
      <span class="badge">OAuth 2.1 · PKCE</span>
    </header>
    <div class="body">
      <h1>Pair this agent with Chrome</h1>
      <p class="subtitle">
        <span class="agent-chip">${safeClientName}</span>
        is requesting access to your bookmarks. Open the AgentMarks Chrome Side Panel and enter your 6-digit pairing code.
      </p>
      ${errorBlock}
      <form method="POST" action="${escapeHtml(params.actionUrl)}" autocomplete="off">
        <input type="hidden" name="_csrf" value="${escapeHtml(params.csrfToken)}" />
        <input type="hidden" name="client_id" value="${escapeHtml(params.clientId)}" />
        <input type="hidden" name="redirect_uri" value="${escapeHtml(params.redirectUri)}" />
        <input type="hidden" name="code_challenge" value="${escapeHtml(params.codeChallenge)}" />
        <input type="hidden" name="code_challenge_method" value="${escapeHtml(params.codeChallengeMethod)}" />
        <input type="hidden" name="state" value="${escapeHtml(params.state)}" />
        <input type="hidden" name="scope" value="${escapeHtml(params.scope)}" />

        <div class="field">
          <label for="pairing_code">
            <span>6-digit pairing code</span>
            <span class="hint">Expires after 5 min · single-use</span>
          </label>
          <input
            id="pairing_code"
            name="pairing_code"
            type="text"
            class="code-input"
            inputmode="numeric"
            autocomplete="one-time-code"
            placeholder="000 000"
            maxlength="9"
            autofocus
            value="${escapeHtml(params.pairingCodeValue ?? "")}"
          />
        </div>

        <section class="permissions" aria-label="Requested permissions">
          <div class="permissions-heading">Permissions granted</div>
          <ul>${permissionsHtml}</ul>
        </section>

        <div class="actions">
          <button type="submit" name="action" value="cancel" class="btn-secondary">Cancel</button>
          <button type="submit" name="action" value="allow" class="btn-primary">Allow</button>
        </div>
      </form>
    </div>
    <footer class="footer">
      <span>Redirecting to <code>${safeOrigin}</code></span>
      <span>Zero bookmark storage</span>
    </footer>
  </main>
  <script>
    (function () {
      var input = document.getElementById("pairing_code");
      if (!input) return;
      input.addEventListener("input", function () {
        var digits = input.value.replace(/\\D/g, "").slice(0, 6);
        input.value = digits.length > 3 ? digits.slice(0, 3) + " " + digits.slice(3) : digits;
      });
    })();
  </script>
</body>
</html>`;
}

export function renderOAuthErrorPage(title: string, description: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} · AgentMarks</title>
  <style>${BASE_STYLES}</style>
</head>
<body>
  <main class="sheet">
    <header class="ribbon-bar">
      <div class="brand">
        ${RIBBON_SVG}
        <span>AgentMarks</span>
      </div>
      <span class="badge">Authorization Error</span>
    </header>
    <div class="body">
      <h1>${escapeHtml(title)}</h1>
      <div class="error-banner" role="alert">${escapeHtml(description)}</div>
      <p class="subtitle">Return to your AI agent and restart the AgentMarks connection flow.</p>
    </div>
  </main>
</body>
</html>`;
}
