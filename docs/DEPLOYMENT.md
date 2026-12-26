# Deployment readiness / no external publication

Local instructions in README; use Node 24 and persistent storage. Run the app as a non-root system service, with explicit working directory and restrictive umask (077). Back up the SQLite DB with SQLite online backup tooling or stop the app before copying DB/WAL files. Keep backups private and test restore. Set a real HTTPS origin in .env; for a preexisting database change Public URL in Admin while connected locally, then restart on the public origin. HTTPS must terminate on the same configured origin and forward it unchanged. Never attach a device gallery, require camera permissions, expose the SQLite filesystem, or forward admin port to the internet without protection.

Example reverse-proxy concept (already owned/authorized web server):
- TLS terminates at approved domain.
- Reverse proxy to 127.0.0.1:8080.
- Enforce request size limits, per-client rate limits and monitoring at proxy.
- Restrict admin to operator network or separate trusted authentication.
- Health-check GET /api/config.

No live domain or TLS has been provisioned. Free services may have changing quotas or ephemeral volumes; use actual persistent storage. Static pages can be exported for preview but can't implement the backend. No paid dependencies.

Before exposing publicly:
1. Clear brand/domain/legal placeholders and verify privacy/terms/contact.
2. Set secret values and HTTPS origin; keep .env, outbox and DB private.
3. Configure and independently test the optional provider adapter or approved alternative, confirm delivery, bounce handling, unsubscribe behavior, token-link scanner protections and double opt-in.
4. Configure reliable backups, fraud controls, edge rate limit, HTTPS, admin additional auth, retention and deletion SOP.
5. Test physical devices, browsers, keyboard/screen reader and audience size performance.
6. Review actual app roadmap/reward commitments with owner.
