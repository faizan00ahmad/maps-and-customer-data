// Paste-able Google Maps extractor (run in the page after navigating to /maps/search/<query>).
// Waits up to 15s for either a place panel (h1) or a results feed, then returns a compact summary.
await (async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 30; i++) {
    const main = document.querySelector('div[role="main"]');
    const feed = document.querySelector('div[role="feed"]');
    if (feed && feed.innerText.trim().length > 20) {
      return { kind: 'list', items: [...feed.querySelectorAll('div.Nv2PK')].slice(0, 6)
        .map(e => e.innerText.replace(/\n+/g, ' | ').replace(/Directions|Website/g, '').slice(0, 170)) };
    }
    if (main && main.querySelector('h1') && main.innerText.length > 80) {
      const q = s => main.querySelector(s);
      return { kind: 'place', name: q('h1')?.innerText,
        category: q('button[jsaction*="category"]')?.innerText,
        address: q('button[data-item-id="address"]')?.innerText?.replace(/\n/g, ' '),
        phone: q('button[data-item-id^="phone"]')?.innerText?.replace(/\n/g, ' '),
        website: q('a[data-item-id="authority"]')?.href,
        url: location.href.split('/data=')[0] };
    }
    if (/can't find|No results/i.test(document.body.innerText)) return { kind: 'none' };
    await sleep(500);
  }
  return { kind: 'timeout', title: document.title };
})();
