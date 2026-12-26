(() => {
  document.addEventListener('click', (event) => {
    const link = event.target.closest('.next-step a[data-analytics]');
    if (!link || typeof window.gtag !== 'function') return;
    const section = link.closest('.next-step');
    window.gtag('event', link.hostname === window.location.hostname ? 'next_step_click_internal' : 'next_step_click_outbound', {
      destination: link.dataset.analytics,
      cta_location: link.dataset.ctaLocation || 'column_next_step',
      theme: section ? section.dataset.theme : 'unknown',
      link_url: link.href,
      link_text: link.textContent.trim().replace(/\s+/g, ' ').slice(0, 100)
    });
  });
})();
