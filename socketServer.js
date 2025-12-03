// socketServer.js
const WebSocket = require('ws');
const eventEmitter = require('./eventEmitter'); // This now correctly imports our shared emitter

const PORT = 8080;
const wss = new WebSocket.Server({ port: PORT });

// This map will store the relationship between a userId and its WebSocket connection
const userSockets = new Map();

console.log(`WebSocket server started on port ${PORT}`);

// Handle new client connections
wss.on('connection', (ws) => {
  console.log('A new client connected.');

  // Listen for the first message from the client, which should be their userId
  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message.toString());

      // We expect the client to send a message like: { "type": "auth", "userId": "some-user-id" }
      if (data.type === 'auth' && data.userId) {
        console.log(`Client authenticated with userId: ${data.userId}`);
        
        // Store the socket connection associated with this userId
        userSockets.set(data.userId, ws);

        // Optional: Send a confirmation back to the client
        ws.send(JSON.stringify({ type: 'authSuccess', message: 'Successfully connected to the server.' }));
      }
    } catch (error) {
      console.error('Failed to parse message from client:', error);
    }
  });

  // Handle client disconnection
  ws.on('close', () => {
    console.log('A client disconnected.');
    // Find and remove the user from our map
    for (const [userId, socket] of userSockets.entries()) {
      if (socket === ws) {
        userSockets.delete(userId);
        console.log(`Removed userId: ${userId} from the active connections map.`);
        break;
      }
    }
  });
});

// Listen for 'transactionStatusUpdate' events from the main application (server.js)
eventEmitter.on('transactionStatusUpdate', (updateData) => {
  console.log(`[WebSocket] Received 'transactionStatusUpdate' event. Sending update to userId: ${updateData.userId}`);

  const { userId, transactionId, status, message } = updateData;
  const clientSocket = userSockets.get(userId);

  // Check if the user is connected and their socket is open
  if (clientSocket && clientSocket.readyState === WebSocket.OPEN) {
    const response = {
      type: 'transactionUpdate',
      transactionId: transactionId,
      status: status,
      message: message
    };
    
    // Send the transactionId and status to the specific client
    clientSocket.send(JSON.stringify(response));
    console.log(`[WebSocket] Successfully sent update for transactionId: ${transactionId} to userId: ${userId}`);
  } else {
    console.log(`[WebSocket] No active socket found for userId: ${userId}. Could not send update.`);
  }
});