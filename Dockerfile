# Quarry: one image with the server, the sandbox and the Jo toolchain.
#
# The agent's programs are compiled at runtime, so the image carries Python,
# a JRE and the Jo compiler. runCode replays the exact compiler command
# recorded when the sandbox guest was built (absolute paths included), so the
# build and the image use the same user, home and /app paths.
#
# Two stages, so a multi-platform build stays fast:
#   build  runs on the build machine's own platform ($BUILDPLATFORM): installs
#          Jo and compiles everything. Jo is a JVM jar and compiles to Python,
#          so its install and output are the same on every platform; under
#          QEMU this step was the slowest part of an arm64 build.
#   final  the target platform: Python packages, a JRE, and the build stage's
#          /app and ~/.jo copied over.
#
# State lives under /data (QUARRY_DATA_DIR): mount a volume there.
#
#   docker build -t quarry .
#   docker run -p 8765:8765 -v quarry-data:/data \
#     -e OPENAI_API_KEY=... -e ADMIN_PASSWORD=... quarry

ARG PYTHON_IMAGE=python:3.12-slim-bookworm

# ── build: Jo install and compile, native to the build machine ──────────────
FROM --platform=$BUILDPLATFORM ${PYTHON_IMAGE} AS build

ARG JO_VERSION=0.14.3
ARG MARKDOWN_IT_URL=https://cdn.jsdelivr.net/npm/markdown-it@14.1.0/dist/markdown-it.min.js
ARG CHART_JS_URL=https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js

# bookworm: the last Debian release with OpenJDK 17.
RUN apt-get update \
 && apt-get install -y --no-install-recommends openjdk-17-jre-headless curl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

RUN useradd --create-home --uid 1000 quarry \
 && mkdir -p /app \
 && chown quarry:quarry /app

USER quarry
ENV PATH=/home/quarry/.local/bin:$PATH
WORKDIR /app

RUN curl -sSf https://jo-lang.org/install.sh | JO_VERSION=$JO_VERSION sh \
 && jo --version

COPY --chown=quarry:quarry . /app

# Pinned copies of the browser libraries (Vue is committed).
RUN curl -sSfL "$MARKDOWN_IT_URL" -o assets/markdown-it.min.js \
 && curl -sSfL "$CHART_JS_URL" -o assets/chart.umd.min.js

RUN jo build agent \
 && jo build --spec sandbox/jo.toml runtime \
 && jo build --spec sandbox/jo.toml guest

# ── final: the target platform ───────────────────────────────────────────────
FROM ${PYTHON_IMAGE}

RUN apt-get update \
 && apt-get install -y --no-install-recommends openjdk-17-jre-headless curl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# Python packages go system-wide: the guest runs as `python3` with only PATH set.
COPY requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir -r /tmp/requirements.txt && rm /tmp/requirements.txt

RUN useradd --create-home --uid 1000 quarry \
 && mkdir -p /app /data \
 && chown quarry:quarry /app /data

USER quarry
ENV PATH=/home/quarry/.local/bin:$PATH
WORKDIR /app

# Same paths as in the build stage: the recorded compiler command needs them.
COPY --from=build --chown=quarry:quarry /home/quarry/.jo /home/quarry/.jo
COPY --from=build --chown=quarry:quarry /home/quarry/.local/bin/jo /home/quarry/.local/bin/jo
COPY --from=build --chown=quarry:quarry /app /app

RUN jo --version

ENV QUARRY_DATA_DIR=/data \
    QUARRY_HOST=0.0.0.0 \
    QUARRY_PORT=8765 \
    PYTHONUNBUFFERED=1

VOLUME /data
EXPOSE 8765

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD curl -fsS "http://127.0.0.1:${QUARRY_PORT}/healthz" || exit 1

CMD ["jo", "run", "agent"]
