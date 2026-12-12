#!/bin/sh
# Move the site to a new domain in one go.
# Usage: sh scripts/change-domain.sh newdomain.com
# Rewrites every mention of the current domain (canonical links, og:url, schema,
# sitemap.xml, robots.txt, llms.txt, form redirects, server code) to the new one.
# Then: add the new domain in Netlify, point DNS at it, and add a 301 from the
# old domain (Netlify: Domain management > set new domain as primary).
set -e
OLD="mbmspodcaststudio.com"
NEW="$1"
[ -n "$NEW" ] || { echo "Usage: sh scripts/change-domain.sh newdomain.com"; exit 1; }
cd "$(dirname "$0")/.."
git grep -l "$OLD" -- . ':!scripts/change-domain.sh' | while read -r f; do
  sed -i.bak "s/$OLD/$NEW/g" "$f" && rm -f "$f.bak"
done
echo "Replaced $OLD with $NEW. Review with: git diff --stat"
