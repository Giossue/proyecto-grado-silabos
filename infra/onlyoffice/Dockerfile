FROM docker.io/onlyoffice/documentserver:10.0.0.1

COPY cabeceras.conf /etc/onlyoffice/documentserver/nginx/includes/silabos-cabeceras.conf

RUN cd /etc/onlyoffice/documentserver/nginx/includes \
  && sed -i 's#^\( *\)default \$http_x_forwarded_prefix;#\1default $http_x_forwarded_prefix;\n\1"" /onlyoffice;#' http-common.conf \
  && echo 'proxy_set_header X-Forwarded-Prefix $the_prefix;' >> http-common.conf \
  && echo 'include /etc/onlyoffice/documentserver/nginx/includes/silabos-cabeceras.conf;' >> http-common.conf \
  && sed -i 's#^\( *\)add_header Cache-Control .*#&\n\1include /etc/onlyoffice/documentserver/nginx/includes/silabos-cabeceras.conf;#' ds-docservice.conf \
  && grep -q '"" /onlyoffice;' http-common.conf \
  && grep -q 'silabos-cabeceras.conf' ds-docservice.conf \
  && cd /var/www/onlyoffice/documentserver/sdkjs-plugins \
  && find . -mindepth 1 -maxdepth 1 -name '{*}' -exec rm -rf {} + \
  && rm -rf marketplace

ENV WELCOME_PAGE_ENABLED=false ADMINPANEL_ENABLED=false PLUGINS_ENABLED=false
