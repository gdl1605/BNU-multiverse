const $ = id => document.getElementById(id);

async function unpack(content, type) {
  const compressed = atob(content);
  const bytes = new Uint8Array(compressed.length);
  for (let i = 0; i < compressed.length; i++) bytes[i] = compressed.charCodeAt(i);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const blob = await new Response(stream, { headers: { 'Content-Type': type } }).blob();
  return URL.createObjectURL(blob);
}

async function fetchPlayer(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw Error('游戏程序加载失败 HTTP ' + res.status);
  const reader = res.body.getReader();
  const buffers = [];
  const size = Number(res.headers.get('Content-Length')) || 0;
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffers.push(value);
    bytes += value.byteLength;
    onProgress(bytes, size);
  }
  const bundle = URL.createObjectURL(new Blob(buffers, { type: 'text/javascript' }));
  try {
    return await import(bundle);
  } finally {
    URL.revokeObjectURL(bundle);
  }
}

export async function midnightPlayer(midnight) {
  document.title = '午夜之前 · BNU 海淀校园';
  const root = $('midnight');
  const canvas = $('midnight-canvas');
  const boot = window.midnightBoot;
  root.hidden = false;

  try {
    window.__bnuConfig = {
      manifest: {
        ...midnight.manifest,
        chunks: midnight.manifest.chunks.map(chunk => ({
          ...chunk,
          file: new URL(chunk.file, document.baseURI).href
        }))
      },
      onlineEnabled: false
    };

    const player = await fetchPlayer(midnight.player, (bytes, total) => {
      // The stream may be decoded by the browser before it reaches the reader.
      const fraction = total ? Math.min(1, bytes / total) : bytes / (bytes + 8000000);
      boot.update(.36 * fraction, '加载游戏');
    });

    boot.update(.38, '准备资源');
    const [codeUrl, frameworkUrl, dataUrl] = await Promise.all([
      unpack(player.code, 'application/wasm'),
      unpack(player.framework, 'application/javascript'),
      unpack(player.data, 'application/octet-stream')
    ]);

    canvas.tabIndex = 0;
    await player.createUnityInstance(canvas, {
      codeUrl,
      frameworkUrl,
      dataUrl,
      companyName: 'BNU',
      productName: 'Midnight',
      productVersion: '1.0',
      matchWebGLToCanvasSize: true,
      devicePixelRatio: Math.min(devicePixelRatio || 1, 1.5)
    }, fraction => {
      boot.update(.4 + .1 * fraction, '启动游戏');
    });

    canvas.focus();
    for (const u of [codeUrl, frameworkUrl, dataUrl]) URL.revokeObjectURL(u);
  } catch (e) {
    boot.failed(e);
  }
}
