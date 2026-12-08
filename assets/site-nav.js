/* ==========================================================================
   ゆゆくりっど 共通ヘッダー：スマホ用メニュー開閉
   - [data-nav-toggle] ボタンと aria-controls 先の .site-nav を連動させる
   - リンククリック・Escキー・外側クリック・PC幅復帰で閉じる
   ========================================================================== */
(() => {
  const DESKTOP_QUERY = '(min-width: 861px)';

  document.querySelectorAll('[data-nav-toggle]').forEach((toggle) => {
    const navId = toggle.getAttribute('aria-controls');
    const nav = (navId && document.getElementById(navId)) || toggle.parentElement.querySelector('.site-nav');
    if (!nav) return;

    const isOpen = () => toggle.getAttribute('aria-expanded') === 'true';
    const label = toggle.querySelector('.nav-toggle-text');

    const setOpen = (open) => {
      toggle.setAttribute('aria-expanded', String(open));
      nav.classList.toggle('is-open', open);
      if (label) label.textContent = open ? '閉じる' : 'メニュー';
    };

    toggle.addEventListener('click', () => setOpen(!isOpen()));

    nav.addEventListener('click', (event) => {
      if (event.target.closest('a')) setOpen(false);
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && isOpen()) {
        setOpen(false);
        toggle.focus();
      }
    });

    document.addEventListener('click', (event) => {
      if (!isOpen()) return;
      if (nav.contains(event.target) || toggle.contains(event.target)) return;
      setOpen(false);
    });

    const desktop = window.matchMedia(DESKTOP_QUERY);
    const onChange = (event) => {
      if (event.matches) setOpen(false);
    };
    if (typeof desktop.addEventListener === 'function') {
      desktop.addEventListener('change', onChange);
    } else if (typeof desktop.addListener === 'function') {
      desktop.addListener(onChange);
    }
  });
})();
