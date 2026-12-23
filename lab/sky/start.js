// Starts the page in the language of its visitor (theme.js has picked it). The words of the page itself stand in its HTML in English;
// here they are exchanged, then the script that is named in data-run begins.
const html = document.documentElement, then = document.querySelector('script[data-run]').dataset.run;
async function speak() {
  if (html.lang !== 'en') { try { globalThis.book = (await import(`./tongues/${html.lang}.js`)).default; } catch { html.lang = 'en'; } } // it can't be loaded: then in English
  if (html.lang !== 'en') {
    const { tr, lang } = await import('./tongue.js'), some = /[a-z]{2}/i, walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), texts = []; while (walk.nextNode()) texts.push(walk.currentNode);
    for (const t of texts) { const x = t.data.trim(); if (some.test(x) && !/^(SCRIPT|NOSCRIPT|OPTION)$/.test(t.parentNode.nodeName)) t.data = t.data.replace(x, () => tr(x)); }
    for (const k of ['aria-label', 'placeholder']) for (const e of document.querySelectorAll(`[${k}]`)) e.setAttribute(k, tr(e.getAttribute(k)));
    for (const a of document.querySelectorAll('a[href$=".html"]')) a.setAttribute('href', a.getAttribute('href').replace(/[a-z]+\.html$/, `${lang}/$&`));
    if (then !== 'app.js') document.title = tr(document.title);
  }
  html.classList.remove('wait'); await import('./' + then);
}
speak();
