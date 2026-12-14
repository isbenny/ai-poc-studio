#!/bin/sh
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null; then
  echo 'Install Node.js 22+ from https://nodejs.org/ and retry.'
  exit 1
fi
echo 'Open http://127.0.0.1:17862 in your browser'
exec node server.mjs
