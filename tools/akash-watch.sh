#!/bin/sh
# Ak@sh · tools/akash-watch.sh
# Watches one workspace folder and starts your AI agent in it whenever you changed something in the app
# and there is something for the agent to do. Nothing else is needed: the agent reads agent/README.md
# and agent/inbox.md in that folder and answers through agent/replies.jsonl.
#
#   sh tools/akash-watch.sh /path/to/workspace
#
# The agent is Claude Code by default, allowed to read the folder, to write inside agent/, and to add pictures and files
# for a canvas it builds to images/ and files/.
# For another agent, set AKASH_AGENT to the command that takes the prompt as its last argument:
#
#   AKASH_AGENT='your-agent-command --its-flags' sh tools/akash-watch.sh /path/to/workspace
#
# AKASH_QUIET  seconds without a change before the agent starts (default 45), so it does not start while you are still writing
# AKASH_EVERY  seconds between looks at the folder (default 5)
#
# Stop it with Ctrl+C. It runs one agent at a time and never touches canvas.json itself.

WS=${1:?Give the workspace folder: sh akash-watch.sh /path/to/workspace}
INBOX="$WS/agent/inbox.md"
QUIET=${AKASH_QUIET:-45}
EVERY=${AKASH_EVERY:-5}
PROMPT='Read agent/README.md, then agent/inbox.md, and do what "Each run" in the README says: follow the standing instructions for what changed, do every open request and everything handed over, answer by appending lines to agent/replies.jsonl, and note in agent/notes.md the time of the newest event you handled. Write nowhere but agent/replies.jsonl, agent/notes.md and, when you build a canvas, agent/build.json, agent/build/ and new files in images/ and files/.'

if [ ! -d "$WS" ]; then echo "No such folder: $WS" >&2; exit 1; fi
if [ ! -f "$INBOX" ]; then echo "Waiting for $INBOX. Open this folder in Ak@sh once (with 'Files for an AI agent' on) and it is written."; fi

run_agent() {
  if [ -n "$AKASH_AGENT" ]; then (cd "$WS" && sh -c "$AKASH_AGENT \"\$1\"" agent "$PROMPT")
  else (cd "$WS" && claude -p --allowedTools "Read" "Glob" "Grep" "Edit(agent/**)" "Write(agent/**)" "Write(images/**)" "Write(files/**)" -- "$PROMPT")
  fi
}
line() { grep -m1 "^$1" "$INBOX" 2>/dev/null; }

last=""
echo "Watching $WS (Ctrl+C stops)"
while :; do
  sig=$(line 'Owner change:')
  if [ -n "$sig" ] && [ "$sig" != "$last" ]; then
    sleep "$QUIET"
    if [ "$(line 'Owner change:')" != "$sig" ]; then continue; fi          # still being written: wait for it to settle
    if [ "$(line 'Waiting for the agent:')" = "Waiting for the agent: 0" ] && [ "$(line 'Standing instructions:')" = "Standing instructions: 0" ]; then
      last=$sig; continue                                                  # you changed something, but nothing is for the agent
    fi
    echo "$(date '+%H:%M:%S') something for the agent: starting it"
    run_agent || echo "$(date '+%H:%M:%S') the agent ended with an error"
    last=$sig
    echo "$(date '+%H:%M:%S') done, watching again"
  fi
  sleep "$EVERY"
done
