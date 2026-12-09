#!/bin/sh
set -eu

if [ -n "${RAILWAY_ENVIRONMENT_ID:-}" ] && [ "${RAILWAY_VOLUME_MOUNT_PATH:-}" != /data ]; then
  echo 'Mount a Railway volume at /data before starting HAZTAP.' >&2
  exit 1
fi

if [ "$(id -u)" -eq 0 ]; then
  chown node:node /data
  exec setpriv --reuid=node --regid=node --init-groups --no-new-privs "$@"
fi

exec "$@"
