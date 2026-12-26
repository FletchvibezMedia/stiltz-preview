(() => {
  const initialize = () => {
    const forms = document.querySelectorAll('form[data-consultation-form]');
    if (!forms.length) return;
    let apiReady;
    const ready = new Promise(resolve => { apiReady = resolve; });
    if (window.turnstile) apiReady();
    else {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.onload = () => apiReady();
      document.head.appendChild(script);
    }
    forms.forEach(form => {
      if (form.dataset.deliveryReady) return;
      form.dataset.deliveryReady = 'direct';
      const button = form.querySelector('button[type="submit"]');
      const status = form.querySelector('.consultation-form-status');
      const challenge = form.querySelector('[data-consultation-turnstile]');
      const idleLabel = button.innerHTML;
      let sending = false, widget;
      const showError = message => {
        status.setAttribute('role', 'alert'); status.dataset.state = 'error';
        status.textContent = message; status.hidden = false;
      };
      ready.then(() => {
        try {
          widget = window.turnstile.render(challenge, {
            sitekey: challenge.dataset.sitekey, action: 'consultation',
            theme: 'light', size: challenge.clientWidth < 300 ? 'compact' : 'flexible',
            appearance: 'interaction-only',
            'error-callback': () => showError('The security check could not load. Please try again or call 877-361-3381.'),
            'expired-callback': () => window.turnstile.reset(widget)
          });
        } catch { showError('The security check could not load. Please refresh this page or call 877-361-3381.'); }
      });
      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (sending || !form.reportValidity()) return;
        const payload = Object.fromEntries(new FormData(form));
        if (!payload['cf-turnstile-response']) {
          showError('Please wait for the security check or complete it below, then click Submit again. Your details are still here.');
          status.focus({preventScroll: true}); return;
        }
        sending = true; button.disabled = true; button.setAttribute('aria-busy', 'true');
        button.textContent = 'Sending…'; status.hidden = true; status.removeAttribute('data-state');
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 20000);
        try {
          payload.sourcePage = location.pathname;
          const response = await fetch(new URL('/api/consultation', location.origin), {
            method: 'POST', headers: {'Content-Type': 'application/json', Accept: 'application/json'},
            body: JSON.stringify(payload), signal: controller.signal, credentials: 'same-origin'
          });
          const result = await response.json().catch(() => null);
          if (!response.ok || result?.ok !== true) throw new Error('Delivery not confirmed');
          // Count only a server-accepted request; never include customer details.
          if (['stiltzofflorida.com','www.stiltzofflorida.com'].includes(location.hostname) && typeof window.gtag === 'function') {
            window.gtag('event','generate_lead',{send_to:'G-Q469LDTQQQ',form_id:'consultation',page_path:location.pathname});
          }
          form.reset(); status.setAttribute('role', 'status'); status.dataset.state = 'success';
          status.textContent = 'Thank you — your request has been sent. Our Stiltz of Florida team will contact you soon.';
        } catch {
          showError('Your request could not be sent. Your details are still here so you can try again, or call 877-361-3381.');
        } finally {
          clearTimeout(timer); sending = false; button.disabled = false; button.removeAttribute('aria-busy');
          button.innerHTML = idleLabel; status.hidden = false;
          if (widget !== undefined) window.turnstile.reset(widget);
          status.focus({preventScroll: true});
        }
      });
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize);
  else initialize();
})();
