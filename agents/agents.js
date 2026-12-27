{
  const page = document.querySelector('main.wb-page')
  const copy = async (button, text) => {
    const label = button.dataset.label ??= button.textContent
    try { await navigator.clipboard.writeText(text); button.textContent = 'Copied' }
    catch {
      // Some browsers block the clipboard inside a frame.
      const box = document.createElement('textarea')
      box.value = text
      document.body.append(box)
      box.select()
      button.textContent = document.execCommand('copy') ? 'Copied' : 'Select and copy'
      box.remove()
      button.focus()
    }
    setTimeout(() => { button.textContent = label }, 1800)
  }
  page.addEventListener('click', e => {
    const button = e.target.closest('button')
    if (!button) return
    if (button.dataset.copy) copy(button, page.querySelector(button.dataset.copy).textContent)
    else if (button.closest('.asks')) copy(button, button.closest('tr').querySelector('th').textContent)
    else if (button.closest('#apps')) {
      for (const b of button.parentElement.children) b.setAttribute('aria-pressed', b === button)
      for (const panel of page.querySelectorAll('[data-app]')) panel.hidden = panel.dataset.app !== button.value
    }
  })
}
