# Sourced by demo/pi-stardeck.tape inside the recording shell, so the
# throwaway HOME and its exports stay in that shell. Keep it free of
# backslash escapes: VHS types this file's name, nothing from inside it.
#
# Simulate a fresh machine: everything installs into a fixed throwaway HOME
# under /tmp with a user-local npm prefix. The path is wiped at the start of
# every run, so failed renders never accumulate. The real npm download cache
# stays attached so the recording does not stall on a cold cache.
DEMO_HOME=/tmp/pi-stardeck-demo
rm -rf "$DEMO_HOME"
mkdir -p "$DEMO_HOME/demo-room"
export NPM_CACHE_KEEP="$HOME/.npm"
export HOME="$DEMO_HOME"
export NPM_CONFIG_PREFIX="$HOME/.npm-global"
export npm_config_cache="$NPM_CACHE_KEEP"
export PATH="$NPM_CONFIG_PREFIX/bin:$PATH"
# Run `pi install` from the throwaway HOME, not the repository: Pi asks a
# project-trust prompt for any folder with a `.pi/` or `.agents/skills`, and a
# fresh HOME holds no trust record — the demo would stall on the dialog.
cd "$DEMO_HOME"
clear
