DB_FILE    := data/local.db
ADMIN_FILE := data/admin.db
MD_IT_URL    := https://cdn.jsdelivr.net/npm/markdown-it@14.1.0/dist/markdown-it.min.js
MD_IT_OUT    := assets/markdown-it.min.js
CHART_JS_URL := https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js
CHART_JS_OUT := assets/chart.umd.min.js
VUE_URL      := https://cdn.jsdelivr.net/npm/vue@3/dist/vue.global.prod.js
VUE_OUT      := assets/vue.global.prod.js

.PHONY: dev seed reset vendor help

help:
	@echo "Usage:"
	@echo "  make dev    — first-time setup + start the server"
	@echo "  make seed   — (re)apply seed.sql to data/local.db"
	@echo "  make reset  — delete local.db and re-seed from scratch"
	@echo "  make vendor — download vendored JS assets (markdown-it)"

## First-time setup: copy .env, vendor assets, seed the DB, start the server
dev:
	@if [ ! -f .env ]; then \
		cp .env.example .env; \
		echo "Created .env from .env.example — add your API key before continuing."; \
		exit 1; \
	fi
	@$(MAKE) vendor
	@$(MAKE) seed
	jo start

## Download vendored JS assets (run once; re-run to update)
vendor:
	@curl -sSL "$(MD_IT_URL)"    -o "$(MD_IT_OUT)"
	@curl -sSL "$(CHART_JS_URL)" -o "$(CHART_JS_OUT)"
	@curl -sSL "$(VUE_URL)"      -o "$(VUE_OUT)"
	@echo "Vendored markdown-it → $(MD_IT_OUT)"
	@echo "Vendored Chart.js    → $(CHART_JS_OUT)"
	@echo "Vendored Vue 3       → $(VUE_OUT)"

## Apply seed data (creates data/local.db if missing)
seed:
	@mkdir -p data
	sqlite3 $(DB_FILE) < data/seed.sql
	@echo "Seeded $(DB_FILE)"

## Wipe local DB and admin DB, then re-seed
reset:
	@rm -f $(DB_FILE) $(ADMIN_FILE)
	@$(MAKE) seed
	@echo "Reset complete"
