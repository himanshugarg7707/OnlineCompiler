export function openWebPreview(html) {
  const preview = window.open('about:blank', '_blank');
  if (!preview) throw new Error('Allow pop-ups for this site to open a preview.');
  preview.opener = null;
  const doc = preview.document;
  doc.title = 'Full Code preview';
  doc.body.style.margin = '0';
  const frame = doc.createElement('iframe');
  frame.title = 'Program output';
  frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-modals');
  frame.style.cssText = 'display:block;width:100vw;height:100vh;border:0';
  frame.srcdoc = html;
  doc.body.appendChild(frame);
}
