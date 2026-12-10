#!/usr/bin/env zsh
# Starts backend (:8100) and frontend (:3100) if not already listening. Logs in /tmp/cal-*.log.
cd "${0:A:h}"
export PATH=/opt/homebrew/bin:$PATH
trap '' HUP   # like nohup, but works without a controlling terminal
listening() { lsof -iTCP:$1 -sTCP:LISTEN -nP >/dev/null 2>&1 }
listening 8100 || { (cd backend && exec .venv/bin/uvicorn cal.api:app --host 127.0.0.1 --port 8100 > /tmp/cal-api.log 2>&1 < /dev/null &) }
if ! listening 3100; then
  [[ -d frontend/.next ]] || (cd frontend && npm run build)
  (cd frontend && exec npx next start -p 3100 > /tmp/cal-web.log 2>&1 < /dev/null &)
fi
