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
  <button type="button" class="copy-prompt" aria-live="polite">Copy starter prompt</button>`;
document.body.append(guide);
const copyButton = guide.querySelector('.copy-prompt');
const starterPrompt = `Use the Yulin submission skill at ${submitLink.href} to draft a project card and an expandable research timeline from the materials I provide. Use my wording and concrete comparisons. Keep the author order. Do not invent motivation or results. Let me select the public steps and figures before preparing any public files. Omit unpublished details entirely. Prepare project.json locally. Only open a draft pull request when I ask.`;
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
