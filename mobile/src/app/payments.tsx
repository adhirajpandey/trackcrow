import { PaymentList } from '../components/transactions/payment-list';

/** Payments narrowed down from another screen. Pushed on top of it, so Back goes back there. */
export default function PaymentsPage() {
  return <PaymentList page />;
}
