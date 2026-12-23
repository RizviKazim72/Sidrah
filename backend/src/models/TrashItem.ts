import mongoose, { Schema, Types } from 'mongoose';

export interface ITrashItem {
  userId: Types.ObjectId;
  kind: 'category' | 'playlist' | 'folder';
  name: string;
  payload: Record<string, unknown>;
  deletedAt: Date;
}
const schema = new Schema<ITrashItem>({
  userId: { type: Schema.Types.ObjectId, required: true, index: true },
  kind: { type: String, enum: ['category', 'playlist', 'folder'], required: true },
  name: { type: String, required: true },
  payload: { type: Schema.Types.Mixed, required: true },
  deletedAt: { type: Date, default: Date.now, index: true },
});
export const TrashItem = mongoose.model<ITrashItem>('TrashItem', schema);
