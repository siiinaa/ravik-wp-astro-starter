"""Export the built home page as one self-contained showcase HTML file.

Reads dist/client/index.html (produced by `npm run build`), inlines every
root-relative asset referenced from it (fonts become data URIs, the brand
mark becomes an inline SVG, stylesheets are folded into <style>), drops the
preview robots meta, and writes artifacts/showcase/index.html.

The output needs no server and no external files: open it directly or serve
it from any static host. It is a demonstration artifact, not the production
preview bundle (scripts/bundle.py builds that one).
"""
import base64
import html as html_lib
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist' / 'client'
OUT = ROOT / 'artifacts' / 'showcase' / 'index.html'

MIME = {
    '.woff2': 'font/woff2',
    '.woff': 'font/woff',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.css': 'text/css',
    '.js': 'text/javascript',
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def data_uri(path):
    mime = MIME.get(path.suffix.lower(), 'application/octet-stream')
    return 'data:%s;base64,%s' % (mime, base64.b64encode(path.read_bytes()).decode('ascii'))


def inline_css_urls(css, css_dir):
    def repl(m):
        url = m.group(2).strip()
        if url.startswith(('data:', 'http://', 'https://', '//')):
            return m.group(0)
        target = (DIST / url.lstrip('/')) if url.startswith('/') else (css_dir / url)
        require(target.is_file(), 'Missing asset referenced from CSS: ' + url)
        return 'url(' + data_uri(target) + ')'
    return re.sub(r'url\((["\']?)([^)"\']+)\1\)', repl, css)


ARTIFACT_NOTE = '<!-- Ravik showcase artifact: generated from the built home page by scripts/showcase.py. Self-contained demo; see README for the production preview bundle. -->'


def main():
    index = DIST / 'index.html'
    if not index.is_file():
        print('dist/client/index.html missing; running astro build...', file=sys.stderr)
        subprocess.run(['npm', 'run', 'build'], cwd=ROOT, check=True)
    require(index.is_file(), 'Run npm run build first')
    page = index.read_text(encoding='utf8')

    # 1. Fold linked stylesheets into inline <style> blocks (with inlined fonts);
    #    icon links become data URIs instead.
    def link_repl(m):
        tag = m.group(0)
        href = m.group(2)
        if not href.startswith('/'):
            return tag
        if 'rel="stylesheet"' not in tag and "rel='stylesheet'" not in tag:
            target = DIST / href.lstrip('/')
            require(target.is_file(), 'Missing linked asset: ' + href)
            return tag.replace(href, data_uri(target))
        css_path = DIST / href.lstrip('/')
        require(css_path.is_file(), 'Missing stylesheet: ' + href)
        css = inline_css_urls(css_path.read_text(encoding='utf8'), css_path.parent)
        return '<style>' + css + '</style>'
    page = re.sub(r'<link[^>]*\bhref=(["\'])(/[^"\']+)\1[^>]*>', link_repl, page)

    # 2. Inline url(...) references left in already-inline <style> blocks.
    def style_repl(m):
        return '<style>' + inline_css_urls(m.group(1), DIST) + '</style>'
    page = re.sub(r'<style>(.*?)</style>', style_repl, page, flags=re.S)

    # 3. Inline images and scripts referenced by root-relative paths.
    def img_repl(m):
        attr, quote, src = m.group(1), m.group(2), m.group(3)
        if not src.startswith('/'):
            return m.group(0)
        target = DIST / src.lstrip('/')
        require(target.is_file(), 'Missing image: ' + src)
        return '<img%s src=%s%s%s>' % (attr, quote, data_uri(target), quote)
    page = re.sub(r'<img([^>]*?)\bsrc=(["\'])(/[^"\']+)\2[^>]*>', img_repl, page)

    def script_repl(m):
        src = m.group(2)
        if not src.startswith('/'):
            return m.group(0)
        target = DIST / src.lstrip('/')
        require(target.is_file(), 'Missing script: ' + src)
        return '<script>' + target.read_text(encoding='utf8') + '</script>'
    page = re.sub(r'<script[^>]*\bsrc=(["\'])(/[^"\']+)\1[^>]*>\s*</script>', script_repl, page)

    # 4. Root-relative page links stay as they are for a hosted demo, but the
    #    artefact must not depend on them: keep hrefs, they are navigation.
    #    Remove preview-only robots directive so the public demo is indexable.
    page = re.sub(r'<meta[^>]*name=["\']robots["\'][^>]*>\s*', '', page)

    require(page.count('<h1') == 1, 'Expected exactly one h1 in showcase')
    require('data:font/woff2;base64,' in page, 'Fonts were not inlined')
    require('https://ravik.ir' in page, 'Canonical/brand origin missing')
    require('PREVIEW_PASSWORD' not in page, 'Secret leaked into showcase')
    require(not re.search(r'(?:src|href)\s*=\s*["\']/_astro/', page), 'Root-relative asset still referenced')

    OUT.parent.mkdir(parents=True, exist_ok=True)
    if '<head>' in page:
        page = page.replace('<head>', '<head>' + ARTIFACT_NOTE, 1)
    OUT.write_text(page, encoding='utf8')
    print('wrote %s (%d bytes)' % (OUT, OUT.stat().st_size))


if __name__ == '__main__':
    main()
