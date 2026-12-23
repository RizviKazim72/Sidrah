/**
 * @file db.ts
 * @description Manages the MongoDB Atlas connection via Mongoose.
 * Reports connection state cleanly and handles missing URI gracefully during initial setup.
 */

import mongoose from 'mongoose';
import { ENV } from './env';

let isConnected = false;

/**
 * Connects to MongoDB Atlas using `ENV.MONGODB_URI`.
 * Returns true if connected, false if skipped or failed.
 */
export async function connectDatabase(): Promise<boolean> {
  if (
    !ENV.MONGODB_URI ||
    ENV.MONGODB_URI.includes('<username>') ||
    ENV.MONGODB_URI.includes('<password>') ||
    ENV.MONGODB_URI.includes('<db_password>')
  ) {
    console.warn(
      '[SIDRA DB] MONGODB_URI is not configured yet (replace <username> / <db_password> with your actual Atlas credentials in backend/.env).'
    );
    return false;
  }

  try {
    await mongoose.connect(ENV.MONGODB_URI, {
      serverSelectionTimeoutMS: 8000,
    });
    isConnected = true;
    console.log('[SIDRA DB] Connected to MongoDB Atlas successfully.');
    return true;
  } catch (error) {
    isConnected = false;
    console.error('[SIDRA DB] Failed to connect to MongoDB:', error);
    return false;
  }
}

export function getDatabaseStatus(): 'connected' | 'disconnected' {
  return isConnected && mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
}
