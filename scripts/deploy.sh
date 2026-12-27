#!/usr/bin/env bash
# Deploy the CI-built image of the current main commit on this host. Nothing is built here.
#
#   ./scripts/deploy.sh               git pull, deploy origin/main's green image
#   ./scripts/deploy.sh --wait        same, but wait (up to 20 min) for CI to publish it
#   ./scripts/deploy.sh --no-pull     deploy the checked-out HEAD without git pull
#   ./scripts/deploy.sh --rollback [tag]   put a rollback image back (default: newest)
#
# Steps: git pull → find ghcr.io/<owner>/<repo>:sha-<HEAD> (CI publishes it only when lint,
# typecheck, unit tests and the speech smoke test passed) → pull it → tag the running image
# tala:rollback-deploy-<time> → copy the database to data/backups/deploy-<time>.db → tag the new
# image tala:latest → docker compose up -d → wait for /api/health. A rollback leaves the database
# as it is; the README says how to put a copy back.
# One-time: `docker login ghcr.io`.
set -euo pipefail
cd "$(dirname "$0")/.."

# ghcr.io/<owner>/<repo> from the origin remote (override with TALA_IMAGE).
origin=$(git remote get-url origin 2>/dev/null || true)
slug=$(printf '%s' "$origin" | sed -E 's#^.*github\.com[:/]##; s#\.git$##' | tr '[:upper:]' '[:lower:]')
REPO=${TALA_IMAGE:-ghcr.io/$slug}
[ -n "${TALA_IMAGE:-}" ] || [ -n "$slug" ] || { echo "deploy: no origin remote; set TALA_IMAGE=ghcr.io/<owner>/<repo>" >&2; exit 1; }
LOCAL=tala:latest
CONTAINER=tala
HEALTH_URL=http://127.0.0.1:3330/api/health
KEEP_ROLLBACKS=5

wait_ci=0 git_pull=1 rollback=""
while [ $# -gt 0 ]; do
	case "$1" in
	--wait) wait_ci=1 ;;
	--no-pull) git_pull=0 ;;
	--rollback)
		rollback=latest-rollback
		case "${2:-}" in "" | -*) ;; *) rollback=$2; shift ;; esac
		;;
	-h | --help) sed -n '2,15p' "$0"; exit 0 ;;
	*) echo "unknown option: $1" >&2; exit 2 ;;
	esac
	shift
done

say() { printf '\033[1m==> %s\033[0m\n' "$*"; }
die() { printf '\033[31mdeploy: %s\033[0m\n' "$*" >&2; exit 1; }

# A worktree would get its own compose project and data folder.
[ "$(git rev-parse --git-dir)" = "$(git rev-parse --git-common-dir)" ] || die "run from the main checkout, not a worktree"

health() {
	say "waiting for $HEALTH_URL"
	for _ in $(seq 1 60); do
		if body=$(curl -sf --max-time 3 "$HEALTH_URL"); then
			echo "healthy: $body"
			return 0
		fi
		sleep 2
	done
	docker logs --tail 30 "$CONTAINER" >&2 || true
	return 1
}

up() {
	mkdir -p -m 700 data # before Docker makes it, owned by root
	docker compose up -d --no-build --pull never app
}

rollback_tags() {
	docker image ls tala --format '{{.Tag}}' | grep '^rollback-deploy-' | sort -r || true
}

if [ -n "$rollback" ]; then
	if [ "$rollback" = latest-rollback ]; then
		rollback=$(rollback_tags | sed -n 1p)
		[ -n "$rollback" ] || die "no rollback-deploy-* image found; pass a tag (docker image ls tala)"
	fi
	rollback=${rollback#tala:}
	docker image inspect "tala:$rollback" >/dev/null || die "no image tala:$rollback"
	say "rolling back to tala:$rollback"
	docker tag "tala:$rollback" "$LOCAL"
	up
	health || die "rollback is not healthy"
	exit 0
fi

if [ "$git_pull" = 1 ]; then
	[ "$(git branch --show-current)" = main ] || die "checkout is on $(git branch --show-current), not main"
	git diff --quiet HEAD || die "tracked files have local changes"
	say "git pull"
	git pull --ff-only -q
fi
sha=$(git rev-parse HEAD)
remote="$REPO:sha-$sha"
say "deploying $(git log -1 --format='%h %s')"

if ! docker buildx imagetools inspect "$remote" >/dev/null 2>&1; then
	if [ "$wait_ci" = 0 ]; then
		echo "No green image for ${sha:0:7} yet. CI is still running, failed, or you are not logged in to ghcr.io:"
		gh run list --workflow ci.yml --commit "$sha" --limit 1 2>/dev/null || true
		die "retry with --wait, or check the run above"
	fi
	say "waiting for CI to publish $remote"
	for i in $(seq 1 80); do
		docker buildx imagetools inspect "$remote" >/dev/null 2>&1 && break
		[ "$i" = 80 ] && die "timed out waiting for $remote"
		sleep 15
	done
fi

say "pull"
docker pull -q "$remote"

running=$(docker inspect -f '{{.Image}}' "$CONTAINER" 2>/dev/null || true)
stamp=$(date +%Y%m%d-%H%M%S)
if [ -n "$running" ]; then
	say "rollback tag tala:rollback-deploy-$stamp"
	docker tag "$running" "tala:rollback-deploy-$stamp"
	rollback_tags | tail -n +$((KEEP_ROLLBACKS + 1)) | sed 's/^/tala:/' | xargs -r docker image rm -f >/dev/null
fi

if [ -f data/tala.db ]; then
	say "copy the database"
	# With the new image, since the running one may be from before there was a database.
	docker run --rm --network none --read-only --tmpfs /tmp --cap-drop ALL --memory 300m \
		-v "$PWD/data:/data" "$remote" bun server/backup.ts "deploy-$stamp" || die "no backup, so nothing was changed"
fi

docker tag "$remote" "$LOCAL"
docker image rm "$remote" >/dev/null # untag only; the image stays as $LOCAL
say "docker compose up -d"
up

if health && [ "$(docker inspect -f '{{.Image}}' "$CONTAINER")" = "$(docker image inspect -f '{{.Id}}' "$LOCAL")" ]; then
	printf '\033[32mdeployed %s\033[0m\n' "$(git log -1 --format='%h %s')"
	if [ -n "$running" ]; then echo "rollback: ./scripts/deploy.sh --rollback rollback-deploy-$stamp"; fi
else
	if [ -n "$running" ]; then echo "rollback: ./scripts/deploy.sh --rollback rollback-deploy-$stamp" >&2; fi
	die "new container is not healthy"
fi
