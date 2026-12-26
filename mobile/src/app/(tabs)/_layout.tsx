import { TabList, Tabs, TabSlot, TabTrigger } from 'expo-router/ui';
import { ChartNoAxesColumn, Ellipsis, House, ReceiptText } from 'lucide-react-native';
import { Fragment } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AddExpenseButton, TabButton, tabBarStyles } from '../../components/tab-bar';
import { useReviewCount } from '../../components/transactions/shared';
import { colors } from '../../theme';

const tabs = [
  { name: 'index', href: '/', label: 'Overview', icon: House },
  { name: 'transactions', href: '/transactions', label: 'Transactions', icon: ReceiptText },
  { name: 'insights', href: '/insights', label: 'Insights', icon: ChartNoAxesColumn },
  { name: 'more', href: '/more', label: 'More', icon: Ellipsis },
] as const;

export default function AppTabs() {
  const insets = useSafeAreaInsets();
  const toReview = useReviewCount();
  return (
    <Tabs style={{ flex: 1, backgroundColor: colors.background }}>
      <TabSlot />
      <TabList style={[tabBarStyles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {tabs.map((tab, index) => (
          <Fragment key={tab.name}>
            {index === 2 ? <AddExpenseButton /> : null}
            <TabTrigger name={tab.name} href={tab.href} asChild>
              <TabButton icon={tab.icon} label={tab.label} badge={tab.name === 'transactions' ? toReview : 0} />
            </TabTrigger>
          </Fragment>
        ))}
      </TabList>
    </Tabs>
  );
}
