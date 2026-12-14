(() => {
  const $ = (id) => document.getElementById(id);
  const form = $('form'), send = $('send'), result = $('result');
  const ISSUES = 'https://github.com/galahad-arpit03/PunchIn/issues';

  function fail(text) {
    const link = document.createElement('a');
    link.href = ISSUES;
    link.textContent = 'report it on GitHub';
    result.replaceChildren(`${text} You can also `, link, '. Anything posted there is public.');
    result.hidden = false;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (send.disabled) return;
    result.hidden = true;
    const data = Object.fromEntries(new FormData(form));
    if (!data.access_key) return fail('This form isn’t connected yet, so your message wasn’t sent.');
    data.subject = `PunchIn: ${data.topic}`;

    send.disabled = true;
    send.textContent = 'Sending…';
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
      });
      const answer = await response.json().catch(() => ({}));
      if (response.ok && answer.success) {
        form.hidden = true;
        $('sent').hidden = false;
        $('sent').focus();
      } else if (response.status === 429) {
        fail('Too many messages just now. Wait a few minutes and try again.');
      } else {
        fail('Your message wasn’t sent. Please try again.');
      }
    } catch {
      fail('Your message wasn’t sent. Check your internet and try again.');
    }
    send.disabled = false;
    send.textContent = 'Send message';
  });
})();
