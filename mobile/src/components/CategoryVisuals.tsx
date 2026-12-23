import {
  BookOpen, Compass, ScrollText, Heart, MoonStar, Mic2, Flame, Music, Sparkles,
  Star, Headphones, Flower, LucideIcon,
} from 'lucide-react-native';
import { Category } from '../types/sidra';

const icons: Record<Category['icon'], LucideIcon> = {
  book: BookOpen, compass: Compass, scroll: ScrollText, heart: Heart, moon: MoonStar,
  mic: Mic2, flame: Flame, music: Music, sparkles: Sparkles, star: Star,
  headphones: Headphones, flower: Flower,
};
export const gradients: Record<Category['gradient'], [string, string, string]> = {
  lagoon: ['#176C72', '#234B65', '#172A43'],
  iris: ['#7855A6', '#454878', '#242D51'],
  sapphire: ['#285CA0', '#304D80', '#1C294E'],
  rose: ['#985C78', '#69415F', '#332B49'],
  indigo: ['#504E9D', '#39386C', '#232740'],
  amber: ['#91673E', '#614B48', '#302D40'],
  berry: ['#874970', '#633E66', '#302844'],
  forest: ['#367466', '#305358', '#203547'],
};
export function categoryIcon(icon: Category['icon']): LucideIcon {
  return icons[icon] || Music;
}
export function CategoryGlyph({ icon, size, color }: { icon: Category['icon']; size: number; color: string }) {
  const Icon = icons[icon] || Music;
  return <Icon size={size} color={color} />;
}
export function categoryColors(category: Pick<Category, 'gradient' | 'customColors'>): [string, string, ...string[]] {
  const colors = category.customColors;
  return colors?.length === 2 && colors.every((color) => /^#[0-9a-f]{6}$/i.test(color))
    ? [colors[0], colors[1]] : gradients[category.gradient];
}
function hslHex(hue: number, saturation: number, lightness: number): string {
  const a = saturation * Math.min(lightness, 1 - lightness);
  const channel = (n: number) => {
    const k = (n + hue / 30) % 12;
    const value = lightness - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * value).toString(16).padStart(2, '0');
  };
  return '#' + channel(0) + channel(8) + channel(4);
}
export function newCategoryColors(): [string, string] {
  const hue = Math.floor(Math.random() * 360);
  return [hslHex(hue, 0.52, 0.42), hslHex((hue + 38) % 360, 0.43, 0.19)];
}
