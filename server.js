
const http = require("http");
const WebSocket = require("ws");

const PORT = process.env.PORT || 8080;

// Store latest phone GPS location
let latestLocation = null;

// Create HTTP server
const httpServer = http.createServer((req, res) => {

  // Receive GPS from MIT App Inventor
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

        // Validate coordinates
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

        // Save latest phone location
        latestLocation = {
          lat: lat,
          lon: lon,
          acc: Number.isFinite(acc) ? acc : null,
          receivedAt: new Date().toISOString()
        };

        console.log("--------------------------------");
        console.log("PHONE LOCATION UPDATED");
        console.log("Latitude:", lat);
        console.log("Longitude:", lon);
        console.log("Accuracy:", acc);
        console.log("--------------------------------");

        // Broadcast GPS only - NOT AN ACCIDENT ALERT
        broadcast({
          type: "location",
          ...latestLocation
        });

        res.writeHead(200, {
          "Content-Type": "application/json"
        });

        res.end(JSON.stringify({
          success: true,
          message: "GPS location updated"
        }));

      } catch (error) {

        console.log("GPS ERROR:", error.message);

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

  // Server test
  if (req.method === "GET" && req.url === "/") {

    res.writeHead(200, {
      "Content-Type": "text/plain"
    });

    return res.end("SMART RESCUE RELAY IS RUNNING");
  }

  res.writeHead(404);
  res.end("Not found");
});


// Create WebSocket server
const server = new WebSocket.Server({
  server: httpServer
});


// Broadcast messages to all connected clients
function broadcast(data) {

  const message = JSON.stringify(data);

  server.clients.forEach(client => {

    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }

  });
}


// WebSocket connection
server.on("connection", socket => {

  console.log("A device or website connected");

  // Send latest GPS when website connects
  if (latestLocation) {

    socket.send(JSON.stringify({
      type: "location",
      ...latestLocation
    }));

  }

  socket.on("message", message => {

    try {

      const data = JSON.parse(message.toString());

      console.log("WEBSOCKET MESSAGE:", data);

      // Only ESP8266 trigger creates accident alert
      if (data.trigger) {

        console.log("--------------------------------");
        console.log("ACCIDENT ALERT RECEIVED");
        console.log("Trigger:", data.trigger);
        console.log("--------------------------------");

        if (latestLocation) {

          // Send alert with latest phone GPS
          broadcast({
            type: "alert",
            trigger: data.trigger,
            lat: latestLocation.lat,
            lon: latestLocation.lon,
            acc: latestLocation.acc,
            receivedAt: latestLocation.receivedAt,
            locationAvailable: true,
            alertTime: new Date().toISOString()
          });

        } else {

          // Alert without GPS if location unavailable
          broadcast({
            type: "alert",
            trigger: data.trigger,
            locationAvailable: false,
            alertTime: new Date().toISOString()
          });

        }

      } else {

        console.log("No accident trigger. GPS is not an alert.");

      }

    } catch (error) {

      console.log("WEBSOCKET ERROR:", error.message);

    }

  });

  socket.on("close", () => {
    console.log("A client disconnected");
  });

});


// Start server
httpServer.listen(PORT, "0.0.0.0", () => {

  console.log("================================");
  console.log("SMART RESCUE RELAY STARTED");
  console.log("Port:", PORT);
  console.log("GPS endpoint: /location");
  console.log("WebSocket endpoint: /");
  console.log("================================");

});
