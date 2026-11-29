const http = require("http");
const WebSocket = require("ws");

let latestLocation = null;

const httpServer = http.createServer((req, res) => {
  // Allow the phone app to send GPS using HTTP POST
  if (req.method === "POST" && req.url === "/location") {
    let body = "";

    req.on("data", chunk => {
      body += chunk;
    });

    req.on("end", () => {
      try {
        const location = JSON.parse(body);

        if (!location.lat || !location.lon) {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Latitude and longitude required" }));
          return;
        }

        latestLocation = {
          lat: String(location.lat),
          lon: String(location.lon),
          acc: String(location.acc || "")
        };

        console.log("Phone location updated:", latestLocation);

        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ status: "location saved" }));
      } catch (error) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Invalid JSON" }));
      }
    });

    return;
  }

  // Simple health check
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("Smart Rescue relay is running");
});

const server = new WebSocket.Server({ server: httpServer });

server.on("connection", socket => {
  console.log("A device or website connected");

  socket.on("message", message => {
    console.log("Message received:", message.toString());

    try {
      const alert = JSON.parse(message.toString());

      // Add the phone's latest location to an SOS message
      if ((!alert.lat || !alert.lon) && latestLocation) {
        alert.lat = latestLocation.lat;
        alert.lon = latestLocation.lon;
        alert.acc = latestLocation.acc;
      }

      const outgoingMessage = JSON.stringify(alert);

      // Forward to all connected WebSocket clients
      server.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
          client.send(outgoingMessage);
        }
      });
    } catch (error) {
      console.log("Could not process message as JSON");
    }
  });

  socket.on("close", () => {
    console.log("A client disconnected");
  });
});

const PORT = process.env.PORT || 8080;

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`Smart Rescue relay started on port ${PORT}`);
});
