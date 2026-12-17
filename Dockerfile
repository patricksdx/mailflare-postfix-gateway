FROM debian:bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive

RUN printf '%s\n' \
      'postfix postfix/mailname string localhost' \
      'postfix postfix/main_mailer_type string Internet Site' \
      | debconf-set-selections \
    && apt-get update \
    && apt-get install -y --no-install-recommends postfix rsyslog ca-certificates jq \
    && sed -i '/module(load="imklog")/d' /etc/rsyslog.conf \
    && rm -rf /var/lib/apt/lists/*

COPY entrypoint.sh /usr/local/bin/entrypoint.sh
COPY routes.default.json /etc/postfix/routes.default.json
RUN chmod 0755 /usr/local/bin/entrypoint.sh

EXPOSE 25
VOLUME ["/var/spool/postfix"]

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
