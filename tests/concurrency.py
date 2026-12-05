#!/usr/bin/env python3
"""Race acknowledged saves and published-file reads against real Hugo builds."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import tempfile
from threading import Event

from backend import Backend


def run(evidence):
    evidence.mkdir(parents=True, exist_ok=True)
    directory = Path(tempfile.mkdtemp(prefix='hugo-concurrency-', dir=evidence))
    data = directory / 'data'
    data.mkdir()
    backend = None
    report = {'directory': str(directory)}
    try:
        backend = Backend(data, directory)
        project = backend.api('/projects', 'POST', {'name': 'Concurrent workspace', 'theme': 'paper'})
        prefix = '/projects/' + project['id']
        post = backend.api(prefix + '/posts', 'POST', {'title': 'Race article'})
        path = prefix + '/posts/' + post['id']
        preview = '/preview/' + project['id'] + '/posts/' + post['id'] + '/'
        assert backend.request(preview)[0] == 200
        def save(index):
            text = f'# Concurrent revision {index}\n\n' + (f'Body {index} ') * 2000
            status, body = backend.request('/api' + path, 'PUT', {'content': text})
            assert status == 200 and json.loads(body).get('content') == text, (index, status)
            return text
        with ThreadPoolExecutor(max_workers=6) as workers:
            saved = set(workers.map(save, range(24)))
        def content():
            return next(item for item in backend.api(prefix + '/posts')['posts'] if item['id'] == post['id'])['content']
        latest = content()
        assert latest in saved
        backend.stop()
        backend.start()
        assert content() == latest
        report.update({'concurrent_saves': 24, 'save_response_echoes_match': True,
                       'latest_concurrent_save_retained_after_sigkill': True})
        output = backend.api(prefix + '/build', 'POST')['url']
        done = Event()
        reads = 0
        failures = []
        def build_versions():
            try:
                for index in range(10):
                    backend.api(path, 'PUT', {'content': f'# Published generation {index}'})
                    backend.api(prefix + '/build', 'POST')
            finally:
                done.set()
        def read_output():
            nonlocal reads
            while not done.is_set() or reads < 100:
                status, html = backend.request(output + 'posts/' + post['id'] + '/')
                reads += 1
                if status != 200 or b'</html>' not in html or b'Race article' not in html:
                    failures.append({'status': status, 'read': reads})
        with ThreadPoolExecutor(max_workers=2) as workers:
            jobs = [workers.submit(build_versions), workers.submit(read_output)]
            for job in jobs:
                job.result()
        report.update({'builds_while_reading': 10, 'published_file_reads': reads, 'incomplete_or_failed_reads': failures})
        assert not failures, failures[:10]
        latest = content()
        assert latest == '# Published generation 9'
        backend.stop()
        backend.start()
        assert content() == latest
        status, html = backend.request(output + 'posts/' + post['id'] + '/')
        assert status == 200 and b'Published generation 9' in html and b'</html>' in html
        report.update({'latest_build_retained_after_sigkill': True, 'pass': True})
    except Exception as error:
        report.update({'pass': False, 'error': repr(error)})
    finally:
        if backend:
            backend.stop()
            backend.log.close()
    (evidence / 'results.json').write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps(report), flush=True)
    raise SystemExit(0 if report['pass'] else 1)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--evidence-dir', type=Path)
    arguments = parser.parse_args()
    run(arguments.evidence_dir or Path(tempfile.mkdtemp(prefix='hugo-test-')))
