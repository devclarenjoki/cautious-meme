const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema({
  // The type of event, e.g., 'push', 'pull_request'
  eventType: {
    type: String,
    required: true,
  },
  // The entire payload from the webhook.
  // We use Schema.Types.Mixed to allow for any JSON structure.
  payload: {
    type: mongoose.Schema.Types.Mixed,
    required: true,
  },
  // A timestamp for when the event was received
  receivedAt: {
    type: Date,
    default: Date.now,
  },
});

const Event = mongoose.model('Event', eventSchema);

module.exports = Event;