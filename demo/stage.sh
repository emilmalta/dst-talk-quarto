#!/usr/bin/env bash
# Usage: demo/stage.sh N        (N = 1 2 3 4 5 6 7a 7b)
#
# Puts the demo's work folder in the finished state of stage N and renders
# it. Use it to rehearse, or to jump ahead if live typing goes wrong.
# The work folder is a project of its own; set DEMO_WORK to move it.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
root="$(dirname "$here")"
work="${DEMO_WORK:-$HOME/dst-talk-demo}"

n="${1:?usage: stage.sh N (1 2 3 4 5 6 7a 7b)}"
# Stages 7a and 7b are stage 6 with a format line in the page
case "$n" in
  7a) page=6; format=statgl-html ;;
  7b) page=6; format=dst-html ;;
  *)  page="$n"; format="" ;;
esac
src="$(ls "$here"/0"$page"-*.qmd 2>/dev/null | head -1)"
[ -n "$src" ] || { echo "no stage $n in $here" >&2; exit 1; }

mkdir -p "$work"
cp "$here/project/_quarto.yml" "$work/_quarto.yml"

# Stage 2 is `quarto add`. It runs once; stage 1 starts over. Set
# DEMO_LOCAL=1 to copy the extensions from this checkout instead (no
# network, or unpushed changes).
if [ "$page" -lt 2 ]; then
  rm -rf "${work:?}/_extensions"
elif [ ! -d "$work/_extensions" ]; then
  if [ -n "${DEMO_LOCAL:-}" ]; then
    mkdir -p "$work/_extensions"
    cp -R "$root/_extensions/topicpage" "$root/_extensions/dst" \
      "$root/_extensions/statgl" "$work/_extensions/"
  else
    (cd "$work" && quarto add emilmalta/dst-talk-quarto --no-prompt)
  fi
fi

# Stage 6 brings the news: three short posts in news/
rm -rf "${work:?}/news"
if [ "$page" -ge 6 ]; then
  cp -R "$here/project/news" "$work/"
fi

if [ -n "$format" ]; then
  sed "/^title:/a\\
format: $format
" "$src" > "$work/index.qmd"
else
  cp "$src" "$work/index.qmd"
fi
echo "stage $n: $(basename "$src") ${format:+as $format }-> $work/index.qmd"
cd "$work" && quarto render 2>&1 | grep -E "WARN|ERROR" || true
echo "rendered: $work/_site/index.html"
