// A copied iframe URL opened without WoodBlock needs the standalone header
// and normal links. Remove only the host flags before loading the kit.
if (window.parent === window) {
  const url = new URL(location.href);
  if (url.searchParams.get('embed') === 'woodblock') {
    url.searchParams.delete('embed');
    url.searchParams.delete('layout');
    history.replaceState(history.state, '', url);
  }
}
