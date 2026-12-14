"""Bind approved projects to one forum; render links without exposing credentials.

--check is offline. --verify is read-only. --sync may create project posts.
Only run credentialed modes on reviewed code, never on a contributor PR.
"""
import argparse
import html
import json
import os
from pathlib import Path
import re
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlparse
from urllib.request import Request, urlopen

GUILD = '1580085187927216190'
FORUM = '1580420773393469542'
BOT = '1580718494947999784'
SITE_URL = 'https://upcccccc.github.io/journey-to-the-west/'
BEGIN = '<!-- project-discussion:start -->'
END = '<!-- project-discussion:end -->'


class Discord:
    def __init__(self, token):
        self.token = token

    def call(self, method, path, body=None):
        request = Request('https://discord.com/api/v10' + path,
                          data=None if body is None else json.dumps(body).encode(),
                          headers={'Authorization': 'Bot ' + self.token,
                                   'Content-Type': 'application/json',
                                   'User-Agent': 'YulinProjects/1.0'}, method=method)
        for attempt in range(4):
            try:
                with urlopen(request, timeout=25) as response:
                    return json.load(response)
            except HTTPError as error:
                # Never log response bodies or credentials. Retry only explicit rate limits.
                if error.code == 429 and attempt < 3:
                    wait = float(json.loads(error.read()).get('retry_after', 1))
                    if wait > 30:
                        raise RuntimeError('Discord rate limit exceeds 30 seconds; retry later') from None
                    time.sleep(max(1, wait))
                    continue
                raise RuntimeError(f'Discord HTTP {error.code}; check bot access. No automatic POST retry.') from None
            except (URLError, TimeoutError):
                raise RuntimeError('Discord request failed; rerun to reconcile before creating any post.') from None


def load_config(path):
    config = json.loads(path.read_text())
    if (config['guild_id'], config['forum_id'], config['bot_id'], config['site_url']) != (GUILD, FORUM, BOT, SITE_URL):
        raise ValueError('Unexpected server, forum, bot or website destination')
    if not re.fullmatch(r'https://discord\.gg/[A-Za-z0-9-]+', config['invite_url']):
        raise ValueError('Invalid Discord invite')
    application_base = config.get('application_base_url', '')
    if application_base:
        parsed = urlparse(application_base)
        if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment or parsed.path not in ('', '/'):
            raise ValueError('Application service must be an HTTPS origin')
    seen = set()
    for project in config['projects']:
        if not isinstance(project.get('applications_open', False), bool):
            raise ValueError('applications_open must be a boolean')
        slug = project['id']
        if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', slug) or len(slug) > 40 or slug in seen:
            raise ValueError('Invalid or duplicate project ID')
        seen.add(slug)
        if not isinstance(project['title'], str) or not project['title'].strip():
            raise ValueError('Project title required')
        if not isinstance(project['summary'], str) or not 1 <= len(project['summary']) <= 900:
            raise ValueError('Project summary must be 1–900 characters')
        for value in project.get('tag_ids', []) + ([project['thread_id']] if project.get('thread_id') else []):
            if not isinstance(value, str) or not re.fullmatch(r'[0-9]{17,20}', value):
                raise ValueError('Invalid Discord ID')
    return config


