
const http = require("http");
const WebSocket = require("ws");

const PORT = process.env.PORT || 8080;

// Store the latest phone GPS location
let latestLocation = null;

// Create HTTP server
const httpServer = http.createServer((req, res) => {

  // PHONE GPS LOCATION RECEIVER
  if (req.method === "POST" && req.url === "/location") {

    let body = "";

    req.on("data", chunk => {
      body += chunk;
    });

    req.on("end", () => {

      try {
        const location = JSON.parse(body);

        const lat = Number(location.lat);
        const lon = Number(location.lon);
        const acc = Number(location.acc);

        // Validate GPS coordinates
        if (
          !Number.isFinite(lat) ||
          !Number.isFinite(lon) ||
          lat < -90 ||
          lat > 90 ||
          lon < -180 ||
          lon > 180
        ) {
          res.writeHead(400, {
            "Content-Type": "application/json"
          });

          res.end(JSON.stringify({
            success: false,
            error: "Invalid GPS coordinates"
          }));

          return;
        }

        // Save latest location
        latestLocation = {
          lat: String(lat),
          lon: String(lon),
          acc: String(Number.isFinite(acc) ? acc : ""),
          receivedAt: new Date().toISOString()
        };

        console.log("--------------------------------");
        console.log("PHONE LOCATION RECEIVED");
        console.log("Latitude:", latestLocation.lat);
        console.log("Longitude:", latestLocation.lon);
        console.log("Accuracy:", latestLocation.acc);
        console.log("Received at:", latestLocation.receivedAt);
        console.log("--------------------------------");

        // Respond to phone app
        res.writeHead(200, {
          "Content-Type": "application/json"
        });

        res.end(JSON.stringify({
          success: true,
          message: "Location received successfully",
          location: latestLocation
        }));

        // Broadcast latest location to connected website clients
        broadcast(latestLocation);

      } catch (error) {

        console.log("GPS JSON ERROR:", error.message);

        res.writeHead(400, {
          "Content-Type": "application/json"
        });

        res.end(JSON.stringify({
          success: false,
          error: "Invalid JSON"
        }));
      }
    });

    return;
  }

  // SERVER HEALTH CHECK
  if (req.method === "GET" && req.url === "/") {

    res.writeHead(200, {
      "Content-Type": "text/plain"
    });

    return res.end("Smart Rescue Relay is running");
  }

  // Unknown route
  res.writeHead(404);
  res.end("Not found");
});


// CREATE WEBSOCKET SERVER
const server = new WebSocket.Server({
  server: httpServer
});


// SEND MESSAGE TO ALL CONNECTED CLIENTS
function broadcast(data) {

  const outgoingMessage = JSON.stringify(data);

  server.clients.forEach(client => {

    if (client.readyState === WebSocket.OPEN) {
      client.send(outgoingMessage);
    }

  });
}


// WEBSOCKET CONNECTION
server.on("connection", socket => {

  console.log("A device or website connected");

  // Send latest phone location to newly connected client
  if (latestLocation) {
    socket.send(JSON.stringify(latestLocation));
  }

  socket.on("message", message => {

    console.log("WebSocket message:", message.toString());

    try {

      const alert = JSON.parse(message.toString());

      // Check whether this is an SOS alert
      if (alert.trigger) {

        console.log("SOS ALERT RECEIVED:", alert.trigger);

        // Check if phone location is available
        if (latestLocation) {

          const outgoingAlert = {
            ...latestLocation,
            trigger: alert.trigger,
            locationAvailable: true
          };

          console.log("SENDING SOS WITH PHONE LOCATION");

          broadcast(outgoingAlert);

        } else {

          console.log("SOS received, but phone location is unavailable");

          broadcast({
            trigger: alert.trigger,
            locationAvailable: false
          });

        }

      } else {

        // Forward other WebSocket messages
        broadcast(alert);

      }

    } catch (error) {

      console.log("WEBSOCKET JSON ERROR:", error.message);

    }

  });

  socket.on("close", () => {
    console.log("A device or website disconnected");
  });

});


// START SERVER
httpServer.listen(PORT, "0.0.0.0", () => {

  console.log("--------------------------------");
  console.log("SMART RESCUE RELAY STARTED");
  console.log("Port:", PORT);
  console.log("HTTP GPS endpoint: /location");
  console.log("WebSocket endpoint: /");
  console.log("--------------------------------");

});
