import {
  Bike,
  BookOpen,
  Cpu,
  FileText,
  FlaskConical,
  Headphones,
  Home as HomeIcon,
  Laptop,
  Package,
  PenTool,
  Shirt,
  Smartphone,
  Sofa,
  Trophy,
  type LucideIcon,
} from 'lucide-react';

import heroCampusBanner from '../assets/images/hero_campus_banner_1798627485455.jpg';
import booksImg from '../assets/images/product_engineering_books_1798218293506.jpg';
import notesImg from '../assets/images/product_study_notes_1798218291671.jpg';
import laptopsImg from '../assets/images/product_laptop_ultrabook_1798218292350.jpg';
import electronicsImg from '../assets/images/product_wireless_headphones_1798218293613.jpg';
import hostelImg from '../assets/images/product_desk_lamp_1798218292979.jpg';
import sportsImg from '../assets/images/product_sports_racket_1798218294091.jpg';
import bicyclesImg from '../assets/images/cat_bicycles_1798627486923.jpg';
import furnitureImg from '../assets/images/cat_furniture_1798627486123.jpg';
import mobilesImg from '../assets/images/cat_mobiles_1798627486517.jpg';
import stationeryImg from '../assets/images/cat_stationery_1798627487820.jpg';

export interface CategoryVisual {
  image: string | null;
  icon: LucideIcon;
  tintClass: string;
  iconClass: string;
}

export const HERO_CAMPUS_BANNER = heroCampusBanner;

const STUDIO_IMAGES = {
  books: booksImg,
  notes: notesImg,
  laptops: laptopsImg,
  electronics: electronicsImg,
  hostel: hostelImg,
  sports: sportsImg,
  bicycles: bicyclesImg,
  furniture: furnitureImg,
  mobiles: mobilesImg,
  stationery: stationeryImg,
};

export function getCategoryVisual(slug: string, name: string, iconName?: string, imageUrl?: string): CategoryVisual {
  const key = `${slug} ${name}`.toLowerCase();

  if (imageUrl) {
    return {
      image: imageUrl,
      icon: Package,
      tintClass: 'bg-slate-100 dark:bg-slate-800',
      iconClass: 'text-[#0B3B8C] dark:text-teal-300',
    };
  }
  if (/bicycle|bike|cycle/.test(key)) {
    return { image: STUDIO_IMAGES.bicycles, icon: Bike, tintClass: 'bg-blue-50 dark:bg-blue-950/40', iconClass: 'text-[#0B3B8C] dark:text-blue-300' };
  }
  if (/furniture|desk|chair|table|bed|shelf/.test(key)) {
    return { image: STUDIO_IMAGES.furniture, icon: Sofa, tintClass: 'bg-teal-50 dark:bg-teal-950/40', iconClass: 'text-teal-700 dark:text-teal-300' };
  }
  if (/mobile|phone|earbud|charger|tablet/.test(key)) {
    return { image: STUDIO_IMAGES.mobiles, icon: Smartphone, tintClass: 'bg-indigo-50 dark:bg-indigo-950/40', iconClass: 'text-indigo-700 dark:text-indigo-300' };
  }
  if (/stationery|calculator|pen|notebook|drawing/.test(key)) {
    return { image: STUDIO_IMAGES.stationery, icon: PenTool, tintClass: 'bg-cyan-50 dark:bg-cyan-950/40', iconClass: 'text-cyan-700 dark:text-cyan-300' };
  }
  if (/laptop|computer|pc|macbook/.test(key) || iconName === 'Laptop') {
    return { image: STUDIO_IMAGES.laptops, icon: Laptop, tintClass: 'bg-slate-100 dark:bg-slate-800', iconClass: 'text-slate-700 dark:text-slate-200' };
  }
  if (/note|study|material|pdf|handwritten/.test(key) || iconName === 'FileText') {
    return { image: STUDIO_IMAGES.notes, icon: FileText, tintClass: 'bg-teal-50 dark:bg-teal-950/40', iconClass: 'text-teal-700 dark:text-teal-300' };
  }
  if (/book|textbook|novel/.test(key) || iconName === 'BookOpen') {
    return { image: STUDIO_IMAGES.books, icon: BookOpen, tintClass: 'bg-blue-50 dark:bg-blue-950/40', iconClass: 'text-[#0B3B8C] dark:text-blue-300' };
  }
  if (/electron|gadget|headphone|audio|accessory/.test(key) || iconName === 'Headphones' || iconName === 'Cpu') {
    return { image: STUDIO_IMAGES.electronics, icon: iconName === 'Cpu' ? Cpu : Headphones, tintClass: 'bg-sky-50 dark:bg-sky-950/40', iconClass: 'text-sky-700 dark:text-sky-300' };
  }
  if (/hostel|lamp|room|essential|kettle|iron/.test(key) || iconName === 'Home') {
    return { image: STUDIO_IMAGES.hostel, icon: HomeIcon, tintClass: 'bg-amber-50 dark:bg-amber-950/40', iconClass: 'text-amber-700 dark:text-amber-300' };
  }
  if (/sport|fitness|gym|racket|cricket|badminton/.test(key) || iconName === 'Trophy') {
    return { image: STUDIO_IMAGES.sports, icon: Trophy, tintClass: 'bg-emerald-50 dark:bg-emerald-950/40', iconClass: 'text-emerald-700 dark:text-emerald-300' };
  }
  if (/lab|equipment|apron|microscope|kit/.test(key)) {
    return { image: null, icon: FlaskConical, tintClass: 'bg-teal-50 dark:bg-teal-950/40', iconClass: 'text-teal-700 dark:text-teal-300' };
  }
  if (/fashion|cloth|shoe|jacket|bag|wear/.test(key)) {
    return { image: null, icon: Shirt, tintClass: 'bg-indigo-50 dark:bg-indigo-950/40', iconClass: 'text-indigo-700 dark:text-indigo-300' };
  }
  return { image: null, icon: Package, tintClass: 'bg-slate-100 dark:bg-slate-800', iconClass: 'text-[#0B3B8C] dark:text-teal-300' };
}
