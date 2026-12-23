set -eu

cd "$1/opt/collaboraoffice"

find share/dictionaries -mindepth 1 -maxdepth 1 ! -name dict-es ! -name dict-en -exec rm -rf {} +
find share/dictionaries -name 'th_*' -delete
find program/resource -mindepth 1 -maxdepth 1 -type d ! -name es ! -name 'en*' -exec rm -rf {} +
find share/fonts/truetype -type f ! -iname 'Liberation*' ! -iname 'Carlito*' ! -iname 'Caladea*' ! -iname 'DejaVu*' ! -iname 'opens___*' -delete
find share/config -name 'images_*.zip' ! -name images_colibre.zip -delete
rm -rf share/gallery share/template share/wizards share/tipoftheday share/autotext help readmes

find "$1/usr/share/coolwsd/browser" -type f ! -name '*.html' ! -name '*.json' ! -name '*.xml' -delete

test -s program/libmergedlo.so
test -s share/fonts/truetype/LiberationSerif-Regular.ttf
