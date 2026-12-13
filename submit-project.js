const submitLink = document.querySelector('.submit-project');
const guide = document.createElement('dialog');
guide.id = 'submission-guide';
guide.setAttribute('aria-labelledby', 'guide-title');
guide.innerHTML = `
  <form method="dialog"><button class="dismiss" aria-label="Close submission guide">×</button></form>
  <h2 id="guide-title">Submit your project</h2>
  <ol>
    <li><b>Copy the prompt</b> and paste it into your coding agent.</li>
    <li><b>Point it to your work.</b> Start with a repo, a paper or a few experiment notes.</li>
    <li><b>Review the draft.</b> Choose which steps and figures to share. Nothing is published until a maintainer merges your submission.</li>
  </ol>
  <div class="team-options">
    <label>Project status
      <select id="draft-status"><option value="">Choose in draft</option><option>Ongoing</option><option>Published</option></select>
    </label>
    <label hidden id="team-option"><input type="checkbox" id="request-team"> Request a private team channel</label>
    <div hidden id="team-fields">
      <label>Project slug <input id="project-slug" placeholder="e.g. attention-study" maxlength="40" pattern="[a-z0-9]+(-[a-z0-9]+)*" required></label>
      <button type="button" id="connect-owner">Verify owner with Discord ↗</button>
      <p id="owner-state" role="status"></p>
      <details hidden id="owner-fallback"><summary>Have a reference already?</summary>
        <label>Public reference <input id="owner-reference" maxlength="32" autocomplete="off"></label>
      </details>
    </div>
    <small id="team-description">Every approved project gets a public Discord discussion. Ongoing projects can also request a private team.</small>
  </div>
  <button type="button" class="copy-prompt" aria-live="polite">Copy starter prompt</button>`;
document.body.append(guide);
const copyButton = guide.querySelector('.copy-prompt');
const ownerOrigin='https://yulin-collab.yql6113.workers.dev';
const statusField=guide.querySelector('#draft-status');
const requestTeam=guide.querySelector('#request-team');
const slugField=guide.querySelector('#project-slug');
const ownerMessage=guide.querySelector('#owner-state');
let ownerPopup=null, reference='';
function resetOwner() {
  const ongoing=statusField.value==='Ongoing';
  if(!ongoing)requestTeam.checked=false;
  ownerPopup=null;
  reference='';
  ownerMessage.textContent='';
  guide.querySelector('#owner-reference').value='';
  guide.querySelector('#owner-fallback').hidden=!slugField.validity.valid;
  guide.querySelector('#team-option').hidden=!ongoing;
  guide.querySelector('#team-fields').hidden=!requestTeam.checked;
  guide.querySelector('#team-description').textContent=requestTeam.checked
    ?'The owner verifies their account and reviews applications by DM. Only a public reference goes in the draft.'
    :statusField.value?'After review, the bot creates a public discussion only.':'Every approved project gets a public Discord discussion. Ongoing projects can also request a private team.';
  copyButton.disabled=requestTeam.checked;
  copyButton.textContent='Copy starter prompt';
}
statusField.onchange=requestTeam.onchange=slugField.oninput=resetOwner;
guide.querySelector('#connect-owner').onclick=()=>{
  if(!requestTeam.checked || !slugField.reportValidity())return;
  resetOwner();
  ownerPopup=window.open(ownerOrigin+'/owner/'+encodeURIComponent(slugField.value),'_blank','popup,width=620,height=760');
  ownerMessage.textContent=ownerPopup?'Confirm in the new window. If it disconnects, paste the reference below.':'Allow pop-ups for this page and try again.';
};
guide.querySelector('#owner-reference').oninput=event=>{
  const value=event.target.value.trim();
  reference=/^[a-f0-9]{32}$/.test(value)?value:'';
  copyButton.disabled=!reference;
  ownerMessage.textContent=reference?'Reference added. The service checks the owner and slug after publication.':'Use the 32-character reference from the confirmation window.';
};
window.addEventListener('message', event=>{
  if(!ownerPopup || event.source!==ownerPopup || event.origin!==ownerOrigin ||
     event.data?.type!=='yulin-owner' || event.data.slug!==slugField.value ||
     !/^[0-9a-f]{32}$/.test(event.data.ref) || !requestTeam.checked)return;
  reference=event.data.ref;
  guide.querySelector('#owner-fallback').hidden=true;
  ownerPopup=null;
  ownerMessage.textContent='Verified. The prompt includes your project reference.';
  copyButton.disabled=false;
});
const basePrompt = `Use the Yulin submission skill at ${submitLink.href} to draft a project card and an expandable research timeline from the materials I provide. Use my wording and concrete comparisons. Keep the author order. Do not invent motivation or results. Let me select the public steps and figures before preparing any public files. Omit unpublished details entirely. Prepare project.json locally. Only open a draft pull request when I ask.`;
submitLink.addEventListener('click', event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !guide.showModal) return;
  event.preventDefault();
  copyButton.textContent = 'Copy starter prompt';
  guide.showModal();
});
guide.addEventListener('close', () => submitLink.focus());
guide.addEventListener('click', event => {
  if (event.target !== guide) return;
  const box = guide.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) guide.close();
});
copyButton.addEventListener('click', async () => {
  if(requestTeam.checked && !reference)return;
  const starterPrompt=basePrompt+(requestTeam.checked?
    ` For this new Ongoing submission use slug ${slugField.value}, handoff true and owner_ref "${reference}". Never include Discord IDs or credentials.`:
    statusField.value?` Use status ${statusField.value} and public discussion only. Omit handoff and owner_ref.`:'');
  try {
    await navigator.clipboard.writeText(starterPrompt);
    copyButton.textContent = 'Copied';
  } catch {
    let copied = false;
    const copyPrompt = event => {
      if (!event.clipboardData) return;
      event.clipboardData.setData('text/plain', starterPrompt);
      event.preventDefault();
      copied = true;
    };
    document.addEventListener('copy', copyPrompt);
    try {
      document.execCommand('copy');
    } finally {
      document.removeEventListener('copy', copyPrompt);
      copyButton.textContent = copied ? 'Copied' : 'Couldn’t copy. Try again';
    }
  }
});
