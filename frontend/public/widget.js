(() => {
  const script = document.currentScript;
  if (!script?.src) return;
  const frame = document.createElement('iframe');
  frame.src = new URL('/embed', script.src).href;
  frame.title = 'TokenWise LLM cost calculator';
  frame.loading = 'lazy';
  frame.referrerPolicy = 'no-referrer';
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
  frame.style.cssText = 'border:0;width:100%;height:600px;display:block;';
  script.after(frame);
})();
