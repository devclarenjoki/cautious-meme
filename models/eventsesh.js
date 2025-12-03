const mongoose = require('mongoose');

const eventseshSchema = new mongoose.Schema({
  // A unique ID to group all events from a single transaction
  transactionId: {
    type: String,
    required: true,
    index: true, // Important for fast lookups
  },
  // The specific status of this event (e.g., "deposit successful")
  status: {
    type: String,
    required: true,
  },
  // The type of event from the header (e.g., 'payment.processed')
  eventType: {
    type: String,
    required: true,
  },
  // The entire raw payload from the webhook
  payload: {
    type: mongoose.Schema.Types.Mixed,
    required: true,
  },
  // A timestamp for when the event was received
  receivedAt: {
    type: Date,
    default: Date.now,
  },

    // --- NEW FIELD ---
  // A flag to prevent re-processing a completed transaction session
  sessionProcessed: {
    type: Boolean,
    default: false,
  },
});

const Eventsesh = mongoose.model('Eventsesh', eventseshSchema);

module.exports = Eventsesh;