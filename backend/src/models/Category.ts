import mongoose, { Document, Schema, Types } from 'mongoose';

export const CATEGORY_ICONS = ['book', 'compass', 'scroll', 'heart', 'moon', 'mic', 'flame', 'music', 'sparkles', 'star', 'headphones', 'flower'] as const;
export const CATEGORY_GRADIENTS = ['lagoon', 'iris', 'sapphire', 'rose', 'indigo', 'amber', 'berry', 'forest'] as const;
export const UNCATEGORIZED = 'Uncategorized';

export interface ICategory extends Document {
  userId: Types.ObjectId;
  name: string;
  nameKey: string;
  icon: typeof CATEGORY_ICONS[number];
  gradient: typeof CATEGORY_GRADIENTS[number];
  customColors?: string[];
}

const schema = new Schema<ICategory>({
  userId: { type: Schema.Types.ObjectId, required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 48 },
  nameKey: { type: String, required: true },
  icon: { type: String, enum: CATEGORY_ICONS, required: true },
  gradient: { type: String, enum: CATEGORY_GRADIENTS, required: true },
  customColors: { type: [String], default: undefined },
}, { timestamps: true });
schema.index({ userId: 1, nameKey: 1 }, { unique: true });
export const Category = mongoose.model<ICategory>('Category', schema);

export async function isAllowedCategory(userId: string | undefined, name: string): Promise<boolean> {
  if (name === UNCATEGORIZED) return true;
  return Boolean(userId && await Category.exists({ userId, name }));
}
