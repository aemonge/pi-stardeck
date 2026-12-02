# Sourced by demo/pi-stardeck.tape inside the recording shell, so the
# throwaway HOME and its exports stay in that shell. Keep it free of
# backslash escapes: VHS types this file's name, nothing from inside it.
#
# Simulate a fresh machine: everything installs into a fixed throwaway HOME
# under /tmp with a user-local npm prefix. The path is wiped at the start of
# every run, so failed renders never accumulate. The real npm download cache
# stays attached so the recording does not stall on a cold cache.
DEMO_HOME=/tmp/pi-stardeck-demo
# The repository root the tape runs from: the demo theme and the demo fixtures
# are installed from here, by path, into the throwaway HOME.
export REPO_ROOT="$(pwd)"
rm -rf "$DEMO_HOME"
mkdir -p "$DEMO_HOME/demo-room" "$DEMO_HOME/.pi/agent/themes"
# The recording wears the project's own theme (demo/theme.json) so the GIF's
# hues are the deck's hues, not Pi's defaults.
cp "$REPO_ROOT/demo/theme.json" "$DEMO_HOME/.pi/agent/themes/"
node -e 'const fs = require("fs"); fs.writeFileSync(process.argv[1], JSON.stringify({ theme: "ramona-gruvbox-light-strong" }, null, 2))' "$DEMO_HOME/.pi/agent/settings.json"
export NPM_CACHE_KEEP="$HOME/.npm"
export HOME="$DEMO_HOME"
export NPM_CONFIG_PREFIX="$HOME/.npm-global"
export npm_config_cache="$NPM_CACHE_KEEP"
export PATH="$NPM_CONFIG_PREFIX/bin:$PATH"
# The demo model's key is a placeholder the localhost fixture never checks.
export DEMO_KEY=demo
# Credential-free by construction: provider keys inherited by the recording
# shell must never reach the throwaway Pi. The one prompt the recording
# submits goes to the localhost fixture.
unset ANTHROPIC_API_KEY OPENAI_API_KEY GEMINI_API_KEY GOOGLE_API_KEY ZAI_API_KEY OPENROUTER_API_KEY GROQ_API_KEY MISTRAL_API_KEY DEEPSEEK_API_KEY XAI_API_KEY
# Run `pi install` from the throwaway HOME, not the repository: Pi asks a
# project-trust prompt for any folder with a `.pi/` or `.agents/skills`, and a
# fresh HOME holds no trust record — the demo would stall on the dialog.
cd "$DEMO_HOME"
clear
