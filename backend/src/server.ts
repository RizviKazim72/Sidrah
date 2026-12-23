/**
 * @file server.ts
 * @description Main entry point for the SIDRA (سِدْرَة) Node.js + Express backend.
 * Configures CORS, JSON parsing, static media serving (`/uploads`), MongoDB connection,
 * and mounts auth, playlist/folder, track/lyrics, and MP4-to-MP3 converter routes.
 */

import cors from 'cors';
import express from 'express';
import { connectDatabase, getDatabaseStatus } from './config/db';
import { ensureUploadDirectories, ENV, validateEnvironment } from './config/env';
import authRoutes from './routes/authRoutes';
import categoryRoutes from './routes/categoryRoutes';
import trashRoutes from './routes/trashRoutes';
import converterRoutes from './routes/converterRoutes';
import playlistRoutes from './routes/playlistRoutes';
import trackRoutes from './routes/trackRoutes';

async function bootstrap(): Promise<void> {
  validateEnvironment();
  ensureUploadDirectories();

  const app = express();

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });
  app.use(cors({
    origin: ENV.IS_PRODUCTION
      ? (origin, callback) => callback(null, !origin || ENV.CORS_ORIGINS.includes(origin))
      : true,
  }));
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Serve locally stored audio MP3s and cover images
  app.use('/uploads/audio', express.static(ENV.PATHS.AUDIO_DIR));
  app.use('/uploads/covers', express.static(ENV.PATHS.COVERS_DIR));

  // Health & DB status endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      app: 'SIDRA (سِدْرَة)',
      status: 'ok',
      database: getDatabaseStatus(),
      timestamp: new Date().toISOString(),
    });
  });

  // API Routes
  app.use('/api/auth', authRoutes);
  app.use('/api/categories', categoryRoutes);
  app.use('/api/trash', trashRoutes);
  app.use('/api/playlists', playlistRoutes);
  app.use('/api/tracks', trackRoutes);
  app.use('/api/convert', converterRoutes);

  await connectDatabase();

  app.listen(ENV.PORT, () => {
    console.log(`[SIDRA API] Running on http://localhost:${ENV.PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('[SIDRA API] Fatal startup error:', err);
  process.exit(1);
});
