import { betterAuth } from "better-auth";  // <-- CORRECTED IMPORT
import mongoose from "mongoose";
import { mongodbAdapter } from "better-auth/adapters/mongodb";

export const auth = betterAuth({
  // The database adapter is now configured with the Mongoose connection
  database: mongodbAdapter(mongoose.connection.db),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false // Set to true for production
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // 1 day
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60 // 5 minutes
    }
  },
  // You can add social providers, MFA, etc. here
  // socialProviders: { ... }
});

// Export types for use in your application
