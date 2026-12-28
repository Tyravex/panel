// Disposable acceptance fixture: TLS is verified against its generated CA by the real Agent.
const fs = require("node:fs");
const http = require("node:http");
const https = require("node:https");
const net = require("node:net");
const path = require("node:path");
const directory = __dirname;
const server = https.createServer(
  {
    key: fs.readFileSync(path.join(directory, "key.pem")),
    cert: fs.readFileSync(path.join(directory, "ca.pem")),
    minVersion: "TLSv1.2",
  },
  (request, response) => {
    const upstream = http.request(
      {
        host: "127.0.0.1",
        port: 3000,
        path: request.url,
        method: request.method,
        headers: { ...request.headers, "x-forwarded-proto": "https" },
      },
      (incoming) => {
        // Record transport outcomes only: never headers, query strings, bodies or credentials.
        fs.appendFileSync(
          path.join(directory, "http-status.jsonl"),
          JSON.stringify({
            method: request.method,
            path: new URL(request.url, "https://localhost").pathname,
            status: incoming.statusCode,
          }) + "\n",
          { mode: 0o600 },
        );
        response.writeHead(incoming.statusCode, incoming.headers);
        incoming.pipe(response);
      },
    );
    upstream.on("error", () => {
      if (!response.headersSent) response.writeHead(502);
      response.end();
    });
    request.on("aborted", () => upstream.destroy());
    request.pipe(upstream);
  },
);
server.on("upgrade", (request, socket, head) => {
  const upstream = net.connect(3000, "127.0.0.1", () => {
    const headers = [];
    for (let index = 0; index < request.rawHeaders.length; index += 2)
      headers.push(
        `${request.rawHeaders[index]}: ${request.rawHeaders[index + 1]}`,
      );
    upstream.write(
      `${request.method} ${request.url} HTTP/${request.httpVersion}\r\n${headers.join("\r\n")}\r\n\r\n`,
    );
    if (head.length) upstream.write(head);
    socket.pipe(upstream).pipe(socket);
  });
  upstream.on("error", () => socket.destroy());
  socket.on("error", () => upstream.destroy());
  socket.on("close", () => upstream.destroy());
});
server.listen(18443, "127.0.0.1");
