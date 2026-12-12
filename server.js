import express from "express";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { uvPath } from "@titaniumnetwork-dev/ultraviolet";
import { baremuxPath } from "@mercuryworkshop/bare-mux/node";
import { server as wisp, logging } from "@mercuryworkshop/wisp-js/server";
if (process.env.NOVA_DEBUG) logging.set_level(logging.DEBUG);

const __dirname = dirname(fileURLToPath(import.meta.url));
const epoxyPath = join(__dirname, "node_modules", "@mercuryworkshop", "epoxy-transport", "dist");
const PORT = Number(process.env.PORT) || 8080;

// Optional password gate so only you can use your proxy.
// Set NOVA_PASSWORD in your host's environment variables to turn it on.
const PASSWORD = process.env.NOVA_PASSWORD || "";

// Block requests to private/local addresses so the proxy can't be used to
// reach the server's own internal network.
wisp.options.allow_private_ips = false;
wisp.options.allow_loopback_ips = false;

const app = express();

if (PASSWORD) {
  app.use((req, res, next) => {
    const header = req.headers.authorization || "";
    const [scheme, encoded] = header.split(" ");
    if (scheme === "Basic" && encoded) {
      const pass = Buffer.from(encoded, "base64").toString().split(":").slice(1).join(":");
      if (pass === PASSWORD) return next();
    }
    res.set("WWW-Authenticate", 'Basic realm="Nova Arcade"').status(401).send("Password required");
  });
}

// Our own config + service worker live in public/uv and take priority
// over the stock files from the Ultraviolet package.
app.use(express.static(join(__dirname, "public")));
app.use("/uv/", express.static(uvPath));
app.use("/baremux/", express.static(baremuxPath));
app.use("/epoxy/", express.static(epoxyPath));

app.use((req, res) => {
  res.status(404).sendFile(join(__dirname, "public", "index.html"));
});

const server = createServer(app);

server.on("upgrade", (req, socket, head) => {
  if (!req.url.endsWith("/wisp/")) return socket.end();
  if (PASSWORD) {
    // Browsers resend Basic auth on same-origin websocket upgrades.
    const header = req.headers.authorization || "";
    const encoded = header.split(" ")[1] || "";
    const pass = Buffer.from(encoded, "base64").toString().split(":").slice(1).join(":");
    if (pass !== PASSWORD) return socket.end();
  }
  wisp.routeRequest(req, socket, head);
});

server.listen(PORT, () => {
  console.log(`🚀 Nova Arcade is live on http://localhost:${PORT}`);
  if (!PASSWORD) console.log("   Tip: set NOVA_PASSWORD to lock it to just you.");
});
