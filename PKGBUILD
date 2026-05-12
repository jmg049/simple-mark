# Maintainer: Jack Geraghty <jgeraghty049@gmail.com>
pkgname=simple-mark
pkgver=0.1.0
pkgrel=1
pkgdesc="A focused markdown reader and editor"
arch=('x86_64')
url="https://github.com/jmg049/simple-mark"
license=('MIT')
depends=('webkit2gtk-4.1' 'gtk3' 'openssl')
makedepends=('rust' 'cargo' 'pkgconf')
provides=('simple-mark')
conflicts=('simple-mark-git')
install="$pkgname.install"
source=("$pkgname-$pkgver.tar.gz::https://github.com/jmg049/simple-mark/archive/refs/tags/v${pkgver}.tar.gz")
sha256sums=('SKIP')

build() {
    cd "$srcdir/$pkgname-$pkgver"
    cargo tauri build --no-bundle
}

package() {
    cd "$srcdir/$pkgname-$pkgver"

    install -Dm755 "src-tauri/target/release/simple-mark" \
        "$pkgdir/usr/bin/simple-mark"

    install -Dm644 /dev/stdin "$pkgdir/usr/share/applications/simple-mark.desktop" <<EOF
[Desktop Entry]
Name=simple-mark
Comment=A focused markdown reader and editor
Exec=simple-mark
Icon=simple-mark
Type=Application
Categories=Office;TextEditor;
Terminal=false
StartupWMClass=simple-mark
MimeType=text/markdown;text/plain;
EOF

    install -Dm644 "src-tauri/icons/32x32.png" \
        "$pkgdir/usr/share/icons/hicolor/32x32/apps/simple-mark.png"
    install -Dm644 "src-tauri/icons/64x64.png" \
        "$pkgdir/usr/share/icons/hicolor/64x64/apps/simple-mark.png"
    install -Dm644 "src-tauri/icons/128x128.png" \
        "$pkgdir/usr/share/icons/hicolor/128x128/apps/simple-mark.png"
    install -Dm644 "src-tauri/icons/128x128@2x.png" \
        "$pkgdir/usr/share/icons/hicolor/256x256@2/apps/simple-mark.png"
    install -Dm644 "src-tauri/icons/icon.png" \
        "$pkgdir/usr/share/icons/hicolor/512x512/apps/simple-mark.png"
}
