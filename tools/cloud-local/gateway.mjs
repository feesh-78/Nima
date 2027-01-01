/* Petite passerelle de test : imite l'adresse d'un projet Supabase
   (https://xxxx.supabase.co/rest/v1/...) devant un PostgREST local.
   Comme Supabase, elle refuse les requêtes sans clé « apikey ».
   Usage : node gateway.mjs <port d'écoute> <port PostgREST> */
import http from "node:http";

const [listenPort, targetPort] = process.argv.slice(2).map(Number);

http.createServer((req, res) => {
  const cors = {
    "Access-Control-Allow-Origin": req.headers.origin || "*",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": req.headers["access-control-request-headers"] || "*",
  };
  if (req.method === "OPTIONS") return res.writeHead(204, cors).end();
  if (!req.url.startsWith("/rest/v1/")) return res.writeHead(404, cors).end("{}");
  if (!req.headers.apikey) {
    return res.writeHead(401, { ...cors, "Content-Type": "application/json" }).end('{"message":"No API key found in request"}');
  }
  const headers = { ...req.headers, host: `127.0.0.1:${targetPort}` };
  delete headers.apikey;
  delete headers.origin;
  const upstream = http.request(
    { host: "127.0.0.1", port: targetPort, method: req.method, path: req.url.slice("/rest/v1".length), headers },
    (up) => {
      res.writeHead(up.statusCode, { ...up.headers, ...cors });
      up.pipe(res);
    },
  );
  upstream.on("error", () => res.writeHead(502, cors).end("{}"));
  req.pipe(upstream);
}).listen(listenPort, "127.0.0.1", () => console.log(`passerelle de test sur http://127.0.0.1:${listenPort}`));
