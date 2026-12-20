export function highlight(element) {
  const clear = () => element.classList.remove('is-changed');
  element.classList.add('is-changed');
  element.addEventListener('animationend', clear, { once: true });
  element.addEventListener('animationcancel', clear, { once: true });
}
