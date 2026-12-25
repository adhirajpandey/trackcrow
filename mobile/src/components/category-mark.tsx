import {
  Banknote, Briefcase, Car, Clapperboard, CreditCard, Dumbbell, Fuel, Gift, GraduationCap, HeartPulse, House,
  Landmark, PawPrint, Plane, Plus, Receipt, Repeat, ShoppingBag, ShoppingBasket, Smartphone, Tag, User, Utensils, Zap,
  type LucideIcon,
} from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { TransactionType } from '../lib/api/transactions';
import { type CategoryIcon } from '../lib/category-visuals';
import { categoryVisual } from '../theme';

const icons: Record<CategoryIcon | 'uncategorized', LucideIcon> = {
  food: Utensils,
  essentials: ShoppingBasket,
  transport: Car,
  shopping: ShoppingBag,
  health: HeartPulse,
  bills: Zap,
  fun: Clapperboard,
  travel: Plane,
  home: House,
  education: GraduationCap,
  fitness: Dumbbell,
  money: Landmark,
  gift: Gift,
  personal: User,
  subscription: Repeat,
  fuel: Fuel,
  pets: PawPrint,
  work: Briefcase,
  other: Tag,
  uncategorized: Plus,
};

/** The category's icon on its color. A payment without a category gets a dashed yellow plus. */
export function CategoryMark({ category, size = 40 }: { category: string | null | undefined; size?: number }) {
  const visual = categoryVisual(category);
  const Icon = icons[visual.icon];
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[
        styles.mark,
        { width: size, height: size, borderRadius: size * 0.3, backgroundColor: visual.background },
        visual.icon === 'uncategorized' && [styles.uncategorized, { borderColor: '#b88a10' }],
      ]}
    >
      <Icon size={size * 0.5} color={visual.ink} strokeWidth={2} />
    </View>
  );
}

export const paymentTypes: Record<TransactionType, { label: string; icon: LucideIcon }> = {
  UPI: { label: 'UPI', icon: Smartphone },
  CARD: { label: 'Card', icon: CreditCard },
  CASH: { label: 'Cash', icon: Banknote },
  NETBANKING: { label: 'Net banking', icon: Landmark },
  OTHER: { label: 'Other', icon: Receipt },
};

const styles = StyleSheet.create({
  mark: { alignItems: 'center', justifyContent: 'center' },
  uncategorized: { borderWidth: 1.5, borderStyle: 'dashed' },
});
