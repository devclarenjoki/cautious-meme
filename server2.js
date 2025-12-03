// 1. Import Dependencies
const eventEmitter = require('./eventEmitter');
require('dotenv').config(); // Loads environment variables from .env file
const express = require('express');
const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid'); // Import the uuid library
const Event = require('./models/events'); // Import the Event model
const SmeeClient = require('smee-client');
const auth = require('./src/auth');
const authRoutes = require('./routes/auth');
const cors = require('cors'); // <-- NEW: Import the cors package
const Eventsesh = require('./models/eventsesh');

require('./socketServer'); 
// 2. Initialize Express App
const app = express();
const PORT = process.env.PORT || 3000;


// app.all("/api/auth/*", toNodeHandler(auth));

// 3. Middleware
// This is crucial! It parses incoming JSON requests and puts the parsed data in req.body
app.use(express.json());

app.use(cors({
  origin: ["http://10.201.3.248:8081", "*"],
  // Replace with your specific domain(s)
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
  allowedHeaders: ["Content-Type", "Authorization"],

  optionsSuccessStatus: 200,
  // CrossOriginResourcePolicy:"cross-origin"
}));

// 4. Database Connection
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Successfully connected to MongoDB!');
  } catch (err) {
    console.error('Database connection error:', err);
    // Exit process with failure
    process.exit(1);
  }
};


const transactionMap = new Map();

// (This function would go in your main server file, e.g., index.js)

/**
 * Checks if a transaction session is complete and valid.
 * @param {string} transactionId - The ID of the transaction to check.
 */
const checkSessionStatus2 = async (transactionId) => {
  console.log(`[Session Check] Checking status for transactionId: ${transactionId}`);

  try {
    // Find all events for this transaction, sorted by when they were received
    const events = await Eventsesh.find({ transactionId }).sort({ receivedAt: 1 });

    // A session is considered complete when we have 6 events
    if (events.length < 6) {
      console.log(`[Session Check] Incomplete session. Found ${events.length}/6 events. Waiting for more.`);
      return;
    }

    if (events.length > 6) {
        console.warn(`[Session Check] Warning: Found ${events.length} events for transactionId ${transactionId}, which is more than expected.`);
    }

    const firstEvent = events[0];
    const lastEvent = events[events.length - 1];

    // --- Main Validation Logic ---
    const isFirstStatusCorrect = firstEvent.status === 'deposit awaiting';
    const isLastStatusCorrect = lastEvent.status === 'payout successful';

    if (isFirstStatusCorrect && isLastStatusCorrect) {
      console.log(`\n✅ [Session Check] SUCCESS! Transaction ${transactionId} is valid.`);
      console.log(`   - First event status: "${firstEvent.status}"`);
      console.log(`   - Last event status: "${lastEvent.status}"\n`);
    } else {
      console.log(`\n❌ [Session Check] FAILED! Transaction ${transactionId} is invalid.`);
      console.log(`   - First event status was: "${firstEvent.status}" (expected: "deposit awaiting")`);
      console.log(`   - Last event status was: "${lastEvent.status}" (expected: "payout successful")\n`);
    }

    // --- Check for Important Status Codes ---
    console.log(`[Session Check] Scanning for important statuses...`);
    events.forEach(event => {
      if (event.status === 'deposit successful' && event.status === 'payout successful') {
        console.log(`   - Found important status: "${event.status}" at ${event.receivedAt}`);
      }
    });

  } catch (error) {
    console.error(`[Session Check] Error checking session for ${transactionId}:`, error);
  }
};

// Mount the Better Auth handler
// This automatically creates all the necessary auth routes: /sign-up, /sign-in, /sign-out, etc.
// app.use("/auth", auth.handler);
app.use('/api/auth', authRoutes);
// Middleware to protect routes
// It checks for a valid session and attaches the user/session to the request object.
const requireAuth = async (req, res, next) => {
  const session = await auth.api.getSession({
    headers: req.headers
  });

  if (!session) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  req.session = session.session;
  req.user = session.user;
  next();
};

// A protected route that requires authentication
app.get('/protected', requireAuth, (req, res) => {
  // `req.user` is available here thanks to the `requireAuth` middleware
  res.json({ message: `Hello, ${req.user?.name || req.user?.email}! You have access to a protected route.` });
});

/**
 * Checks if a transaction session is complete and valid. Processes it only once.
 * @param {string} transactionId - The ID of the transaction to check.
 */
const checkSessionStatus = async (transactionId) => {
  console.log(`[Session Check] Checking status for transactionId: ${transactionId}`);

  try {
    // Find the first event for this transaction to check if it's already processed
    const firstEvent = await Eventsesh.findOne({ transactionId });

    // If no event exists or it's already been processed, do nothing and exit.
    if (!firstEvent || firstEvent.sessionProcessed) {
      console.log(`[Session Check] Transaction ${transactionId} is already processed or has no events. Skipping.`);
      return; // <-- This is the "exit loop"
    }

    // Find all events for this transaction, sorted by when they were received
    const events = await Eventsesh.find({ transactionId }).sort({ receivedAt: 1 });

    // A session is considered complete when we have 6 events
    if (events.length < 6) {
      console.log(`[Session Check] Incomplete session. Found ${events.length}/6 events. Waiting for more.`);
      return;
    }

    const lastEvent = events[events.length - 1];

    // --- Main Validation Logic ---
    const isFirstStatusCorrect = firstEvent.status === 'deposit_awaiting';
    const isLastStatusCorrect = lastEvent.status === 'payout_successful';

    if (isFirstStatusCorrect && isLastStatusCorrect) {
      console.log(`\n✅ [Session Check] SUCCESS! Transaction ${transactionId} is valid.`);
    } else {
      console.log(`\n❌ [Session Check] FAILED! Transaction ${transactionId} is invalid.`);
      console.log(`   - First event status was: "${firstEvent.status}" (expected: "deposit_awaiting")`);
      console.log(`   - Last event status was: "${lastEvent.status}" (expected: "payout_successful")`);
    }

    // --- Find and Report Important Status Codes ---
    console.log(`[Session Check] Scanning for important statuses...`);
    const importantStatuses = ["deposit_successful", "payout_successful"];
    events.forEach(event => {
      if (importantStatuses.includes(event.status)) {
        // This fulfills the request to get the transactionID of the important codes
        console.log(`   - Found important status: "${event.status}" for transactionId: ${event.transactionId}`);
      }
    });
    
    // --- Mark the session as processed to prevent re-checking ---
    await Eventsesh.updateMany(
      { transactionId: transactionId },
      { $set: { sessionProcessed: true } }
    );
    console.log(`[Session Check] Marked transaction ${transactionId} as processed.\n`);




  } catch (error) {
    console.error(`[Session Check] Error checking session for ${transactionId}:`, error);
  }
};

