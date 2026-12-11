set -eu

cd /etc/onlyoffice/documentserver/nginx/includes
sed -i 's#^\( *\)default \$http_x_forwarded_prefix;#\1default $http_x_forwarded_prefix;\n\1"" /onlyoffice;#' http-common.conf
echo 'proxy_set_header X-Forwarded-Prefix $the_prefix;' >> http-common.conf
echo 'include /etc/onlyoffice/documentserver/nginx/includes/silabos-cabeceras.conf;' >> http-common.conf
sed -i 's#^\( *\)add_header Cache-Control .*#&\n\1include /etc/onlyoffice/documentserver/nginx/includes/silabos-cabeceras.conf;#' ds-docservice.conf
grep -q '"" /onlyoffice;' http-common.conf
grep -q 'silabos-cabeceras.conf' ds-docservice.conf

cd /var/www/onlyoffice/documentserver
find sdkjs-plugins -mindepth 1 -maxdepth 1 -name '{*}' -exec rm -rf {} +
rm -rf sdkjs-plugins/marketplace

rm -rf web-apps/apps/*/main/resources/help
find web-apps/apps -type d -name locale -prune -exec find {} -maxdepth 1 -type f ! -name 'en.json*' ! -name 'es.json*' -delete \;
find web-apps/apps/spreadsheeteditor/main/resources/formula-lang -type f ! -name 'en.*' ! -name 'en_*' ! -name 'es.*' ! -name 'es_*' -delete
find dictionaries -mindepth 1 -maxdepth 1 -type d ! -name en_US ! -name es_ES -exec rm -rf {} +
find document-templates/new -mindepth 1 -maxdepth 1 -type d ! -name default ! -name en-US ! -name es-ES -exec rm -rf {} +

find core-fonts -mindepth 1 -maxdepth 1 ! -name ASC.ttf ! -name asana ! -name openoffice ! -name dejavu -exec rm -rf {} +
find core-fonts/dejavu -name '*.ttf' ! -name DejaVuSans.ttf -delete
find /usr/share/fonts/truetype/msttcorefonts \( -type f -o -type l \) \( ! -iname 'arial*' ! -iname 'calibri*' ! -iname 'times*' -o -iname 'arial_black*' \) -delete

FONTS=web-apps/apps/common/main/lib/controller/Fonts.js
sed -i "s#_.each(fonts, function(font){#&\n                if (['Arial', 'Calibri', 'Times New Roman'].indexOf(font.asc_getFontName()) < 0) return;#" "$FONTS"
grep -q "'Times New Roman'" "$FONTS"
gzip -9kf "$FONTS"
chown -R ds:ds "$FONTS" "$FONTS.gz"

LANGUAGES=web-apps/apps/common/main/lib/util/LanguageInfo.js
sed -i 's#^\( *\)return localLanguageName;$#\1return { 0x0409: localLanguageName[0x0409], 0x0C0A: localLanguageName[0x0C0A] };#' "$LANGUAGES"
grep -q 'return { 0x0409' "$LANGUAGES"
gzip -9kf "$LANGUAGES"
chown -R ds:ds "$LANGUAGES" "$LANGUAGES.gz"

TOOLBAR=web-apps/apps/documenteditor/main/app/controller/Toolbar.js
KEPT="['Normal', 'Heading 1', 'Heading 2', 'Heading 3', 'Heading 4', 'Heading 5', 'Heading 6']"
sed -i "s#^\( *\)_.each(styles.get_MergedStyles(), function(style){\$#\1var kept = $KEPT;\n\1_.each(_.sortBy(styles.get_MergedStyles(), function(style){ return (kept.indexOf(style.get_Name()) + kept.length + 1) % (kept.length + 1); }), function(style){\n\1    if (kept.indexOf(style.get_Name()) < 0 \&\& self.api.asc_IsStyleDefault(style.get_Name())) return;#" "$TOOLBAR"
grep -q "'Heading 6'" "$TOOLBAR"
gzip -9kf "$TOOLBAR"
chown -R ds:ds "$TOOLBAR" "$TOOLBAR.gz"

TEMPLATE=web-apps/apps/documenteditor/main/app/template/Toolbar.template
sed -i -e '/id="slot-btn-select-all"/d' -e 's#^\( *\)<span class="btn-slot" id="slot-btn-print"></span>#&\n\1<span class="btn-slot" id="slot-btn-select-all"></span>#' "$TEMPLATE"
test "$(grep -A1 'slot-btn-print' "$TEMPLATE" | grep -c 'slot-btn-select-all')" = 1
chown ds:ds "$TEMPLATE"

LEFT_MENU=web-apps/apps/documenteditor/main/app/controller/LeftMenu.js
sed -i "/} else if (s === 'search') {\$/,/return false;/d" "$LEFT_MENU"
test "$(grep -c "s === 'search') {" "$LEFT_MENU")" = 0
grep -q "case 'search':" "$LEFT_MENU"
sed -i "s#'ctrl+h': #'ctrl+h,ctrl+l': #" "$LEFT_MENU"
grep -q "'ctrl+h,ctrl+l': _.bind(this.onShortcut, this, 'replace')" "$LEFT_MENU"
gzip -9kf "$LEFT_MENU"
chown -R ds:ds "$LEFT_MENU" "$LEFT_MENU.gz"
