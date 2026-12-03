
const http = require("http");
const WebSocket = require("ws");

const PORT = process.env.PORT || 8080;
let latestLocation = null;

const httpServer = http.createServer((req, res) => {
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

        if (
          !Number.isFinite(lat) ||
          !Number.isFinite(lon) ||
          lat < -90 || lat > 90 ||
          lon < -180 || lon > 180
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

        latestLocation = {
          lat,
          lon,
          acc: Number.isFinite(acc) ? acc : null,
          receivedAt: new Date().toISOString()
        };

        console.log("PHONE LOCATION UPDATED:", latestLocation);

        // Send location update, NOT an accident alert
        broadcast({
          type: "location",
          ...latestLocation
        });

        res.writeHead(200, {
          "Content-Type": "application/json"
        });

        res.end(JSON.stringify({
          success: true,
          message: "Location updated"
        }));

      } catch (error) {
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

  if (req.method === "GET" && req.url === "/") {
    res.writeHead(200, {
      "Content-Type": "text/plain"
    });
    res.end("Smart Rescue Relay is running");
    return;
  }

  res.writeHead(404);
  res.end("Not found");
});

const wsServer = new WebSocket.Server({
  server: httpServer
});

function broadcast(data) {
  const message = JSON.stringify(data);

  wsServer.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

wsServer.on("connection", socket => {
  console.log("Device or dashboard connected");

  // Send latest location when a new dashboard connects
  if (latestLocation) {
    socket.send(JSON.stringify({
      type: "location",
      ...latestLocation
    }));
  }

  socket.on("message", message => {
    try {
      const alert = JSON.parse(message.toString());

      if (alert.trigger) {
        console.log("SOS / ACCIDENT ALERT:", alert.trigger);

        if (latestLocation) {
          broadcast({
            type: "alert",
            trigger: alert.trigger,
            locationAvailable: true,
            ...latestLocation,
            alertTime: new Date().toISOString()
          });
        } else {
          broadcast({
            type: "alert",
            trigger: alert.trigger,
            locationAvailable: false,
            alertTime: new Date().toISOString()
          });
        }
      }

    } catch (error) {
      console.log("WebSocket JSON ERROR:", error.message);
    }
  });

  socket.on("close", () => {
    console.log("A client disconnected");
  });
});

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log("SMART RESCUE RELAY STARTED");
  console.log("Port:", PORT);
});
