"""Render approved, data-only Yulin submissions. No secrets or network access."""
import argparse
from datetime import date
from html import escape
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

THEMES = {'architecture': 'Architecture', 'mechanistic-interpretability': 'Mechanistic interpretability',
          'evaluation': 'Agentic Eval'}
MARK = '<!-- generated from project.json -->'


def check(ok, reason):
    if not ok:
        raise ValueError(reason)


def plain(value, limit=1500):
    check(isinstance(value, str) and 0 < len(value.strip()) <= limit, 'Missing or overlong text')
    return escape(value.strip())


def resource(kind, url):
    if not url:
        return ''
    parsed = urlsplit(url)
    check(parsed.scheme == 'https' and parsed.hostname and not parsed.username and not parsed.password,
          'Public HTTPS resource required')
    return f'<a class="resource {kind.lower()}" target="_blank" rel="noopener noreferrer" href="{plain(url)}">{kind}</a>'


def byline(names):
    visible = ', '.join(names[:3])
    if len(names) > 3:
        visible += f' <span class="more-authors">+{len(names)-3}</span>'
    return f'<span class="byline" title="All authors: {", ".join(names)}">{visible}</span>'


def build(path, shell):
    slug = path.parent.name
    check(len(slug) <= 40 and re.fullmatch('[a-z0-9]+(-[a-z0-9]+)*', slug), 'Invalid slug')
    data = json.loads(path.read_text())
    check(not set(data) - {'title', 'date', 'status', 'theme', 'authors', 'methods', 'cover', 'question',
                           'finding', 'steps', 'needs', 'paper', 'code', 'handoff', 'owner_ref'}, 'Unknown project field')
    title = plain(data['title'], 100)
    status, theme = data['status'], data['theme']
    check(status in ('Ongoing', 'Published', 'Shelved') and theme in THEMES, 'Unknown status or theme')
    check(isinstance(data.get('handoff', False), bool), 'Invalid team choice')
    if 'owner_ref' in data:
        check(data.get('handoff') and isinstance(data['owner_ref'], str) and
              re.fullmatch('[a-f0-9]{32}', data['owner_ref']), 'Invalid owner reference')
    created = date.fromisoformat(data['date'])
    check(created <= date.today(), 'Future project date')
    check(isinstance(data['authors'], list) and data['authors'], 'Authors required')
    names = [plain(a, 100) for a in data['authors']]
    check(isinstance(data['methods'], list) and data['methods'], 'Methods required')
    methods = ', '.join(plain(m, 70) for m in data['methods'])
    question, finding = plain(data['question']), plain(data['finding'])
    check(isinstance(data['steps'], list) and data['steps'], 'At least one public step required')

    def image(obj, prefix):
        check(set(obj) == {'file', 'alt'}, 'Use file and alt for each figure')
        name = obj['file']
        check(re.fullmatch(r'[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)', name) and
              (path.parent / name).is_file() and not (path.parent / name).is_symlink(), 'Missing or unsafe image')
        return f'<img src="{prefix}/content/workstreams/{slug}/{name}" alt="{plain(obj["alt"], 500)}">'

    cover = image(data['cover'], '.')
    items = []
    for step in data['steps']:
        check(not set(step) - {'title', 'text', 'figure'}, 'Unknown step field')
        heading = plain(step['title'], 100)
        check(len(heading.split()) <= 5, 'Step title exceeds five words')
        more = '<figure class="timeline-figure">' + image(step['figure'], '..') + '</figure>' if 'figure' in step else ''
        opened = ' open' if not items else ''
        items.append(f'<li><details{opened}><summary><span class="step-title">{heading}</span></summary>'
                     f'<div class="step-body"><p>{plain(step["text"], 3000)}</p>{more}</div></details></li>')
    needs = ''
    handoff = ''
    if status == 'Ongoing':
        if data.get('needs'):
            needs = f'<section class="collaboration-needs"><h2>Collaboration needs</h2><p>{plain(data["needs"])}</p></section>'
        if data.get('handoff') is True:
            handoff = '<!-- team-discussion -->'
            if 'owner_ref' in data:
                handoff += '<!-- owner-ref:' + data['owner_ref'] + ' -->'
    paper = resource('Paper', data.get('paper'))
    code = resource('Code', data.get('code'))
    tag = f'status-tag {status.lower()}">{status}</span>'
    ask = ''
    if needs:
        compute = ' data-compute' if re.search(r'\b(?:compute|GPUs?|H100s?)\b', data['needs'], re.I) else ''
        ask = f'<button class="ask"{compute} data-need="{plain(data["needs"])}">Project needs</button>'
    card = f'''<li data-created="{created}" data-methods="{methods}" data-authors="{', '.join(names)}">
            <a class="listing" href="./projects/{slug}.html" aria-labelledby="title-{slug}">
              <span class="cover">{cover}</span>
              <span class="listing-name" id="title-{slug}">{title}</span>
              <span class="listing-credit"><span class="listing-status {tag}{byline(names)}</span>
              <span class="summary">{question}</span>
            </a>
            <div class="actions">{paper}{ask}</div>
          </li>'''
    page = shell.replace('YULIN_TITLE', title).replace('YULIN_BODY', f'''{MARK}
    <header class="project-heading">
      <a class="back-to-projects" href="../#{theme}">← Back to Projects</a>
      <div class="project-title-line"><h1>{title}</h1>
        <span class="project-meta"><span class="type-tag">{THEMES[theme]}</span><span class="{tag}{paper}</span>
      </div>
    </header>
    {needs}
    <div class="project-layout">
      <article class="project-story">
        <table class="highlights"><caption>Project highlights</caption><tbody>
          <tr><th scope="row">Question</th><td>{question}</td></tr>
          <tr><th scope="row">Finding</th><td>{finding}</td></tr>
        </tbody></table>
        <section class="research-thread" aria-labelledby="timeline">
          <div class="journey-head"><h2 id="timeline">Project details</h2><button type="button" data-expand-all hidden>Expand all</button></div>
          <ol>{''.join(items)}</ol>
          {handoff}
        </section>
        <footer class="project-credits"><h2 id="authors">Authors</h2>
          <ul class="authors">{''.join('<li>'+n+'</li>' for n in names)}</ul>
          <div class="paper-links">{paper}{code}</div>
        </footer>
      </article>
      <!-- project-actions -->
    </div>''')
    return slug, theme, card, page


