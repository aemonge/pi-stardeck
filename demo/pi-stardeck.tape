# Run from the pi-stardeck repository root.
# Requires Pi, npm, and VHS; the recording installs the published package
# into an isolated throwaway HOME, so it never touches real settings,
# sessions, providers, or the private editor bridge.

Output docs/assets/pi-stardeck.gif

Set Shell "bash"
Set Theme "Gruvbox Light"
Set Width 1400
Set Height 520
Set Padding 20
Set FontSize 24
Set TypingSpeed 35ms
Set Framerate 30
Set PlaybackSpeed 1

# Simulate a fresh machine: everything installs into a fixed throwaway HOME
# under /tmp with a user-local npm prefix. The path is wiped at the start of
# every run, so failed renders never accumulate. The real npm download cache
# stays attached so the recording does not stall on a cold cache. Keep setup
# out of the recording.
Hide
Type "export DEMO_HOME=/tmp/pi-stardeck-demo && rm -rf $DEMO_HOME && mkdir -p $DEMO_HOME/demo-room/openspec/changes/hello-script && printf '# one active change per room — eospec writes, verbs refresh\nchange: hello-script\nartifact-name: 1-brainstorm.md\nartifact-idx: 1/4\ntask: \"\"\nnext-step: draft 1-brainstorm.md\n' > $DEMO_HOME/demo-room/openspec/.focus && export NPM_CACHE_KEEP=$HOME/.npm && export HOME=$DEMO_HOME && export NPM_CONFIG_PREFIX=$HOME/.npm-global && export npm_config_cache=$NPM_CACHE_KEEP && export PATH=$NPM_CONFIG_PREFIX/bin:$PATH && clear"
Enter
Wait
Show

# Install the cockpit through Pi's package manager.
# Long work sleeps hidden; the visible Wait commands then match instantly
# against output that is already on screen — nothing races the recording.
Type "pi install npm:@aemonge-dev/pi-stardeck"
Enter
Hide
Sleep 15s
Show
Wait+Screen@30s /Installed npm:@aemonge-dev\/pi-stardeck/
Sleep 1s

# Launch a clean cockpit session: line 1 carries the subject with the engine
# cluster, line 2 the path and git with the machine tail. The fleet section
# appears only while pi-subagents children run (none in this recording); the
# room aim is still read by the status provider but no longer rendered.
Type "cd $DEMO_HOME/demo-room && clear && pi --offline --no-session --no-context-files --tui-mode regular"
Enter
Hide
Sleep 12s
Show
Wait+Screen@60s /demo-room/
Sleep 4s

# Exercise a real ephemeral title change without creating a session.
Type ":name Public cockpit demo"
Enter
Wait+Screen /Public cockpit demo/
Sleep 3s

# Dispatch the credential-free health report through Pi Vim's Normal-mode EX bridge.
Type ":stardeck-health"
Enter
Wait+Screen /pi-stardeck health/
Sleep 5s
