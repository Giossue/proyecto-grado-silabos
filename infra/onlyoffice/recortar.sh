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

SHEET=sdkjs/word/sdk-all.js
FIELD='/"clave"/.test(this.Faa()||"")'
KIND='(/sistema:/.test(this.Faa())?"Dato del sistema: ":"Respuesta del formulario: ")'
sed -i \
  -e 's#C=q&&this.Qa.Qzh&&this.Qa.kj.aga.ARa?this.Qa.kj.aga.va:null#C=q\&\&this.Qa.Qzh\&\&!Asc.editor.YR()?new AscCommonWord.Dy(255,208,66):null#' \
  -e 's#b.Dr(C.r,C.cb,C.b,255),Q.Cid(C)#b.Dr(C.r,C.cb,C.b,102),Q.Cid(C)#' \
  -e 's#this.dxi=function(x,u){if(!(!u||#this.dxi=function(x,u){if(!(Asc.editor.YR()||!u||#' \
  -e 's#this.cxi=function(x,u){if(!u||#this.cxi=function(x,u){if(Asc.editor.YR()||!u||#' \
  -e 's#this.parent.document.Hd.kf.Vo&&(this.Tie=!0)#this.Ts.Faa\&\&/"clave"/.test(this.Ts.Faa()||"")?(this.Tie=!0,this.za=""):&#' \
  -e "s#AscCommon.UP.pma===a&&this.lg()&&(e=this.LO().Iya)&&#AscCommon.UP.pma===a\&\&(e=this.lg()?this.LO().Iya:$FIELD\&\&!Asc.editor.YR()?$KIND+this.jXa():\"\")\&\&#" \
  -e "s#if(AscCommon.zJ===a||(AscCommon.AQ===a||AscCommon.C_a===a)&&this.Up())this.pI(!0),this.bra(!0),this.d6()||#AscCommon.zJ===a\&\&$FIELD\&\&this.Fa.Qa.mk().oM===this\&\&this.Fa.Qa.uH(this.ec());if(AscCommon.zJ===a||(AscCommon.AQ===a||AscCommon.C_a===a)\&\&this.Up())this.pI(!0),this.bra(!0),this.d6()||$FIELD||#" \
  -e 's#var k=!n.rJa()||n.d6();n.bra(!1)#var k=!n.rJa()||n.d6()||/"clave"/.test(n.Faa()||"");n.bra(!1)#' \
  -e 's#A&&(b.rect(A.ma,A.ka,A.Ha,A.mb),b.qy())}}b.l2(#A\&\&(b.rect(A.ma,A.ka,A.Ha,A.mb),b.qy(),!za\&\&C\&\&X.gg===qa\&\&X.mj===ya\&\&X.Faa\&\&window.silabosIcon(b.Pd,b.wf,A,X.Faa()))}}b.l2(#' \
  -e 's#function ZQ(a,b){if(!a.ij()#function ZQ(a,b){if(Asc.editor.YR()\&\&/"clave"/.test(a.Faa()||""))return!0;if(!a.ij()#' \
  -e 's#z.Vga=function(a){$Q(this,a.zc)?#z.Vga=function(a){$Q(this,a.zc)||ZQ(this,a.zc)?#' \
  -e 's#d.prototype.gd=function(p,r){var t=p.Oof;#d.prototype.gd=function(p,r){if(Asc.editor\&\&Asc.editor.YR\&\&Asc.editor.YR()\&\&this.parent\&\&this.parent.AJ\&\&"logo_facultad"===this.parent.AJ.Iva)return;var t=p.Oof;#' \
  "$SHEET"
for PATCH in 'Asc.editor.YR()?new AscCommonWord.Dy:1' 'b.Dr(C.r,C.cb,C.b,102):1' 'Asc.editor.YR()||!u||:2' 'this.Tie=!0,this.za="":1' 'Respuesta del formulario: :2' 'this.Fa.Qa.uH(this.ec());if(AscCommon.zJ===a:1' 'n.d6()||/"clave"/:1' 'window.silabosIcon(b.Pd:1' 'if(Asc.editor.YR()&&/"clave"/.test(a.Faa()||""))return!0:1' '||ZQ(this,a.zc)?this.I3b(a):2' '"logo_facultad"===this.parent.AJ.Iva:1'; do
  test "$(grep -oF "${PATCH%:*}" "$SHEET" | wc -l)" = "${PATCH##*:}"
done
cat /tmp/iconos.js >> "$SHEET"
gzip -9kf "$SHEET"
chown -R ds:ds "$SHEET" "$SHEET.gz"
