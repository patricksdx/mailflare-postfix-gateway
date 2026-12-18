# Mailflare SMTP gateway

This project runs Postfix as the single public SMTP ingress and a small HTTPS
admin panel for managing recipient-domain routes. Postfix accepts only domains
in the saved route list, then forwards each message over the private Docker
network `mailflare-smtp` to its selected Mailflare instance.

## Services

- `postfix`: publishes TCP port 25; it does not provide authenticated outbound
  submission.
- `admin`: internal HTTP service on port 8080. Publish it through Dokploy /
  Traefik with HTTPS; do not add a host port mapping.

The admin panel uses HTTP Basic authentication. Set a unique `ADMIN_USER` and
strong `ADMIN_PASSWORD` in Dokploy's protected environment settings. The admin
service is not exposed directly to the host.

## Adding domains

Open the admin panel and add:

- **Mail domain**: the recipient domain, e.g. `example.com`.
- **Mailflare host**: the target's DNS name on the private `mailflare-smtp`
  Docker network.
- **SMTP port**: usually `25`.

The routing configuration is stored in the persistent `route-config` volume.
Postfix validates and reloads updated maps automatically. New Mailflare
deployments must join the external `mailflare-smtp` network and be running at
the selected host and port.

## DNS and TLS

Use a DNS-only A record for the configured `POSTFIX_HOSTNAME` (for example,
`mail.example.com`) pointing to the VPS. Point the
MX records of each mail domain to that hostname. Configure the admin hostname
as a Dokploy HTTPS domain on service `admin`, port `8080`; add its DNS record
before expecting Let's Encrypt to issue a certificate. Do not change existing
MX records until the new gateway has passed a delivery test.

Review SPF, DKIM, DMARC and reverse DNS/PTR records for each mail domain and
the VPS address. DNS changes are not performed by this repository.

## Local validation

```sh
docker compose --env-file .env.example config --quiet
docker compose --env-file .env.example build
```