def integrate(site):
    home = site / 'index.html'
    text = home.read_text()
    outputs = {}
    for path in sorted((site/'content/workstreams').glob('*/project.json')):
        check(not path.is_symlink() and path.resolve().is_relative_to(site.resolve()), 'Untrusted path')
        slug, theme, card, page = build(path, Path(__file__).with_name('project-shell.html').read_text())
        target = site/'projects'/(slug+'.html')
        check(not target.is_symlink() and (not target.exists() or MARK in target.read_text()),
              'Cannot overwrite existing hand-authored project: ' + slug)
        start, end = f'<!-- card:{slug} -->', f'<!-- end:{slug} -->'
        text = re.sub(r'\n          '+re.escape(start)+'.*?'+re.escape(end), '', text, flags=re.S)
        check(f'href="./projects/{slug}.html"' not in text, 'Duplicate catalog entry')
        anchor = f'<h2 id="{theme}">{THEMES[theme]}</h2>\n        <ul class="listings">'
        check(text.count(anchor) == 1, 'Catalog section missing')
        text = text.replace(anchor, anchor+'\n          '+start+card+end, 1)
        outputs[target] = page
    for target, page in outputs.items():
        target.write_text(page)
    if outputs:
        home.write_text(text)
    return len(outputs)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--site', type=Path, default=Path('site'))
    print('Project submissions rendered:', integrate(parser.parse_args().site))
