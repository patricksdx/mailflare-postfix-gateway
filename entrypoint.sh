#!/bin/sh
set -eu

POSTFIX_HOSTNAME="${POSTFIX_HOSTNAME:-mx.comvenia.com.pe}"
ROUTES_FILE="${ROUTES_FILE:-/data/routes.json}"
DEFAULT_ROUTES_FILE="/etc/postfix/routes.default.json"

valid_host() {
  printf '%s' "$1" | grep -Eq '^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$'
}

valid_domain() {
  printf '%s' "$1" | grep -Eq '^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$'
}

valid_port() {
  case "$1" in
    ""|*[!0-9]*) return 1 ;;
  esac
  [ "${#1}" -le 5 ] && [ "$1" -ge 1 ] && [ "$1" -le 65535 ]
}

if ! valid_host "$POSTFIX_HOSTNAME"; then
  echo "Invalid POSTFIX_HOSTNAME: $POSTFIX_HOSTNAME" >&2
  exit 1
fi

mkdir -p "$(dirname "$ROUTES_FILE")"
if [ ! -f "$ROUTES_FILE" ]; then
  cp "$DEFAULT_ROUTES_FILE" "$ROUTES_FILE"
fi

# Postfix's SMTP delivery client runs chrooted under /var/spool/postfix.
# The persistent queue volume masks the package's empty chroot directory, so
# populate the resolver files from this container on every start.
mkdir -p /var/spool/postfix/etc
for chroot_file in hosts resolv.conf services nsswitch.conf host.conf; do
  if [ -f "/etc/$chroot_file" ]; then
    install -m 0644 "/etc/$chroot_file" "/var/spool/postfix/etc/$chroot_file"
  fi
done
if [ -f /etc/localtime ]; then
  install -m 0644 /etc/localtime /var/spool/postfix/etc/localtime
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

apply_routes() {
  tmp_dir="$(mktemp -d /tmp/mailflare-routes.XXXXXX)"
  if ! jq -e '
    type == "array" and length > 0 and length <= 1000 and
    all(.[]; (.domain | type == "string") and (.host | type == "string") and
        (.port | type == "number")) and
    ([.[].domain | ascii_downcase] | length == (unique | length))
  ' "$ROUTES_FILE" >/dev/null; then
    echo "Invalid route data in $ROUTES_FILE" >&2
    rmdir "$tmp_dir"
    return 1
  fi

  install -m 0644 /dev/null "$tmp_dir/relay_domains"
  install -m 0644 /dev/null "$tmp_dir/transport"
  jq -r '.[] | [(.domain | ascii_downcase), .host, (.port | tostring)] | @tsv' \
    "$ROUTES_FILE" > "$tmp_dir/routes.tsv"

  while IFS="$(printf '\t')" read -r domain host port; do
    if ! valid_domain "$domain" || ! valid_host "$host" || ! valid_port "$port"; then
      echo "Invalid route: $domain -> $host:$port" >&2
      rm -rf "$tmp_dir"
      return 1
    fi
    printf '%s OK\n' "$domain" >> "$tmp_dir/relay_domains"
    printf '%s smtp:[%s]:%s\n' "$domain" "$host" "$port" >> "$tmp_dir/transport"
  done < "$tmp_dir/routes.tsv"

  postmap "hash:$tmp_dir/relay_domains"
  postmap "hash:$tmp_dir/transport"
  mv "$tmp_dir/relay_domains" /etc/postfix/relay_domains
  mv "$tmp_dir/relay_domains.db" /etc/postfix/relay_domains.db
  mv "$tmp_dir/transport" /etc/postfix/transport
  mv "$tmp_dir/transport.db" /etc/postfix/transport.db
  rm -rf "$tmp_dir"
}

apply_routes
postfix check

touch /var/log/mail.log
rsyslogd
tail -F /var/log/mail.log &

postfix start-fg &
postfix_pid=$!
last_routes_hash="$(sha256sum "$ROUTES_FILE" | awk '{print $1}')"

while kill -0 "$postfix_pid" 2>/dev/null; do
  sleep 3
  current_routes_hash="$(sha256sum "$ROUTES_FILE" | awk '{print $1}')"
  if [ "$current_routes_hash" != "$last_routes_hash" ]; then
    if apply_routes; then
      if postfix reload; then
        echo "Postfix routes reloaded"
        if ! postqueue -f; then
          echo "Postfix queue flush failed" >&2
        fi
      else
        echo "Postfix reload failed" >&2
      fi
    else
      echo "Route update rejected; keeping the previous Postfix maps" >&2
    fi
    last_routes_hash="$current_routes_hash"
  fi
done

wait "$postfix_pid"
