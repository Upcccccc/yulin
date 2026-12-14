import {animateChange} from './motion.js';
const $ = (selector) => document.querySelector(selector);
const modal = $('#modal');
let data, selected, lastFocus;
const fmt = new Intl.NumberFormat('en-US');
const text = (selector, value) => { $(selector).textContent = value; };
function notify(message) { text('#toast', message); clearTimeout(notify.timer); notify.timer = setTimeout(() => text('#toast', ''), 5000); }
function showDialog(title, content) {
  lastFocus = document.activeElement;
  text('#modal-title', title);
  $('#modal-body').replaceChildren();
  if (typeof content === 'string') { const p = document.createElement('p'); p.textContent = content; $('#modal-body').append(p); }
  else $('#modal-body').append(content);
  modal.showModal();
}
$('#close-modal').addEventListener('click', () => modal.close());
modal.addEventListener('close', () => lastFocus?.focus());
modal.addEventListener('click', event => { if (event.target === modal) { const box = modal.getBoundingClientRect(); if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) modal.close(); } });
document.querySelectorAll('.discord').forEach(button => button.addEventListener('click', () => {
  if (data?.discordInvite && /^https:\/\/(discord\.gg|discord\.com)\//.test(data.discordInvite)) location.assign(data.discordInvite);
  else showDialog('Discord is not connected yet', 'This is a design preview. Once the team provides its server invite, this button will open the community. No Discord account has been connected and no message has been sent.');
}));
function proposal(kind = 'workstream') {
  const content = document.createElement('div');
  const intro = document.createElement('p'); intro.textContent = 'Start with one question, the closest existing work, one experiment that could answer it, and what help you need. Maintainers review submissions before they appear on the website.';
  const links = document.createElement('div'); links.className = 'actions';
  for (const [label, href] of [['Prepare with the Skill', './contribute.html'], ['Propose on GitHub', 'https://github.com/Upcccccc/yulin/issues/new?title=%5BWorkstream%5D%20'], ['Discuss on Discord', 'https://discord.gg/5Fk3XsjWY']]) { const a = document.createElement('a'); a.textContent = label; a.href = href; a.className = 'text-link'; links.append(a); }
  content.append(intro, links); showDialog('Propose a workstream', content);
}
$('#evaluation')?.addEventListener('click', () => proposal('evaluation'));
$('#offer')?.addEventListener('click', () => {
  const wrapper = document.createElement('div');
  wrapper.innerHTML = `<p>Describe what you can offer. This form prepares a note on your device; it does not submit or store it.</p><form id="offer-form"><label for="hardware">GPU model, count and memory</label><input id="hardware" name="hardware" autocomplete="off" required maxlength="180" placeholder="e.g. 2 GPUs, 80 GB each…"><label for="availability">Available time</label><input id="availability" name="availability" autocomplete="off" required maxlength="180" placeholder="e.g. one weekend, uninterrupted…"><label for="conditions">How you would like to help</label><textarea id="conditions" name="conditions" maxlength="500" placeholder="Run a reproduction yourself, offer a temporary account, or provide cloud credits…"></textarea><button class="button primary" type="submit">Prepare offer text</button></form><div id="offer-output" aria-live="polite"></div>`;
  showDialog('Offer compute for an experiment', wrapper);
  $('#offer-form').addEventListener('submit', event => {
    event.preventDefault(); const hardware = $('#hardware').value.trim(), availability = $('#availability').value.trim();
    if (!hardware || !availability) { notify('Please describe the hardware and available time.'); return; }
    const brief = `Compute offer\nHardware: ${hardware}\nAvailable time: ${availability}\nHow I can help: ${$('#conditions').value.trim() || 'Please discuss with me.'}\n\nPlease share the experiment ID, verified code commit, resource cap and expected outputs. No credentials are included in this note.`;
    const pre = document.createElement('pre'); pre.textContent = brief;
    const copy = document.createElement('button'); copy.type = 'button'; copy.className = 'button outline'; copy.textContent = 'Copy offer text';
    copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(brief); copy.textContent = 'Copied'; setTimeout(()=>copy.textContent = 'Copy offer text',2000); notify('Copied. Ready to share in Discord.'); } catch { notify('Clipboard access unavailable. Select and copy the text above.'); } });
    const note = document.createElement('p'); note.className = 'small'; note.textContent = 'Prepared locally. Not sent. Closing this dialog discards the note.';
    $('#offer-output').replaceChildren(pre, copy, note);
  });
});

fetch('./experiments.json').then(r => r.json()).then(result => data = result).catch(() => {});
let filter = new URLSearchParams(location.search).get('topic') || 'all';
if (!['all','looping','attention'].includes(filter)) filter='all';
const search = $('#work-search');
if(search) search.value = new URLSearchParams(location.search).get('q') || '';
function filterCards(sync=true){
 if (!search) return;
 const q=search.value.toLowerCase().trim(); let count=0;
 document.querySelectorAll('.work-card').forEach(card=>{const match=(filter==='all'||card.dataset.topic===filter)&&((card.dataset.search||'')+' '+card.textContent.toLowerCase()).includes(q);card.hidden=!match;if(match)count++;});
 text('#result-count',`${count} workstream${count===1?'':'s'}`);$('#directory-empty').hidden=count>0;
 document.querySelectorAll('[data-filter]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.filter===filter)));
 if(sync){document.querySelectorAll('.work-card:not([hidden])').forEach(card=>animateChange(card,4));const u=new URL(location.href);if(q)u.searchParams.set('q',q);else u.searchParams.delete('q');if(filter!=='all')u.searchParams.set('topic',filter);else u.searchParams.delete('topic');history.replaceState(null,'',u);}
}
document.querySelectorAll('[data-filter]').forEach(b=>b.addEventListener('click',()=>{filter=b.dataset.filter;filterCards();}));
search?.addEventListener('input',()=>filterCards());filterCards(false);
