ADMIN_FILE := data/admin.db
DEMO_FILE  := data/demo.db

# Browser libraries, pinned. They aren't committed: `make vendor` (and
# `make dev`) download them, and the Docker build runs `make vendor` too.
MD_IT_VERSION    := 14.1.0
CHART_JS_VERSION := 4.4.0
VUE_VERSION      := 3.5.44
MD_IT_URL    := https://cdn.jsdelivr.net/npm/markdown-it@$(MD_IT_VERSION)/dist/markdown-it.min.js
MD_IT_OUT    := assets/markdown-it.min.js
CHART_JS_URL := https://cdn.jsdelivr.net/npm/chart.js@$(CHART_JS_VERSION)/dist/chart.umd.min.js
CHART_JS_OUT := assets/chart.umd.min.js
VUE_URL      := https://cdn.jsdelivr.net/npm/vue@$(VUE_VERSION)/dist/vue.global.prod.js
VUE_OUT      := assets/vue.global.prod.js
VENDOR_STAMP := assets/.vendor-versions
VENDOR_PINS  := $(MD_IT_VERSION) $(CHART_JS_VERSION) $(VUE_VERSION)

.PHONY: dev doctor reset vendor vendor-force screenshots help

help:
	@echo "Usage:"
	@echo "  make dev    — check the toolchain, download the JS libraries, start the server"
	@echo "  make doctor — check Python, Java, Jo, sqlite3 and curl, and say how to fix a miss"
	@echo "  make reset  — delete admin.db and demo.db: the next start is a first run"
	@echo "  make vendor — download the pinned JS libraries if missing or re-pinned (vendor-force: always)"
	@echo "  make screenshots — docs screenshots + GIF from a running app (see scripts/screenshots.py)"

## Check the toolchain, download the JS libraries, start the server
dev: doctor
	@if [ ! -f .env ]; then \
		cp .env.example .env; \
		echo "Created .env from .env.example — add your API key before continuing."; \
		exit 1; \
	fi
	@$(MAKE) vendor
	jo start

## Check what a native run needs; prints the fix for each miss
doctor:
	@sh scripts/doctor.sh

## Download the pinned JS libraries when one is missing or a pin changed
vendor:
	@if [ -f $(MD_IT_OUT) ] && [ -f $(CHART_JS_OUT) ] && [ -f $(VUE_OUT) ] \
	   && [ "$$(cat $(VENDOR_STAMP) 2>/dev/null)" = "$(VENDOR_PINS)" ]; then \
		echo "JS libraries up to date (markdown-it $(MD_IT_VERSION), Chart.js $(CHART_JS_VERSION), Vue $(VUE_VERSION))"; \
	else \
		$(MAKE) --no-print-directory vendor-force; \
	fi

vendor-force:
	@curl -sSfL "$(MD_IT_URL)"    -o "$(MD_IT_OUT)"
	@curl -sSfL "$(CHART_JS_URL)" -o "$(CHART_JS_OUT)"
	@curl -sSfL "$(VUE_URL)"      -o "$(VUE_OUT)"
	@echo "$(VENDOR_PINS)" > $(VENDOR_STAMP)
	@echo "Downloaded markdown-it $(MD_IT_VERSION), Chart.js $(CHART_JS_VERSION), Vue $(VUE_VERSION) into assets/"

## Start over: delete every user, data source and grant (data/admin.db) and
## the Demo database. The next start is a first run (ADMIN_PASSWORD needed).
reset:
	@rm -f $(ADMIN_FILE) $(DEMO_FILE)
	@echo "Removed $(ADMIN_FILE) and $(DEMO_FILE); the next start is a first run"

## Screenshots and the README GIF, from a running app with public data only.
## Needs requirements-dev.txt, `python -m playwright install chromium`, ffmpeg,
## and QUARRY_SHOT_USER / QUARRY_SHOT_PASSWORD (an admin login).
screenshots:
	python scripts/screenshots.py
