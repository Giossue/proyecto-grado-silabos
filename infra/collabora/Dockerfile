FROM docker.io/collabora/code:26.04.7.1.1 AS original

FROM docker.io/library/debian:bookworm-slim AS recorte
COPY --from=original / /collabora
COPY recortar.sh /tmp/
RUN sh /tmp/recortar.sh /collabora

FROM scratch
COPY --from=recorte /collabora /
ENV PATH=/usr/bin:/bin \
  LD_LIBRARY_PATH=/lib:/usr/lib:/lib/x86_64-linux-gnu:/usr/lib/x86_64-linux-gnu \
  LC_CTYPE=C.UTF-8
USER 1001
EXPOSE 9980
ENTRYPOINT ["/usr/bin/coolwsd", \
  "--use-env-vars", \
  "--o:sys_template_path=/opt/cool/systemplate", \
  "--o:child_root_path=/opt/cool/child-roots", \
  "--o:file_server_root_path=/usr/share/coolwsd", \
  "--o:cache_files.path=/opt/cool/cache", \
  "--o:logging.color=false", \
  "--o:logging.level=warning", \
  "--o:stop_on_config_change=true", \
  "--o:ssl.enable=false", \
  "--o:num_prespawn_children=2", \
  "--o:allowed_languages=es_ES", \
  "--o:admin_console.enable=false", \
  "--o:welcome.enable=false", \
  "--o:home_mode.enable=false"]
