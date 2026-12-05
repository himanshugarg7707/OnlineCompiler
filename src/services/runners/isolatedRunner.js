// The sandbox frame creates the worker so that it inherits an opaque origin.
// Only the transferred port can relay program results back to the IDE.
const frameDocument = `<!doctype html><script>
addEventListener('message', function initialize(event) {
  if (event.source !== parent || !event.ports[0]) return;
  removeEventListener('message', initialize);
  const port = event.ports[0];
  try {
    const url = URL.createObjectURL(new Blob([event.data], {type: 'text/javascript'}));
    const worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = ({ data }) => port.postMessage(data);
    worker.onerror = () => port.postMessage({success:false, error:'The program worker stopped.', statusCode:1});
    port.onmessage = ({ data }) => worker.postMessage(data);
  } catch {
    port.postMessage({success:false, error:'Could not start the isolated program worker.', statusCode:1});
  }
});
</script>`;

export function createIsolatedRunner(source, timeout) {
  let frame, port, active;
  let queue = Promise.resolve();
  let generation = 0;

  function reset(message = 'Runtime restarted.') {
    generation++;
    frame?.remove();
    frame = null;
    port?.close();
    port = null;
    active?.({ success: false, error: message, output: '', statusCode: 1 });
  }

  function execute(args) {
    return new Promise((resolve) => {
      const timer = setTimeout(() => reset('Program execution timed out.'), timeout);
      active = (result) => {
        clearTimeout(timer);
        active = null;
        resolve(result);
      };
      if (!frame) {
        const channel = new MessageChannel();
        port = channel.port1;
        port.onmessage = ({ data }) => {
          if (typeof data?.success === 'boolean') active?.(data);
        };
        frame = document.createElement('iframe');
        frame.hidden = true;
        frame.setAttribute('sandbox', 'allow-scripts');
        frame.onload = () => frame?.contentWindow?.postMessage(source, '*', [channel.port2]);
        frame.srcdoc = frameDocument;
        document.body.appendChild(frame);
      }
      port.postMessage(args);
    });
  }

  return {
    reset,
    run(args) {
      const version = generation;
      const job = queue.then(() => version === generation ? execute(args) :
        { success: false, output: '', error: 'Runtime restarted.', statusCode: 1 });
      queue = job.catch(() => {});
      return job;
    },
  };
}
