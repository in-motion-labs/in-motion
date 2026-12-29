export function initDialogs() {
  for (const dialog of document.querySelectorAll('dialog')) {
    const close = document.createElement('button');
    close.className = 'close';
    close.setAttribute('aria-label', 'Close');
    close.innerHTML = '<svg><use href="#close"/></svg>';
    close.onclick = () => dialog.close();
    dialog.append(close);
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) {
        const r = dialog.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
          dialog.close();
      }
    });
  }
  for (const button of document.querySelectorAll('[data-dialog]')) {
    button.hidden = false;
    button.onclick = () => document.getElementById(button.dataset.dialog).showModal();
  }
}
