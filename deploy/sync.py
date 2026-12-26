"""Publish the public game's static files. Requires Python 3.6+; run via systemd."""
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import tarfile
import tempfile
from urllib.request import Request, urlopen

API = 'https://api.github.com/repos/zhangjinteng/zjt-driver'
SITE = Path('/www/wwwroot/driver.irun.top')
STATE = Path('/var/lib/driver-irun-top')
VERSION = 'driver-version.json'
STATIC_DIRS = {'assets', 'js', 'css', 'images', 'audio', 'fonts'}
STATIC_TYPES = {
    '.js', '.mjs', '.css', '.json', '.wasm', '.glb', '.gltf', '.bin',
    '.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.svg', '.ico',
    '.woff', '.woff2', '.ttf', '.mp3', '.wav', '.ogg', '.webm', '.mp4',
}
MAX_BYTES = 128 * 1024 * 1024


def get(path):
    request = Request(API + path, headers={
        'User-Agent': 'driver-irun-top-deploy',
        'Cache-Control': 'no-cache',
    })
    return urlopen(request, timeout=30)


def head():
    with get('/git/ref/heads/main') as response:
        sha = json.load(response)['object']['sha']
    if not re.fullmatch('[0-9a-f]{40}', sha):
        raise ValueError('Invalid main commit')
    return sha


def stage(sha, work):
    """Copy only regular static files from the pinned archive, never run repo code."""
    files = {}
    total = 0
    with get('/tarball/' + sha) as response, tarfile.open(fileobj=response, mode='r|gz') as archive:
        for item in archive:
            path = PurePosixPath(item.name)
            if path.is_absolute() or '..' in path.parts or '\\' in item.name:
                raise ValueError('Unsafe archive path')
            parts = path.parts[1:]  # GitHub wraps all paths in one repository directory
            if not parts or item.isdir() or any(p.startswith('.') for p in parts):
                continue
            name = '/'.join(parts)
            if name != 'index.html' and not (parts[0] in STATIC_DIRS and path.suffix.lower() in STATIC_TYPES):
                continue
            total += item.size
            if not item.isfile() or name in files or total > MAX_BYTES:
                raise ValueError('Invalid or oversized game package')
            temp = work / str(len(files))
            with archive.extractfile(item) as src, temp.open('wb') as dest:
                shutil.copyfileobj(src, dest)
            if temp.stat().st_size != item.size:
                raise ValueError('Truncated download')
            files[name] = temp

    index = files.pop('index.html').read_bytes()
    if not re.search(r'<html\b[^>]*>.*</html>', index.decode('utf-8'), re.I | re.S):
        raise ValueError('Invalid index.html')
    return index, files


def publish(name, data):
    """Replace a single file atomically, retaining unrelated panel-managed files."""
    target = SITE
    for part in name.split('/')[:-1]:
        target = target / part
        if target.is_symlink():
            raise ValueError('Refusing symlinked directory')
        target.mkdir(exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=str(target), prefix='.deploy-', delete=False) as tmp:
        try:
            tmp.write(data)
            tmp.close()
            os.chmod(tmp.name, 0o644)
            os.replace(tmp.name, str(SITE / name))
        finally:
            if os.path.exists(tmp.name):
                os.unlink(tmp.name)


def main():
    sha = head()
    marker = SITE / VERSION
    if marker.is_file() and (SITE / 'index.html').is_file():
        try:
            current = json.loads(marker.read_text())
        except ValueError:
            current = {}
        if (isinstance(current, dict) and current.get('sha') == sha and
                current.get('index_sha256') == hashlib.sha256((SITE / 'index.html').read_bytes()).hexdigest()):
            return
    with tempfile.TemporaryDirectory(dir=str(STATE)) as folder:
        index, files = stage(sha, Path(folder))
        if head() != sha:
            print('main changed during download, skipping ' + sha)
            return
        for name, source in files.items():
            publish(name, source.read_bytes())
        publish('index.html', index)
        version = {'sha': sha, 'index_sha256': hashlib.sha256(index).hexdigest()}
        publish(VERSION, (json.dumps(version) + '\n').encode())
        print('Published ' + sha)


if __name__ == '__main__':
    main()
