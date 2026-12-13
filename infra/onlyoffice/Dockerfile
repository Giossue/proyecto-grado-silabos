FROM docker.io/onlyoffice/documentserver:10.0.0.1 AS recorte

COPY cabeceras.conf /etc/onlyoffice/documentserver/nginx/includes/silabos-cabeceras.conf
COPY tema-ueb.json /var/www/onlyoffice/documentserver/web-apps/apps/common/main/resources/themes/theme-ueb.json
COPY tema-ueb-oscuro.json /var/www/onlyoffice/documentserver/web-apps/apps/common/main/resources/themes/theme-ueb-dark.json
COPY temas.json /var/www/onlyoffice/documentserver/web-apps/apps/common/main/resources/themes/themes.json
RUN gzip -kf /var/www/onlyoffice/documentserver/web-apps/apps/common/main/resources/themes/themes.json
COPY recortar.sh iconos.js /tmp/
RUN sh /tmp/recortar.sh && rm /tmp/recortar.sh /tmp/iconos.js

FROM scratch

COPY --from=recorte / /

ENV PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin \
  LC_ALL=en_US.UTF-8 \
  LANGUAGE=en_US:en \
  DEBIAN_FRONTEND=noninteractive \
  COMPANY_NAME=onlyoffice \
  PRODUCT_NAME=documentserver \
  PRODUCT_EDITION= \
  DS_PLUGIN_INSTALLATION=false \
  DS_DOCKER_INSTALLATION=true \
  WELCOME_PAGE_ENABLED=false \
  ADMINPANEL_ENABLED=false \
  PLUGINS_ENABLED=false
VOLUME /var/lib/onlyoffice /var/log/onlyoffice
EXPOSE 80
ENTRYPOINT ["/app/ds/run-document-server.sh"]