def include_catalog(config, site):
    """Register reviewed catalog pages only. A forum post never opens applications."""
    index = (site / 'index.html').read_text()
    projects = {p['id']: p for p in config['projects']}
    links = re.findall(r'<a class="listing" href="\./projects/([^"/]+)\.html"', index)
    for slug in dict.fromkeys(links):
        if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', slug) or len(slug) > 40:
            raise ValueError('Invalid catalog project slug')
        path = site / 'projects' / (slug + '.html')
        if path.is_symlink() or not path.is_file():
            raise ValueError('Missing project page: ' + slug)
        text = path.read_text()
        status = re.search(r'<span class="status-tag [^"]+">(Ongoing|Published|Shelved)</span>', text)
        title = re.search(r'<h1>([^<>]+)</h1>', text)
        if not status or not title or not title[1].strip():
            raise ValueError('Project title and status required: ' + slug)
        if slug not in projects:
            question = re.search(r'<th scope="row">Question</th><td>([^<>]+)</td>', text)
            intro = html.unescape(question[1]).strip()[:650] + '\n\n' if question else ''
            project = {'id': slug, 'title': html.unescape(title[1]).strip(),
                       'summary': intro + 'What did you try? Share questions, reproduction results or a finding that surprised you.'}
            config['projects'].append(project)
            projects[slug] = project
        projects[slug]['status'] = status[1]
        projects[slug].pop('owner_ref', None)
        if status[1] == 'Ongoing' and '<!-- team-discussion -->' in text and not projects[slug].get('applications_open'):
            projects[slug]['team_requested'] = True
            owner = re.search(r'<!-- owner-ref:([a-f0-9]{32}) -->', text)
            if owner:
                projects[slug]['owner_ref'] = owner[1]
        else:
            projects[slug].pop('team_requested', None)
        if status[1] != 'Ongoing':
            projects[slug].pop('applications_open', None)


def forum_tags(forum, project):
    if project.get('tag_ids'):
        return project['tag_ids']
    tags = {t.get('name', '').strip().lower(): t['id']
            for t in forum.get('available_tags', []) if not t.get('moderated')}
    for name in (project.get('status', '').lower(), 'discussion', 'research', 'general', 'other'):
        if name and name in tags:
            return [tags[name]]
    if forum.get('flags', 0) & 16:
        raise ValueError('Select a forum tag for ' + project['id'] + ' from ' + str(tags))
    return []


def validate_thread(thread):
    if (thread.get('guild_id'), thread.get('parent_id'), thread.get('type')) != (GUILD, FORUM, 11):
        raise ValueError('Thread is not a public post in the configured projects forum')


def discover(api):
    threads = [t for t in api.call('GET', f'/guilds/{GUILD}/threads/active')['threads']
               if t.get('parent_id') == FORUM]
    before = ''
    while True:
        page = api.call('GET', f'/channels/{FORUM}/threads/archived/public?limit=100' + before)
        threads.extend(page['threads'])
        if not page.get('has_more'):
            return threads
        if not page['threads']:
            raise RuntimeError('Incomplete archive response; refusing to create duplicates')
        timestamp = page['threads'][-1]['thread_metadata']['archive_timestamp']
        next_before = '&before=' + quote(timestamp, safe='')
        if next_before == before:
            raise RuntimeError('Archive pagination did not advance')
        before = next_before


def sync(config, api, create=False, save=lambda: None):
    me = api.call('GET', '/users/@me')
    if me.get('id') != BOT or not me.get('bot'):
        raise ValueError('Token does not belong to Yulin Projects')
    forum = api.call('GET', f'/channels/{FORUM}')
    if forum.get('guild_id') != GUILD or forum.get('type') != 15:
        raise ValueError('Configured destination is not the Yulin projects forum')
    valid_tags = {tag['id'] for tag in forum.get('available_tags', [])}
    existing = None
    for project in config['projects']:
        if project.get('thread_id'):
            # A missing bound thread fails instead of silently recreating a deleted discussion.
            validate_thread(api.call('GET', '/channels/' + project['thread_id']))
            continue
        if not create:
            raise ValueError('Unbound project: ' + project['id'])
        suffix = ' · yulin:' + project['id']
        if existing is None:
            existing = discover(api)
        matches = [t for t in existing if t['name'].endswith(suffix) and t.get('owner_id') == BOT]
        if len(matches) > 1:
            raise RuntimeError('Multiple matching posts; maintainer must resolve before publishing')
        if matches:
            thread = matches[0]
        else:
            tags = forum_tags(forum, project)
            if len(tags) > 5 or not set(tags) <= valid_tags or (forum.get('flags', 0) & 16 and not tags):
                raise ValueError('Missing or invalid forum tags')
            title = project['title'][:100-len(suffix)] + suffix
            content = (project['summary'] + '\n\nProject: ' + SITE_URL + 'projects/' + project['id'] + '.html'
                       + ('\n\nTeam access requires owner approval.' if project.get('applications_open') else ''))
            thread = api.call('POST', f'/channels/{FORUM}/threads', {
                'name': title, 'auto_archive_duration': 4320, 'applied_tags': tags,
                'message': {'content': content, 'allowed_mentions': {'parse': []}}})
            existing.append(thread)
        validate_thread(thread)
        project['thread_id'] = thread['id']
        save()  # Persist after each success; recovery also scans active and archived bot posts.


