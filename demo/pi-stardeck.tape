# Run from the pi-stardeck repository root.
# Requires Pi, npm, and VHS, and demo/setup-demo.sh beside this file; the recording installs the published package
# into an isolated throwaway HOME, so it never touches real settings,
# sessions, providers, or the private editor bridge. The demo theme
# (demo/theme.json) and the demo fixtures (demo/fixtures) are installed from
# this repository by path: a fleet feed with two live rows and one warning
# status — the deck in full, with no provider key, no pi-subagents, no
# companions. (The fixture also offers a localhost model, which names the
# deck's model tile; the recording submits no prompt.)

Output docs/assets/pi-stardeck.gif

Set Shell "bash"
Set Theme "Gruvbox Light"
Set Width 1400
Set Height 640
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

# pi-title owns the `/name` command the recording uses to name the session.
Type "pi install npm:pi-title"
Enter
Hide
Sleep 10s
Show
Wait+Screen@30s /Installed npm:pi-title/
Sleep 1s

# The live editor is upstream pi-vim-editor: its borders carry the deck's
# working line and the Vim mode label, so the recording shows it too.
Type "pi install npm:pi-vim-editor"
Enter
Hide
Sleep 10s
Show
Wait+Screen@30s /Installed npm:pi-vim-editor/
Sleep 1s

# The demo fixtures, by path: the localhost model, the fleet feed, and the
# warning status. Nothing in them reads a key, a path, or a prompt.
Type "pi install $REPO_ROOT/demo/fixtures"
Enter
Hide
Sleep 5s
Show
Wait+Screen@30s /Installed .*demo\/fixtures/
Sleep 1s

# Launch a clean cockpit session against the localhost model. The deck is one
# framed block: a solid rule in the thinking color, the subject line with the
# engine cluster, the fleet band (two rows: elapsed, model, effort), the
# warning band (one degraded companion status), and the identity row with the
# machine tail, closed by the editor's own border. The room aim is still read
# by the status provider but never rendered.
Type "cd $DEMO_HOME/demo-room && clear && pi --offline --model demo/demo-chat --no-session --no-context-files --tui-mode regular"
Enter
Hide
Sleep 12s
Show
Wait+Screen@60s /demo-room/
Sleep 6s

# Name the session through pi-title's own slash command — Pi's native form,
# since the upstream Vim editor's EX bridge only knows :q. The wait comes
# after the editor clears, so the match is the deck's subject line.
Type "/name Public cockpit demo"
Enter
Sleep 2s
Wait+Screen /Public cockpit demo/
Sleep 3s

# Dispatch the credential-free health report through Pi's native slash command.
Type "/stardeck-health"
Enter
Wait+Screen /pi-stardeck health/
Sleep 6s
