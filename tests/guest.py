#!/usr/bin/env python3
"""Run against a logged-in development VM with the chosen app already installed."""
import argparse
from base64 import b64decode
import json
from pathlib import Path
import re
import shlex
import subprocess
import tempfile
import time
from uuid import uuid4


def command(*arguments, stdin=None):
    completed = subprocess.run(["acdev", *arguments], input=stdin, text=True, capture_output=True, timeout=45)
    if completed.returncode:
        raise RuntimeError(f"acdev {' '.join(arguments)}: {completed.stderr.strip()}")
    return completed.stdout.strip()


def evaluate(window, source):
    return json.loads(command("eval", window, "-", "--session", "vm", stdin=source))


def windows(app_id):
    listing = command("webs", "--session", "vm")
    return list(dict.fromkeys(re.findall(rf"\b{re.escape(app_id)}#\d+\b", listing)))


def eventually(check, condition, timeout=60):
    deadline = time.monotonic() + timeout
    last = None
    while time.monotonic() < deadline:
        try:
            if check():
                return
        except (RuntimeError, json.JSONDecodeError) as error:
            last = error
        time.sleep(0.25)
    raise RuntimeError(f"Timed out waiting for {condition}; last error: {last}")


def assert_page(web, source, condition, timeout=60):
    eventually(lambda: evaluate(web, source), condition, timeout)


def open_app(app_id):
    if not windows(app_id):
        evaluate("desktop", f'void import("acde:apps").then(({{apps}}) => apps.open({json.dumps(app_id)})); true')
    eventually(lambda: len(windows(app_id)) > 0, f"{app_id} window")
    return app_id


def close_app(app_id):
    if windows(app_id):
        evaluate(app_id, "setTimeout(() => window.close(), 200); true")
    eventually(lambda: len(windows(app_id)) == 0, f"all {app_id} windows to exit")


def click(web, selector):
    assert_page(web, f"""(() => {{
      const element = document.querySelector({json.dumps(selector)});
      return Boolean(element && !element.disabled);
    }})()""", f"enabled control {selector}")
    success = evaluate(web, f"""(() => {{
      const element = document.querySelector({json.dumps(selector)});
      if (!element || element.disabled) return false;
      element.click();
      return true;
    }})()""")
    if not success:
        raise RuntimeError(f"Unavailable control in {web}: {selector}")


def fill(web, selector, value):
    success = evaluate(web, f"""(() => {{
      const element = document.querySelector({json.dumps(selector)});
      if (!element) return false;
      element.focus();
      element.value = {json.dumps(value)};
      element.dispatchEvent(new Event('input', {{bubbles:true}}));
      element.dispatchEvent(new Event('change', {{bubbles:true}}));
      return true;
    }})()""")
    if not success:
        raise RuntimeError(f"Unavailable input in {web}: {selector}")


def file_test(path, needle=None, absent=False):
    quoted_path = shlex.quote(path)
    if absent:
        script = f"test ! -e {quoted_path}"
    elif needle is None:
        script = f"test -s {quoted_path}"
    else:
        script = f"rg -Fq -- {shlex.quote(needle)} {quoted_path} || grep -Fq -- {shlex.quote(needle)} {quoted_path}"
    try:
        command("vm", "run", script)
        return True
    except RuntimeError:
        return False


def verify_hugo():
    close_app("hugo")
    web = open_app("hugo")
    marker = uuid4().hex[:8]
    site_title = f"验收站 {marker}"
    post_title = f"验收文章 {marker}"
    assert_page(web, "!!document.querySelector('#show-new-site')", "Hugo main page")
    click(web, "#show-new-site")
    fill(web, "#site-name", site_title)
    fill(web, "#theme", "journal")
    click(web, "#site-form button[type=submit]")
    assert_page(web, f"document.querySelector('#sites').textContent.includes({json.dumps(site_title)})", "Journal site")
    click(web, "#show-new-post")
    fill(web, "#post-name", post_title)
    click(web, "#post-form button[type=submit]")
    assert_page(web, f"document.querySelector('#posts').textContent.includes({json.dumps(post_title)})", "new article")
    for round_no in (1, 2):
        content = f"# Verified preview {marker} {round_no}\n\n**Rendered Markdown.**"
        fill(web, "#markdown", content)
        click(web, "#save")
        assert_page(
            web,
            f"""document.querySelector('#preview').textContent.includes('Verified preview {marker} {round_no}') &&
            document.querySelector('#preview strong')?.textContent === 'Rendered Markdown.'""",
            f"automatic preview refresh, pass {round_no}",
        )
    click(web, "#build")
    assert_page(web, "!document.querySelector('#output-link').hidden", "published static URL")
    proof = evaluate(web, f"""(async () => {{
      const output = document.querySelector('#output-link').href;
      const home = await fetch(output);
      const doc = new DOMParser().parseFromString(await home.text(), 'text/html');
      const article = doc.querySelector('a[href*="/posts/"]');
      if (!article) return false;
      const post = await fetch(new URL(article.getAttribute('href'), output));
      return home.ok && post.ok && (await post.text()).includes('Verified preview {marker} 2');
    }})()""")
    assert proof, "static index or second revision is missing"
    click(web, "#output-link")
    assert_page(web, f"location.pathname.startsWith('/output/') && document.body.textContent.includes({json.dumps(post_title)})",
                "user opened static website")
    close_app("hugo")
    web = open_app("hugo")
    assert_page(web, f"!!document.querySelector('#sites') && document.querySelector('#sites').textContent.includes({json.dumps(site_title)})",
                "persisted site on complete reopen")
    assert_page(web, f"document.querySelector('#markdown')?.value === {json.dumps(content)}", "selected article and saved text on reopen")
    print("PASS site selection, article selection and saved Markdown survive complete reopen", flush=True)
    draft = f"# Recovered draft {marker}\n\nUnsaved text retained locally."
    fill(web, "#markdown", draft)
    close_app("hugo")
    web = open_app("hugo")
    assert_page(web, f"document.querySelector('#markdown')?.value === {json.dumps(draft)}", "unsaved draft on reopen")
    assert_page(web, "document.querySelector('#feedback').textContent.includes('恢复了未保存')", "draft recovery message")
    click(web, "#save")
    assert_page(web, f"document.querySelector('#preview').textContent.includes('Recovered draft {marker}')", "saved recovered draft renders through Hugo")
    print(f"PASS Hugo {marker}: themed site, two saves and live renders, built article, open output, saved selections and draft recovery", flush=True)


if __name__ == "__main__":
    verify_hugo()
