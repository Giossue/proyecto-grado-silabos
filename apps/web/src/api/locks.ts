export type LockDetail = {
  scope: 'process' | 'convocation';
  period: string | null;
  delivery_on: string | null;
};
