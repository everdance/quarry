#!/bin/sh
# make doctor: check what a native run needs, and say how to fix each miss.
# Exits 1 if anything required is missing.

JO_WANT=0.14
JO_INSTALL="curl -sSf https://jo-lang.org/install.sh | JO_VERSION=0.14.3 sh"

fails=0
ok()   { printf '  ok    %-8s %s\n' "$1" "$2"; }
miss() { printf '  MISS  %-8s %s\n        fix: %s\n' "$1" "$2" "$3"; fails=$((fails + 1)); }
warn() { printf '  warn  %-8s %s\n        %s\n' "$1" "$2" "$3"; }

echo "Checking what Quarry needs to run natively:"

# Python 3.12+ (the interpreter on PATH: activate your venv first)
if command -v python3 >/dev/null 2>&1; then
  pyv=$(python3 -c 'import sys; print("%d.%d" % sys.version_info[:2])')
  if python3 -c 'import sys; sys.exit(sys.version_info < (3, 12))'; then
    ok python "$pyv"
  else
    miss python "$pyv (3.12 or later needed)" "install Python 3.12+, then recreate .venv with it"
  fi
  if python3 -c 'import yaml, sqlglot, waitress, bcrypt, pandas' >/dev/null 2>&1; then
    ok packages "requirements.txt installed"
  else
    miss packages "requirements.txt not installed for $(command -v python3)" \
      "python3 -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt"
  fi
else
  miss python "not found" "install Python 3.12+"
fi

# Java 17+ (the Jo compiler runs on the JVM)
if command -v java >/dev/null 2>&1; then
  jv=$(java -version 2>&1 | sed -n 's/.*version "\([0-9][0-9]*\)[."].*/\1/p' | head -1)
  if [ -n "$jv" ] && [ "$jv" -ge 17 ]; then
    ok java "$jv"
  else
    miss java "${jv:-unknown} (17 or later needed)" "install a JDK or JRE 17+, e.g. Temurin 17"
  fi
else
  miss java "not found" "install a JDK or JRE 17+, e.g. Temurin 17"
fi

# Jo 0.14.x
if command -v jo >/dev/null 2>&1; then
  jov=$(jo --version 2>/dev/null | head -1)
  case "$jov" in
    "$JO_WANT".*) ok jo "$jov" ;;
    *) miss jo "$jov ($JO_WANT.x needed)" "$JO_INSTALL" ;;
  esac
else
  miss jo "not found" "$JO_INSTALL  (then put ~/.local/bin on PATH)"
fi

# sqlite3 and curl
for tool in sqlite3 curl; do
  if command -v "$tool" >/dev/null 2>&1; then
    ok "$tool" "$(command -v "$tool")"
  else
    miss "$tool" "not found" "install it with your package manager"
  fi
done

# .env and the admin password (key names only, never values)
if [ -f .env ]; then
  if grep -q '^ADMIN_PASSWORD=..*' .env || [ -n "$ADMIN_PASSWORD" ]; then
    ok .env "ADMIN_PASSWORD set"
  else
    warn .env "ADMIN_PASSWORD is empty" "needed on the first run only (it creates the admin account)"
  fi
else
  warn .env "missing" "cp .env.example .env, then set your LLM key and ADMIN_PASSWORD"
fi

if [ "$fails" -gt 0 ]; then
  echo "$fails problem(s) found."
  exit 1
fi
echo "All set: make dev"
