#!/bin/zsh
set -eu
cd "${0:A:h}/Runtime"
export WS_NO_BUFFER_UTIL=1 WS_NO_UTF_8_VALIDATE=1
unset NODE_OPTIONS NODE_PATH
exec ./node guest.mjs
