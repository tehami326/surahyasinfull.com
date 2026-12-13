// Native popover menus ([data-anchored-menu]) live in the top layer, so they
// are never clipped. Place each one under the button that opened it (clamped
// to the screen), and close it when the page scrolls away from the button.
document.querySelectorAll<HTMLElement>('[data-anchored-menu]').forEach((menu) => {
  menu.addEventListener('beforetoggle', (e) => {
    if ((e as ToggleEvent).newState !== 'open') return;
    const btn = document.querySelector<HTMLElement>(`[popovertarget="${menu.id}"]`);
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    menu.style.position = 'fixed';
    menu.style.top = `${Math.round(r.bottom + 6)}px`;
    const width = Math.max(menu.offsetWidth || 224, 224);
    menu.style.left = `${Math.round(Math.min(Math.max(8, r.left), innerWidth - width - 8))}px`;
  });
});
addEventListener(
  'scroll',
  () => document.querySelectorAll<HTMLElement>('[data-anchored-menu]:popover-open').forEach((m) => m.hidePopover()),
  { passive: true },
);
