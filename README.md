# Mailflare SMTP gateway

Postfix accepts inbound SMTP on port 25 and relays only the configured recipient
domains to the corresponding Mailflare instances over the private
`mailflare-smtp` Docker network. It does not provide submission/authenticated
outbound SMTP.

## Domains and routes

The default `MAILFLARE_ROUTES` contains:

```text
comvenia.com.pe=herramientas-mail-69ilmy-mailflare-1:25,zitrom-peru.com=herramientas-mailzitrom-2wrvq5-mailflare-1:25
```

Each comma-separated entry is `recipient-domain=backend-host:port`. Add more
domains by appending entries to `MAILFLARE_ROUTES` in Dokploy. Every backend
must be attached to the shared `mailflare-smtp` Docker network.

The two backend host variables and domain names can be changed in Dokploy
environment variables. Each Mailflare Compose deployment must join the external
Docker network named `mailflare-smtp`; this Compose project creates that network
on its first deployment.

## DNS

Before moving MX records, create a DNS-only A/AAAA record for
`mx.comvenia.com.pe` pointing to the VPS. Set the MX records of both recipient
domains to that hostname. Check existing MX records and SPF/DKIM/DMARC before
changing them.

## Safety

Postfix accepts relay recipients only in `MAIL_DOMAIN_COMVENIA` and
`MAIL_DOMAIN_ZITROM`, with `reject_unauth_destination` enabled. Keep only port
25 published. The queue is stored in a named Docker volume.

Test locally:

```sh
docker compose config --quiet
docker compose up -d --build
docker compose logs -f postfix
```
