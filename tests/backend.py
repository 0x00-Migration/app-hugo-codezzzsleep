#!/usr/bin/env python3
"""Test the actual Hugo binary, preview process and disposable on-disk workspace."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import signal
import socket
import subprocess
import tempfile
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

REPO = Path(__file__).resolve().parents[1]


class Backend:
    def __init__(self, data, temporary):
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            self.port = sock.getsockname()[1]
        self.log = (temporary / 'backend.log').open('a')
        self.data = data
        self.harness = temporary / 'serve.ts'
        self.harness.write_text('import app from ' + json.dumps(str(REPO / 'server.ts')) +
            '; Bun.serve({port:Number(process.env.PORT),fetch:app.fetch});')
        self.start()

    def start(self):
        self.process = subprocess.Popen(['bun', str(self.harness)], cwd=REPO,
            env={**os.environ, 'ACDE_APP_DATA': str(self.data), 'PORT': str(self.port)},
            stdout=self.log, stderr=self.log, start_new_session=True)
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            try:
                if self.request('/api/projects')[0] == 200:
                    return
            except OSError:
                pass
            time.sleep(.05)
        raise AssertionError('Backend did not start; inspect log')

    def request(self, path, method='GET', body=None):
        data = json.dumps(body, ensure_ascii=False).encode() if body is not None else None
        req = Request(f'http://127.0.0.1:{self.port}{path}', method=method, data=data,
            headers={'Content-Type': 'application/json'})
        try:
            response = urlopen(req, timeout=20)
        except HTTPError as error:
            response = error
        with response:
            return response.status, response.read()

    def api(self, path, method='GET', body=None):
        status, result = self.request('/api' + path, method, body)
        assert 200 <= status < 300, (path, status, result)
        return json.loads(result)

    def stop(self):
        if self.process.poll() is None:
            os.killpg(self.process.pid, signal.SIGKILL)
            self.process.wait(timeout=10)


def run(full_disk):
    with tempfile.TemporaryDirectory(prefix='hugo-backend-') as temporary:
        root = Path(temporary)
        data = root / 'data'
        data.mkdir()
        mounted = False
        backend = None
        try:
            if full_disk:
                subprocess.run(['mount', '-t', 'tmpfs', '-o', 'size=8M', 'tmpfs', str(data)], check=True)
                mounted = True
            backend = Backend(data, root)
            assert backend.request('/api/projects', 'POST', {'name': 'Invalid', 'theme': 'missing'})[0] == 400
            projects = [backend.api('/projects', 'POST', {'name': '站点 🧪 ' + theme, 'theme': theme})
                for theme in ('paper', 'journal')]
            project = projects[1]
            prefix = '/projects/' + project['id']
            def create(index):
                return backend.api(prefix + '/posts', 'POST', {'title': f'文章 {index}'})
            with ThreadPoolExecutor(max_workers=6) as workers:
                posts = list(workers.map(create, range(12)))
            assert len(backend.api(prefix + '/posts')['posts']) == 12
            post = posts[0]
            post_path = prefix + '/posts/' + post['id']
            preview = '/preview/' + project['id'] + '/posts/' + post['id'] + '/'
            assert backend.request(preview)[0] == 200
            for index in range(20):
                body = f'# Revision {index}\n\n**Rendered Markdown {index}**'
                backend.api(post_path, 'PUT', {'content': body})
                status, html = backend.request(preview)
                assert status == 200 and f'<strong>Rendered Markdown {index}</strong>'.encode() in html
            print('PASS both bundled themes, 12 concurrent article creates, 20 real Hugo preview refreshes', flush=True)
            with ThreadPoolExecutor(max_workers=6) as workers:
                outputs = list(workers.map(lambda _: backend.api(prefix + '/build', 'POST'), range(6)))
            assert len({item['url'] for item in outputs}) == 1
            output = outputs[0]['url']
            article = output + 'posts/' + post['id'] + '/'
            assert backend.request(output)[0] == 200
            assert b'<strong>Rendered Markdown 19</strong>' in backend.request(article)[1]
            assert backend.request(output + '%2e%2e%2fsecret')[0] == 400
            assert backend.request(output + '%ZZ')[0] == 400
            print('PASS concurrent builds, static index/article, malformed and traversal paths', flush=True)
            process_list = subprocess.check_output(['ps', '-eo', 'pid,ppid,args'], text=True)
            children = [int(row.split()[0]) for row in process_list.splitlines()[1:]
                if len(row.split()) > 2 and row.split()[1] == str(backend.process.pid) and 'server --source' in row]
            assert children, 'Preview child missing'
            for pid in children:
                os.kill(pid, signal.SIGKILL)
            time.sleep(.1)
            assert backend.request(preview)[0] == 200
            print('PASS killed preview child is automatically replaced', flush=True)
            for cycle in range(6):
                body = f'# Committed before SIGKILL {cycle}'
                backend.api(post_path, 'PUT', {'content': body})
                backend.stop()
                backend.start()
                saved = next(item for item in backend.api(prefix + '/posts')['posts'] if item['id'] == post['id'])
                assert saved['content'] == body
                assert backend.request(preview)[0] == 200
            print('PASS six backend SIGKILL/restart cycles retain all 12 articles and the latest edit', flush=True)
            directory = data / 'hugo-workspace/output'
            (directory / project['id']).rename(directory / ('.previous-' + project['id']))
            backend.stop()
            backend.start()
            assert backend.request(article)[0] == 200
            print('PASS interrupted output replacement recovers the previous published build', flush=True)
            if full_disk:
                filler = data / 'filler'
                with filler.open('wb', buffering=0) as handle:
                    try:
                        while True:
                            handle.write(b'x' * 4096)
                    except OSError as error:
                        assert error.errno == 28
                status, _ = backend.request('/api' + post_path, 'PUT', {'content': 'Must not be acknowledged'})
                assert status == 507, status
                saved = next(item for item in backend.api(prefix + '/posts')['posts'] if item['id'] == post['id'])
                assert saved['content'] == body
                assert backend.request('/api' + prefix + '/build', 'POST')[0] >= 400
                assert backend.request(article)[0] == 200
                filler.unlink()
                backend.api(post_path, 'PUT', {'content': '# Recovered after ENOSPC'})
                backend.api(prefix + '/build', 'POST')
                assert b'Recovered after ENOSPC' in backend.request(article)[1]
                print('PASS real ENOSPC preserves article and prior output, then save/build recover', flush=True)
        finally:
            if backend:
                backend.stop()
                backend.log.close()
            if mounted:
                subprocess.run(['umount', str(data)], check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--full-disk', action='store_true', help='requires a private tmpfs mount')
    run(parser.parse_args().full_disk)
