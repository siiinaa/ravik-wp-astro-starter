"""Build a private Node preview ZIP from a freshly built Astro tree."""
from pathlib import Path
import hashlib, json, sys, zipfile


def require(condition, message):
    if not condition:
        raise ValueError(message)


def package(target):
    root = Path(__file__).resolve().parents[1]
    dist = root / 'dist'
    require(not dist.is_symlink(), 'Unexpected build symlink')
    items = {}
    for entry in sorted(dist.rglob('*')):
        name = entry.relative_to(dist)
        require(not entry.is_symlink() and not name.is_absolute() and '\\' not in str(name)
                and name.parts[0] in {'client', 'server'} and not any(
                    c in {'..','node_modules','docs'} or c.startswith('.') or ':' in c for c in name.parts),
                f'Unexpected path: {name}')
        if entry.is_file():
            require(entry.suffix.lower() in {'.html','.svg','.js','.mjs','.css','.woff2','.txt','.png','.jpg','.webp','.avif','.ico','.json'}, 'Review asset type: '+str(name))
            data = entry.read_bytes()
            if entry.suffix == '.mjs':
                # Node resolves the manifest relative to import.meta.url. Keep that behavior after extraction.
                absolute = json.dumps((dist/'server/chunks').as_uri()+'/').encode()
                data = data.replace(b'"absoluteServerDir":'+absolute,
                                    b'"absoluteServerDir":new URL("./",import.meta.url).href')
                data = data.replace(json.dumps(str(root/'src/pages/news.astro')).encode(), b'"src/pages/news.astro"')
            require(root.as_uri().encode() not in data and str(root).encode() not in data,
                    'Review local build path in '+str(name))
            items['previewapp/'+name.as_posix()] = data
    require({'previewapp/server/entry.mjs','previewapp/client/index.html'} <= set(items), 'Run npm run build first')
    manifest = json.loads((root/'package.json').read_bytes())
    manifest['scripts'] = {'start':'node app.js'}
    items['package.json'] = json.dumps(manifest, indent=2).encode()
    items['package-lock.json'] = (root/'package-lock.json').read_bytes()
    launcher = (root/'app.js').read_text(encoding='utf8')
    require(launcher.count('./dist/server/entry.mjs')==1 and launcher.count("'development'")==1, 'Review launcher layout')
    launcher = launcher.replace('./dist/server/entry.mjs','./previewapp/server/entry.mjs')
    items['app.js'] = launcher.encode()
    fingerprints = {k:hashlib.sha256(v).hexdigest() for k,v in items.items()}
    revision = hashlib.sha256(json.dumps(fingerprints,sort_keys=True).encode()).hexdigest()[:16]
    items['app.js'] = launcher.replace("'development'",repr(revision)).encode()
    target.parent.mkdir(parents=True,exist_ok=True)
    with zipfile.ZipFile(target,'w') as z:
        for name, data in sorted(items.items()):
            z.writestr(zipfile.ZipInfo(name),data,compress_type=zipfile.ZIP_DEFLATED)
    with zipfile.ZipFile(target) as z:
        require(z.testzip() is None and set(z.namelist())==set(items), 'Archive mismatch')
    print(json.dumps(dict(revision=revision,sha256=hashlib.sha256(target.read_bytes()).hexdigest(),members=len(items))))


if __name__=='__main__':
    package(Path(sys.argv[1]) if len(sys.argv)>1 else Path('artifacts/preview.zip'))
