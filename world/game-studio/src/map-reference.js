export function mountMapReference(doc) {
  const search = doc.querySelector('#us-map-reference input[name="query"]');
  const create = doc.querySelector('[data-new-map-blueprint]');
  const dialog = doc.querySelector('#level-dialog');
  const level = doc.querySelector('#level-form');
  if (!search || !create || !dialog || !level) return;
  create.addEventListener('click', () => {
    const location = search.value.trim();
    if (!location) {
      search.setCustomValidity('Enter a U.S. place name first.');
      search.reportValidity();
      search.setCustomValidity('');
      return;
    }
    if (dialog.open) return;
    level.elements.namedItem('location').value = location.slice(0, 100);
    dialog.showModal();
  });
}
if (typeof document !== 'undefined') mountMapReference(document);
