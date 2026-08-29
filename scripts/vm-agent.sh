#!/bin/sh
# Grading agent. Reads one request per line from /dev/ttyS1 as "<id> <command>",
# runs it, and writes the result back framed by markers. Lives on the control
# port so none of this reaches the terminal the learner sees.
stty -F /dev/ttyS1 -echo raw 2>/dev/null || true
exec 3< /dev/ttyS1
exec 4> /dev/ttyS1
printf '<<<READY>>>\n' >&4
while IFS= read -r line <&3; do
  [ -z "$line" ] && continue
  id=${line%% *}
  cmd=${line#* }
  out=$(eval "$cmd" 2>&1)
  rc=$?
  printf '<<<B %s>>>\n%s\n<<<E %s %s>>>\n' "$id" "$out" "$id" "$rc" >&4
done
