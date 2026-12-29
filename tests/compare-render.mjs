// Warm fragment round trips over loopback, including the client and body read.
const ports = process.argv.slice(2);
if (ports.length !== 2) throw new Error("Pass the HTMX and component server ports");
for (const route of ["/search?q=redis", "/search?page=2", "/authors?sort=az", "/package/redis?version=v0.0.24", "/projects"]) {
  const samples = new Map(ports.map(port => [port, []]));
  for (let i = 0; i < 56; i++) {
    for (const port of i % 2 ? [...ports].reverse() : ports) {
      const start = performance.now();
      const response = await fetch(`http://127.0.0.1:${port}${route}`, {headers: {"HX-Request": "true"}});
      if (!response.ok) throw new Error(`${response.status} on ${response.url}`);
      await response.arrayBuffer();
      if (i >= 5) samples.get(port).push(performance.now() - start);
    }
  }
  for (const [port, values] of samples) {
    values.sort((a, b) => a - b);
    console.log(route, port, "median", values[25].toFixed(2), "p95", values[48].toFixed(2), "ms");
  }
}
