const BACKEND = "https://hyperbike-netplay.jgmath2000.workers.dev";

export async function onRequest({ request }) {
  const url = new URL(request.url);
  return fetch(`${BACKEND}${url.pathname}${url.search}`, request);
}
