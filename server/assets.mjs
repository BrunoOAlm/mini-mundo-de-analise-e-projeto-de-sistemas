// Arquivos do site via env.ASSETS; pedidos Range viram 206 (o Safari precisa disso para tocar vídeo).
export async function servirAsset(request, env) {
  const res = await env.ASSETS.fetch(request);
  const range = request.headers.get("Range");
  if (!range || res.status !== 200) return res;
  const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!m) return res;
  const size = Number(res.headers.get("Content-Length"));
  if (!Number.isSafeInteger(size) || size <= 0 || !res.body || (!m[1] && !m[2])) return res;
  const start = m[1] === "" ? Math.max(0, size - Number(m[2])) : Number(m[1]);
  const end = m[1] === "" || m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  if (isNaN(start) || start < 0 || start >= size || end < start) { await res.body.cancel(); return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size } }); }
  const h = new Headers(res.headers);
  h.set("Content-Range", "bytes " + start + "-" + end + "/" + size); h.set("Content-Length", String(end - start + 1)); h.set("Accept-Ranges", "bytes");
  const reader = res.body.getReader(); let pos = 0, terminou = false;
  const stream = new ReadableStream({ async pull(controller) {
    try { while (!terminou) {
      const x = await reader.read(); if (x.done) { terminou = true; controller.close(); return; }
      const antes = pos; pos += x.value.byteLength;
      if (pos <= start) continue;
      const parte = x.value.subarray(Math.max(0, start - antes), Math.min(x.value.byteLength, end + 1 - antes));
      if (parte.byteLength) controller.enqueue(parte);
      if (pos > end) { terminou = true; controller.close(); await reader.cancel(); } return;
    } } catch (e) { controller.error(e); await reader.cancel(e); }
  }, cancel(reason) { terminou = true; return reader.cancel(reason); } });
  return new Response(stream, { status: 206, headers: h });
}
