#!/usr/bin/env bash
# Which commit built an app's image. `api.yml` and `admin.yml` only run, and so only publish an
# image, when their paths change: the image to version for a tag is the one of the last commit,
# at or before the tagged one, that touched those paths.
#
#   app-image.sh paths  <app>         the app's paths, one per line
#   app-image.sh commit <app> <ref>   the full SHA whose image <ref> ships
#
# The paths below must match the `on.push.paths` filter of the app's workflow.
set -euo pipefail

paths_of () {
  case "$1" in
    api)
      printf '%s\n' apps/api package.json package-lock.json .github/workflows/api.yml
      ;;
    admin)
      printf '%s\n' apps/admin packages/api-client package.json package-lock.json .github/workflows/admin.yml
      ;;
    *)
      echo "Unknown app: $1 (expected api or admin)" >&2
      return 1
      ;;
  esac
}

usage () {
  echo "Usage: $0 paths <app> | $0 commit <app> <ref>" >&2
  exit 2
}

[[ $# -ge 2 ]] || usage

case "$1" in
  paths)
    paths_of "$2"
    ;;
  commit)
    [[ $# -eq 3 ]] || usage
    # Read into a variable first: a failure inside a process substitution would go unnoticed.
    listed="$(paths_of "$2")"
    mapfile -t paths <<< "$listed"
    commit="$(git log -1 --format=%H "$3" -- "${paths[@]}")"

    if [[ -z "$commit" ]]; then
      echo "No commit at or before $3 touches the $2 paths" >&2
      exit 1
    fi

    echo "$commit"
    ;;
  *)
    usage
    ;;
esac
