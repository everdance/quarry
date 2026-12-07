# Quarry: one image with the server, the sandbox and the Jo toolchain.
#
# The agent's programs are compiled at runtime, so the image carries Python,
# a JRE and the Jo compiler. The sandbox guest is built here, as the user the
# container runs as and at the path it runs from: runCode replays the exact
# compiler command recorded by that build (absolute paths included).
#
# State lives under /data (QUARRY_DATA_DIR): mount a volume there.
#
#   docker build -t quarry .
#   docker run -p 8765:8765 -v quarry-data:/data \
#     -e OPENAI_API_KEY=... -e ADMIN_PASSWORD=... quarry

# bookworm: the last Debian release with OpenJDK 17.
FROM python:3.12-slim-bookworm

ARG JO_VERSION=0.14.3
ARG MARKDOWN_IT_URL=https://cdn.jsdelivr.net/npm/markdown-it@14.1.0/dist/markdown-it.min.js
ARG CHART_JS_URL=https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js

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

RUN curl -sSf https://jo-lang.org/install.sh | JO_VERSION=$JO_VERSION sh \
 && jo --version

COPY --chown=quarry:quarry . /app

# Pinned copies of the browser libraries (Vue is committed).
RUN curl -sSfL "$MARKDOWN_IT_URL" -o assets/markdown-it.min.js \
 && curl -sSfL "$CHART_JS_URL" -o assets/chart.umd.min.js

RUN jo build agent \
 && jo build --spec sandbox/jo.toml runtime \
 && jo build --spec sandbox/jo.toml guest

ENV QUARRY_DATA_DIR=/data \
    QUARRY_HOST=0.0.0.0 \
    QUARRY_PORT=8765 \
    PYTHONUNBUFFERED=1

VOLUME /data
EXPOSE 8765

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD curl -fsS "http://127.0.0.1:${QUARRY_PORT}/healthz" || exit 1

CMD ["jo", "run", "agent"]
