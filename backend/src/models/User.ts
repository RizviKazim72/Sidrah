/**
 * @file User.ts
 * @description Mongoose schema for SIDRA user profiles.
 * Supports Google account sign-in, Phone number sign-in, email/password,
 * avatar customization, and personal player preferences (5s/10s/15s skip interval).
 */

import mongoose, { Document, Schema } from 'mongoose';

export interface IUser extends Document {
  displayName: string;
  email?: string;
  phone?: string;
  passwordHash?: string;
  googleId?: string;
  authProvider: 'phone' | 'google' | 'email';
  avatarUrl?: string;
  preferredSkipSeconds: 5 | 10 | 15;
  categoriesInitialized?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    displayName: {
      type: String,
      required: true,
      trim: true,
      default: 'Sidra Listener',
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      sparse: true,
      unique: true,
    },
    phone: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
    },
    passwordHash: {
      type: String,
      select: false,
    },
    googleId: {
      type: String,
      sparse: true,
      unique: true,
    },
    authProvider: {
      type: String,
      enum: ['phone', 'google', 'email'],
      required: true,
      default: 'phone',
    },
    avatarUrl: {
      type: String,
      default: '',
    },
    preferredSkipSeconds: {
      type: Number,
      enum: [5, 10, 15],
      default: 10,
    },
    categoriesInitialized: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.passwordHash;
        Reflect.deleteProperty(ret, '__v');
        return ret;
      },
    },
  }
);

export const User = mongoose.model<IUser>('User', UserSchema);