// 5. Webhook Route (Modified)
app.post('/events2', async (req, res) => {
  console.log('--- Received a Webhook Event ---');

  try {
    // Extract data from the request
    // const eventType = req.headers['x-github-event'];
    const payload = req.body;

    // Basic validation
    if (!payload) {
      console.log('Error: Missing or payload.');
      return res.status(400).send('Bad Request: Missing event type or payload.');
    }

    // Create a new event document in the database
    const newEvent = new Event({
      eventType: "order_status_change",
      payload: payload,
    });

    // Save the event to the database
    await newEvent.save();

    console.log(`Successfully stored event in the database.`);
    console.log('-------------------------------\n');

    // Send a success response back to acknowledge receipt
    res.status(200).send('Webhook received and stored successfully!');

  } catch (error) {
    console.error('Error processing webhook:', error);
    // Send an error response
    res.status(500).send('Internal Server Error: Could not process webhook.');
  }
});

app.post('/events', async (req, res) => {
  console.log('--- Received a Webhook Event ---');

  try {
    // --- Extract data from the request ---
    // !!! IMPORTANT: Adjust these paths based on your actual webhook payload structure !!!
    const payload = req.body; 
    const eventType = "order_status_change"; // Fallback for testing
    const status= payload.data.order.status;

    const sessionIdentifier = payload.data.order.userId; 

    // const transactionId = uuidv4();
        // --- Core Logic: Get or Generate a Transaction ID ---
    // let transactionId2 = transactionMap.get(sessionIdentifier);
    

    // --- Basic Validation ---
    if ( !status) {
      console.log('Error: Missing transactionId or status in payload.');
      // We still acknowledge the webhook to prevent the sender from retrying,
      // but we log the error.
      return res.status(400).send('Bad Request: Missing required fields.');
    }
    if (!sessionIdentifier) {
      console.log('Error: Missing session_identifier in payload.');
      return res.status(400).send('Bad Request: Missing required fields.');
    }

        // --- Core Logic: Get or Generate a Transaction ID ---
    let transactionId = transactionMap.get(sessionIdentifier);

    if (!transactionId) {
      // This is the first time we're seeing this sourceId.
      // Generate a new transaction ID for this session.
      transactionId = uuidv4();
      transactionMap.set(sessionIdentifier, transactionId);
      console.log(`[New Session] event for sourceId: ${sessionIdentifier}. Generated new transactionId: ${transactionId}`);
    } else {
      console.log(`[Existing Session] Found existing transactionId: ${transactionId} for sourceId: ${sessionIdentifier}`);
    }

    // transactionMap.set(sessionIdentifier, transactionId);
    //   console.log(`[New Session] event for session: ${sessionIdentifier}. Generated new transactionId: ${transactionId}`);

    // --- Create and Save the event document ---
    const newEvent = new Eventsesh({
      transactionId: transactionId,
      status: status,
      eventType: eventType,
      payload: payload,
    });

    await newEvent.save();
    console.log(`Stored event for transaction ${transactionId} with status: ${status}`);

    // --- Trigger the session check in the background ---
    // We don't `await` this. We want to send a 200 response immediately
    // to the webhook sender to avoid timeouts.
    checkSessionStatus(transactionId);

    console.log('-------------------------------\n');

    transp = {
      "transactionId":transactionId,
      "userId":sessionIdentifier,
      "status":status

    }

    eventEmitter.emit('transactionStatusUpdate', transp);

    // --- Send a success response back to acknowledge receipt ---
    res.status(200).send(`Transfer complete! ${transactionId}`);

  } catch (error) {
    console.error('Error processing webhook:', error);
    res.status(500).send('Internal Server Error: Could not process webhook.');
  }
});


// 6. Start the Server
// First connect to the DB, then start the server
connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
      console.log(`Webhook endpoint is ready at http://localhost:${PORT}/events`);
    
      // 5. Start the Smee client *after* the server is running
      const smee = new SmeeClient({
        source: 'https://smee.io/d0eAgOzDk80I0Wbh', // Your public Smee.io channel
        target: `http://localhost:${PORT}/events`,  // Your local server endpoint
        logger: console
      });
    
      const events = smee.start();
      
      console.log('Smee client is forwarding events to your local server.');
      console.log('To stop forwarding, press Ctrl+C.');
    
      // Optional: Handle graceful shutdown
      process.on('SIGINT', () => {
        console.log('\nStopping Smee client...');
        events.close();
        console.log('Smee client stopped. Shutting down server.');
        process.exit();
      });
  });
});