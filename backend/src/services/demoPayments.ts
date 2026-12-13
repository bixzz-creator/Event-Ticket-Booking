export const DEMO_CHECKOUT_NOTICE =
  'EventHub demo checkout — no real money is deducted and no real financial credentials are collected.';

export type DemoPaymentMethod = 'upi' | 'card' | 'netbanking' | 'wallet' | 'free';

export interface DemoPaymentAccount {
  id: string;
  method: DemoPaymentMethod;
  label: string;
  outcome: 'success' | 'failure' | 'cancel';
  hint: string;
}

export const DEMO_PAYMENT_ACCOUNTS: DemoPaymentAccount[] = [
  {
    id: 'upi-success',
    method: 'upi',
    label: 'demo@eventhub (success)',
    outcome: 'success',
    hint: 'Predefined demo UPI ID',
  },
  {
    id: 'upi-fail',
    method: 'upi',
    label: 'fail@eventhub (failure)',
    outcome: 'failure',
    hint: 'Predefined demo UPI ID that declines',
  },
  {
    id: 'card-success',
    method: 'card',
    label: 'Demo card •••• 1111 (success)',
    outcome: 'success',
    hint: 'Use only this dummy card reference',
  },
  {
    id: 'card-fail',
    method: 'card',
    label: 'Demo card •••• 0000 (failure)',
    outcome: 'failure',
    hint: 'Dummy declining card reference',
  },
  {
    id: 'netbanking-success',
    method: 'netbanking',
    label: 'DEMOBANK Net Banking (success)',
    outcome: 'success',
    hint: 'Predefined demo bank',
  },
  {
    id: 'wallet-success',
    method: 'wallet',
    label: 'DEMOWALLET (success)',
    outcome: 'success',
    hint: 'Predefined demo wallet',
  },
  {
    id: 'wallet-cancel',
    method: 'wallet',
    label: 'DEMOWALLET Cancel (user cancel)',
    outcome: 'cancel',
    hint: 'Simulates user cancellation',
  },
  {
    id: 'free',
    method: 'free',
    label: 'Free event / zero total',
    outcome: 'success',
    hint: 'No payment credentials required',
  },
];

export function listDemoPaymentMethods() {
  const methods = [
    { id: 'upi', label: 'UPI' },
    { id: 'card', label: 'Credit / Debit Card' },
    { id: 'netbanking', label: 'Net Banking' },
    { id: 'wallet', label: 'Wallet' },
    { id: 'free', label: 'Free / Zero amount' },
  ];

  return {
    notice: DEMO_CHECKOUT_NOTICE,
    methods,
    accounts: DEMO_PAYMENT_ACCOUNTS,
  };
}

export function resolveDemoAccount(demoAccountId: string): DemoPaymentAccount | null {
  return DEMO_PAYMENT_ACCOUNTS.find((account) => account.id === demoAccountId) ?? null;
}

export function createTransactionRef(now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
  const random = Math.floor(Math.random() * 1_000_000)
    .toString()
    .padStart(6, '0');
  return `EHDEMO-${stamp}-${random}`;
}