PANEL_SLOT = '<!-- project-actions -->'


TEAM_NOTE = """<aside class="team-note">
            <h3><svg aria-hidden="true"><use href="./icons.svg#lock"/></svg>Continue with the team</h3>
            <p>Discuss unpublished work with the team on Discord after approval.</p>
            <div class="team-note-actions">
              <button type="button" data-apply data-project-discussion aria-haspopup="dialog" aria-controls="project-discussion">Apply to join</button>
            </div>
          </aside>"""


def render(config, site):
    homepage = site / 'index.html'
    home = homepage.read_text() if homepage.exists() else None
    legacy_cards = home and '<article class="card">' in home
    home_dialogs = []
    bindings = {p['id']: p for p in config['projects']}
    invite = html.escape(config['invite_url'])
    application_base = config.get('application_base_url', '').rstrip('/')

    def assets(text, prefix):
        text = re.sub(r'<link[^>]+href="[.]+/project-discussion.css[^" ]*"[^>]*>\s*', '', text)
        text = re.sub(r'<script[^>]+src="[.]+/project-discussion.js[^" ]*"[^>]*>\s*</script>\s*', '', text)
        return text.replace('</head>', f'<link rel="stylesheet" href="{prefix}/project-discussion.css?v=17">\n  <script src="{prefix}/project-discussion.js?v=18" defer></script>\n</head>')

    def replace_block(text, block):
        if BEGIN in text:
            return re.sub(re.escape(BEGIN) + r'.*?' + re.escape(END), lambda _: block, text, flags=re.S)
        return text.replace('</body>', block + '\n</body>')

    for page in sorted((site / 'projects').glob('*.html')):
        text = page.read_text()
        status = re.search(r'<span class="status-tag [^"]+">(Ongoing|Published|Shelved)</span>', text)
        panel = bool(status)
        if not panel and 'class="resource-links"' not in text:
            continue
        pending = False
        if panel:
            text = re.sub(r'<aside class="project-actions"[^>]*>.*?</aside>', PANEL_SLOT, text, flags=re.S)
            # Only an explicit handoff marker adds the invitation. All page data is public.
            text = re.sub(r'\n          <aside class="team-note"[^>]*>.*?</aside>', '', text, flags=re.S)
            accepts = bool(application_base and bindings.get(page.stem, {}).get('applications_open'))
            binding = bindings.get(page.stem, {})
            pending = bool(application_base and binding.get('team_requested') and binding.get('thread_id') and not accepts)
            if status[1] == 'Ongoing' and (accepts or pending):
                text = text.replace('<!-- team-discussion -->', '<!-- team-discussion -->\n          ' + TEAM_NOTE, 1)
            if status[1] != 'Ongoing' or not (accepts or pending):
                text = re.sub(re.escape(BEGIN) + r'.*?' + re.escape(END) + r'\n?', '', text, flags=re.S)
                text = re.sub(r'^.*(?:project-discussion\.(?:css|js)|src="\./compute\.js").*\n', '', text, flags=re.M)
                record = bindings.get(page.stem, {})
                thread = record.get('thread_id')
                url = f'https://discord.com/channels/{GUILD}/{thread or FORUM}'
                panel_html = (f'<aside class="project-actions" aria-label="Project actions">\n'
                              f'        <a class="join-discussion" href="{url}" target="_blank" rel="noopener noreferrer">Join Discussion ↗</a>\n'
                              '      </aside>')
                page.write_text(text.replace(PANEL_SLOT, panel_html))
                continue
        slug = page.stem
        project = bindings.get(slug, {})
        title = html.escape(project.get('title') or html.unescape(re.search(r'<h1>(.*?)</h1>', text, re.S).group(1)))
        thread = project.get('thread_id')
        url = f'https://discord.com/channels/{GUILD}/{thread or FORUM}'
        ready = pending or bool(application_base and project.get('applications_open'))
        endpoint = html.escape(application_base if ready else '')
        discussion_note = 'Ask questions and share ideas in the project’s Discord thread.' if thread else 'Ask questions and share ideas in the community project forum on Discord.'
        anchor = (f'<a class="resource" href="{url}" data-project-discussion aria-haspopup="dialog" '
                  'aria-controls="project-discussion" target="_blank" rel="noopener noreferrer">'
                  '<svg aria-hidden="true"><use href="./icons.svg#icon-collab"/></svg>Collab</a>')
        if panel:
            actions = (
                '<button type="button" class="offer-collab" data-project-discussion aria-haspopup="dialog" aria-controls="project-discussion">Apply to join</button>\n'
                f'        <a class="join-discussion" href="{url}" target="_blank" rel="noopener noreferrer">Join Discussion ↗</a>'
            )
            text = text.replace(PANEL_SLOT, '<aside class="project-actions" aria-label="Project actions">\n        ' + actions + '\n      </aside>')
        else:
            text, count = re.subn(r'<(?:button|a)\b[^>]*>\s*<svg aria-hidden="true"><use href="\./icons.svg#icon-collab"/></svg>Collab</(?:button|a)>', anchor, text)
            if not count:
                text = re.sub(r'(<div class="resource-links">.*?)(</div>)', lambda m: m[1] + anchor + '\n      ' + m[2], text, count=1, flags=re.S)
        block = f'''{BEGIN}
  <dialog id="project-discussion" class="discussion-dialog" aria-labelledby="discussion-title" data-project="{slug}" data-application-api="{endpoint}">
    <header><div><h2 id="discussion-title">{title}</h2></div><button type="button" data-collab-close aria-label="Close collaboration dialog">✕</button></header>
    <div class="collab-tabs" role="tablist" aria-label="Collaboration options"><button type="button" role="tab" id="{slug}-discussion-tab" aria-controls="{slug}-discussion-panel" aria-selected="true" data-collab-tab="discussion">Discussion</button><button type="button" role="tab" id="{slug}-apply-tab" aria-controls="{slug}-apply-panel" aria-selected="false" tabindex="-1" data-collab-tab="apply">Apply to join</button></div>
    <section class="collab-discussion" role="tabpanel" id="{slug}-discussion-panel" aria-labelledby="{slug}-discussion-tab" data-collab-panel="discussion">
      <p>{discussion_note}</p>
      <a href="{url}" target="_blank" rel="noopener noreferrer">Join Discussion ↗</a>
    </section>
    <section class="collab-application" role="tabpanel" id="{slug}-apply-panel" aria-labelledby="{slug}-apply-tab" data-collab-panel="apply" hidden>
      <div class="collab-account"><div>
      <p data-application-message role="status">{'Connect Discord to apply.' if ready else 'Applications are not open yet.'}</p>
      </div>
      <button type="button" class="collab-login" data-application-login {'hidden' if not ready else ''}>Connect Discord</button>
      <a data-application-fallback target="_blank" rel="noopener noreferrer" hidden>Open separate form ↗</a>
      </div>
      <div data-member-check hidden>
        <a href="{invite}" target="_blank" rel="noopener noreferrer">Join Yulin on Discord ↗</a>
        <button type="button" data-member-retry>Check again</button>
      </div>
      <form data-application-form>
        <fieldset {'disabled' if not ready else ''}>
          <label for="{slug}-contribution">What would you like to contribute?</label>
          <textarea id="{slug}-contribution" name="contribution" placeholder="An experiment to reproduce, code to improve, or compute to share…" maxlength="800" required></textarea>
          <label for="{slug}-availability">Time or resources you can offer</label>
          <input id="{slug}-availability" name="availability" placeholder="For example, 4 hours a week" maxlength="160" required>
          <label for="{slug}-experience">Relevant experience or links (optional)</label>
          <textarea id="{slug}-experience" name="experience" placeholder="A short introduction or a link to your work" maxlength="800" rows="2"></textarea>
          <label class="collab-consent"><input type="checkbox" name="consent" value="yes" required> Share my answers privately with the project owner.</label>
          <button type="submit" class="collab-submit" disabled>Send application</button>
        </fieldset>
      </form>
      <section data-application-result hidden><p data-application-status></p><p data-application-question></p><form data-application-answer hidden><label for="{slug}-answer">Additional information</label><textarea id="{slug}-answer" name="answer" maxlength="1500" required></textarea><button class="collab-submit">Send response</button></form><a data-private-workspace hidden target="_blank" rel="noopener noreferrer">Open private workspace ↗</a><button type="button" data-application-refresh>Refresh status</button></section>
    </section>
  </dialog>
{END}'''
        text = re.sub(r'^.*src="\./compute\.js".*\n', '', text, flags=re.M)
        if pending:
            block = block.replace('<dialog id="project-discussion"', f'<dialog data-await-thread="{thread}" id="project-discussion"')
            text = text.replace('class="offer-collab"', 'class="offer-collab" data-await-team hidden')
            text = text.replace('class="team-note"', 'class="team-note" data-await-team hidden')
        page.write_text(assets(replace_block(text, block), '..'))
        if legacy_cards:
            dialog_id = 'project-discussion-' + slug
            card_anchor = anchor.replace('class="resource"', 'class="action"').replace('./icons.svg', './projects/icons.svg').replace('aria-controls="project-discussion"', f'aria-controls="{dialog_id}"')
            def update_card(match):
                card = match.group(0)
                if f'href="./projects/{slug}.html"' not in card:
                    return card
                card, count = re.subn(r'<(?:button|a)\b[^>]*>\s*<svg aria-hidden="true"><use href="\./projects/icons.svg#icon-collab"/></svg>Collab</(?:button|a)>', lambda _: card_anchor, card)
                if not count:
                    card = re.sub(r'(<div class="actions">.*?)(</div>)', lambda m: m[1] + card_anchor + '\n            ' + m[2], card, count=1, flags=re.S)
                return card
            home = re.sub(r'<article class="card">.*?</article>', update_card, home, flags=re.S)
            home_dialogs.append(block.replace(BEGIN, '').replace(END, '').replace('id="project-discussion"', f'id="{dialog_id}"').replace('discussion-title', 'discussion-title-' + slug))
    if legacy_cards:
        homepage.write_text(assets(replace_block(home, BEGIN + '\n' + '\n'.join(home_dialogs) + '\n' + END), '.'))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--site', type=Path, default=Path('site'))
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--check', action='store_true')
    mode.add_argument('--verify', action='store_true')
    mode.add_argument('--sync', action='store_true')
    parser.add_argument('--render', action='store_true')
    args = parser.parse_args()
    path = args.site / 'discord-projects.json'
    config = load_config(path)
    include_catalog(config, args.site)
    def save():
        temporary = path.with_suffix('.tmp')
        temporary.write_text(json.dumps(config, indent=2, ensure_ascii=False) + '\n')
        temporary.replace(path)
    if args.verify or args.sync:
        token = os.environ.get('DISCORD_BOT_TOKEN')
        if not token:
            raise ValueError('DISCORD_BOT_TOKEN is not configured')
        sync(config, Discord(token), create=args.sync, save=save)
    if args.sync:
        save()
    if args.render:
        render(config, args.site)
    print(f'PASS: {len(config["projects"])} project records; mode=' + ('sync' if args.sync else 'verify' if args.verify else 'offline'))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, RuntimeError, KeyError, OSError) as error:
        raise SystemExit(str(error)) from None
