# Security policy

Quarry lets an LLM write programs that run SQL against your databases, so security bugs matter here. Thank you for reporting them.

## Reporting a vulnerability

**Please don't open a public issue.** Report it privately through GitHub: on the repository's **Security** tab, choose **Report a vulnerability**. Only the maintainer sees the report.

Useful to include:

- what an attacker can do, and who the attacker is (a signed-in user, a user with no access to a source, someone not signed in, or text the agent reads from data);
- the steps to reproduce, such as a prompt, a SQL statement or an HTTP request;
- the version (`GET /healthz` shows it) and the kind of data source involved.

You'll get a reply within a week. Once a fix is released, the advisory credits you unless you'd rather not be named.

## Supported versions

Fixes go into the latest release. Run the newest image (`ghcr.io/everdance/quarry:latest`) or the newest tag.

## Scope

In scope, for example:

- the agent's code reaching anything outside its interface, such as files, the network or other sources;
- SQL that gets past the checks: writing through `query`, reaching tables outside a user's access, or reaching Quarry's own `_sa_` tables;
- one user reading or acting on another user's chats, uploads or results;
- getting past sign-in, the admin role or a user's grants.

Out of scope:

- what a database account can do when an admin connects it with more privileges than needed. [Security and privacy](docs/security.md) explains why each source should use a least-privilege account;
- what the LLM provider receives, which is documented in the same page;
- running Quarry over plain HTTP on a network you don't trust.
