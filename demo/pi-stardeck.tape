# Run from the pi-stardeck repository root.
# Requires Pi, npm, and VHS, and demo/setup-demo.sh beside this file; the recording installs the published package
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
# under /tmp with a user-local npm prefix (demo/setup-demo.sh, sourced so
# its exports stay in the recording shell). The path is wiped at the start
# of every run, so failed renders never accumulate. The real npm download
# cache stays attached so the recording does not stall on a cold cache.
# Keep setup out of the recording.
Hide
Type "source demo/setup-demo.sh"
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

# pi-title owns the `/name` command the EX bridge dispatches from `:name`.
Type "pi install npm:pi-title"
Enter
Hide
Sleep 10s
Show
Wait+Screen@30s /Installed npm:pi-title/
Sleep 1s

# Launch a clean cockpit session: the framed deck — a solid rule in the thinking
# color, the subject line with the engine cluster, then the identity row with the
# machine tail, closed by Pi's own editor border. The fleet band appears only
# while pi-subagents children run (none in this recording) and the warning band
# only while there is something to say; the room aim is still read by the status
# provider but never rendered.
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
