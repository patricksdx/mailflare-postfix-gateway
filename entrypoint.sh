#!/bin/sh
set -eu

POSTFIX_HOSTNAME="${POSTFIX_HOSTNAME:-mx.comvenia.com.pe}"
MAILFLARE_ROUTES="${MAILFLARE_ROUTES:-comvenia.com.pe=herramientas-mail-69ilmy-mailflare-1:25,zitrom-peru.com=herramientas-mailzitrom-2wrvq5-mailflare-1:25}"

valid_dns_name() {
  case "$1" in
    ""|.*|*.|*[!A-Za-z0-9.-]*|*..*) return 1 ;;
  esac
  return 0
}

valid_port() {
  case "$1" in
    ""|*[!0-9]*) return 1 ;;
  esac
  [ "$1" -ge 1 ] && [ "$1" -le 65535 ]
}

if ! valid_dns_name "$POSTFIX_HOSTNAME"; then
  echo "Invalid POSTFIX_HOSTNAME: $POSTFIX_HOSTNAME" >&2
  exit 1
fi

MYDOMAIN="${POSTFIX_HOSTNAME#*.}"

postconf -e "myhostname = $POSTFIX_HOSTNAME"
postconf -e "mydomain = $MYDOMAIN"
postconf -e 'myorigin = $mydomain'
postconf -e 'mydestination = localhost'
postconf -e 'inet_interfaces = all'
postconf -e 'inet_protocols = ipv4'
postconf -e 'mynetworks = 127.0.0.0/8 [::1]/128'
postconf -e 'smtpd_relay_restrictions = permit_mynetworks, reject_unauth_destination'
postconf -e 'smtpd_recipient_restrictions = reject_unauth_destination'
postconf -e 'smtpd_tls_security_level = may'
postconf -e 'relay_domains = hash:/etc/postfix/relay_domains'
postconf -e 'transport_maps = hash:/etc/postfix/transport'

install -m 0644 /dev/null /etc/postfix/relay_domains
install -m 0644 /dev/null /etc/postfix/transport
printf '%s\n' "$MAILFLARE_ROUTES" | tr ',' '\n' > /tmp/mailflare-routes

route_count=0
while IFS='=' read -r domain backend; do
  [ -n "$domain" ] && [ -n "$backend" ] || {
    echo "Invalid MAILFLARE_ROUTES entry; expected domain=host:port" >&2
    exit 1
  }

  backend_host="${backend%%:*}"
  backend_port="${backend#*:}"
  if [ "$backend_host" = "$backend" ]; then
    backend_port=25
  fi

  if ! valid_dns_name "$domain" || ! valid_dns_name "$backend_host"; then
    echo "Invalid domain or backend in MAILFLARE_ROUTES: $domain=$backend" >&2
    exit 1
  fi
  if ! valid_port "$backend_port"; then
    echo "Invalid backend port in MAILFLARE_ROUTES: $domain=$backend" >&2
    exit 1
  fi

  printf '%s OK\n' "$domain" >> /etc/postfix/relay_domains
  printf '%s smtp:[%s]:%s\n' "$domain" "$backend_host" "$backend_port" \
    >> /etc/postfix/transport
  route_count=$((route_count + 1))
done < /tmp/mailflare-routes

if [ "$route_count" -eq 0 ]; then
  echo "MAILFLARE_ROUTES must contain at least one route" >&2
  exit 1
fi

postmap hash:/etc/postfix/relay_domains
postmap hash:/etc/postfix/transport
postfix check

touch /var/log/mail.log
rsyslogd
tail -F /var/log/mail.log &
exec postfix start-fg
