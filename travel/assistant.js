// Only the static, visible guide text goes to a draft, clipboard or device share sheet.
// A visitor might arrive with a private URL fragment. Never copy the current location.
const prompt = document.getElementById('assistantPrompt');
const message = prompt.innerText.trim();
const status = document.getElementById('promptStatus');
const copy = document.getElementById('copyPrompt');
const share = document.getElementById('sharePrompt');
const agentStatus = document.getElementById('agentStatus');
const privacy =
  'Draft links include the public message and may appear in browser history. Your Timeline JSON stays on your device.';

async function copyMessage() {
  try {
    await navigator.clipboard.writeText(message);
    status.textContent = 'Copied. Paste the message into your assistant.';
    return true;
  } catch {
    window.getSelection()?.selectAllChildren(prompt);
    status.textContent = 'Use Copy on the selected text, then paste it into your assistant.';
    return false;
  }
}
copy.hidden = false;
copy.onclick = () => {
  agentStatus.textContent = privacy;
  return copyMessage();
};

// Leave plain links for non-scripted browsers and modified clicks. Build the
// draft URL only on activation, so loading this guide never sends a prompt.
document.getElementById('agentHint').textContent =
  'Open a draft to review, or choose Copy & open and paste the message into a new chat.';
agentStatus.textContent = privacy;
let pending = false;
for (const link of document.querySelectorAll('.agentLinks a')) {
  const name = link.textContent;
  const draft = link.hasAttribute('data-draft');
  const action = document.createElement('small');
  action.textContent = draft ? 'Open draft' : 'Copy & open';
  link.setAttribute('aria-label', name);
  link.setAttribute('aria-description', action.textContent);
  link.append(action);
  link.addEventListener('click', async (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    if (pending) return;
    pending = true;
    try {
      // Keep a direct, user-activated link available if the browser blocks a new tab.
      const open = document.createElement('a');
      open.target = link.target;
      open.rel = link.rel;
      open.href = link.href;
      open.textContent = 'Open ' + name;
      if (draft) {
        const url = new URL(link.href);
        // ChatGPT's bare q parameter can submit immediately.
        if (url.hostname === 'chatgpt.com') url.searchParams.set('disable_auto_send', '1');
        url.searchParams.set('q', message);
        open.href = url.href;
        status.textContent = 'Only this public message is included. Your Timeline JSON stays on your device.';
        agentStatus.replaceChildren(
          open,
          '. If the draft is missing after sign-in, use Copy message and paste it.',
        );
        open.click();
        return;
      }
      const copied = await copyMessage();
      agentStatus.replaceChildren(
        copied ? 'Message copied. ' : 'Copy the selected message manually. ',
        open,
        ' and paste it into a chat.',
      );
      if (copied) open.click();
      else prompt.scrollIntoView({ block: 'nearest' });
    } finally {
      pending = false;
    }
  });
}

const payload = { text: message };
if (navigator.share && (!navigator.canShare || navigator.canShare(payload))) {
  share.hidden = false;
  share.onclick = async () => {
    agentStatus.textContent = privacy;
    status.textContent = 'Only the message above is included.';
    try {
      await navigator.share(payload);
    } catch (error) {
      if (error.name !== 'AbortError')
        status.textContent = 'Sharing is unavailable. Copy the message and paste it into your assistant.';
    }
  };
}
