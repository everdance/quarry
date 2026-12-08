ADMIN_FILE := data/admin.db
DEMO_FILE  := data/demo.db
MD_IT_URL    := https://cdn.jsdelivr.net/npm/markdown-it@14.1.0/dist/markdown-it.min.js
MD_IT_OUT    := assets/markdown-it.min.js
CHART_JS_URL := https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js
CHART_JS_OUT := assets/chart.umd.min.js
VUE_URL      := https://cdn.jsdelivr.net/npm/vue@3/dist/vue.global.prod.js
VUE_OUT      := assets/vue.global.prod.js

.PHONY: dev reset vendor screenshots help

help:
	@echo "Usage:"
	@echo "  make dev    — first-time setup + start the server"
	@echo "  make reset  — delete admin.db and demo.db: the next start is a first run"
	@echo "  make vendor — download vendored JS assets (markdown-it, Chart.js, Vue)"
	@echo "  make screenshots — docs screenshots + GIF from a running app (see scripts/screenshots.py)"

## First-time setup: copy .env, vendor assets, start the server
dev:
	@if [ ! -f .env ]; then \
		cp .env.example .env; \
		echo "Created .env from .env.example — add your API key before continuing."; \
		exit 1; \
	fi
	@$(MAKE) vendor
	jo start

## Download vendored JS assets (run once; re-run to update)
vendor:
	@curl -sSL "$(MD_IT_URL)"    -o "$(MD_IT_OUT)"
	@curl -sSL "$(CHART_JS_URL)" -o "$(CHART_JS_OUT)"
	@curl -sSL "$(VUE_URL)"      -o "$(VUE_OUT)"
	@echo "Vendored markdown-it → $(MD_IT_OUT)"
	@echo "Vendored Chart.js    → $(CHART_JS_OUT)"
	@echo "Vendored Vue 3       → $(VUE_OUT)"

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
