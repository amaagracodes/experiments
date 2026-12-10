#!/usr/bin/env zsh
# Starts backend (:8000) and frontend (:3000) if not already listening. Logs in /tmp/g2v-*.log.
cd "${0:A:h}"
export PATH=/opt/homebrew/bin:$PATH
trap '' HUP   # like nohup, but works without a controlling terminal
listening() { lsof -iTCP:$1 -sTCP:LISTEN -nP >/dev/null 2>&1 }
listening 8000 || { backend/run.sh > /tmp/g2v-api.log 2>&1 < /dev/null & }
if ! listening 3000; then
  [[ -d frontend/.next ]] || (cd frontend && npm run build)
  (cd frontend && exec npx next start -p 3000 > /tmp/g2v-web.log 2>&1 < /dev/null &)
fi
