#!/usr/bin/env bash
# Copies docs/wiki to the Wiki, which is a git repository of its own: publish-wiki.sh <pages> <address of the Wiki>
# A page that only this script has written is deleted when it is gone from docs/wiki. Pages that people made stay, with a warning.
set -euo pipefail

pages=$(cd "$1" && pwd)
wiki=$(mktemp -d)
trap 'rm -rf "$wiki"' EXIT
export GIT_AUTHOR_NAME='github-actions[bot]' GIT_AUTHOR_EMAIL='41898282+github-actions[bot]@users.noreply.github.com'
export GIT_COMMITTER_NAME=$GIT_AUTHOR_NAME GIT_COMMITTER_EMAIL=$GIT_AUTHOR_EMAIL

if ! git clone --quiet "$2" "$wiki"; then
  echo '::error::The Wiki cannot be opened. If it has no page yet, open the Wiki tab on GitHub, create the first page there, and run this again.'
  exit 1
fi
cd "$wiki"

made_by_people() { [ -n "$(git log --format=%ae -- "$1" | grep -vxF "$GIT_AUTHOR_EMAIL")" ]; }

while IFS= read -r -d '' file; do
  if [ ! -e "$pages/$file" ]; then
    if made_by_people "$file"; then
      echo "::warning::\"$file\" is only on the Wiki and stays there. Move it to docs/wiki, or delete it on the Wiki."
    else
      rm "$file"
    fi
  elif ! cmp -s "$file" "$pages/$file" && [ "$(git log -1 --format=%ae -- "$file")" != "$GIT_AUTHOR_EMAIL" ]; then
    echo "::warning::\"$file\" was changed on the Wiki and is replaced now. The text is still in the history of the page, so put the change into docs/wiki."
  fi
done < <(git ls-files -z)

cp -R "$pages/." .
git add --all
if git diff --cached --quiet; then
  echo 'The Wiki is up to date.'
else
  git commit --quiet --message "${3:-Update from docs/wiki}"
  git push --quiet origin HEAD
  git show --stat --format= HEAD
fi
