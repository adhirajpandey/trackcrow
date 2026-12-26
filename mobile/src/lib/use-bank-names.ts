import { useQuery } from '@tanstack/react-query';
import { readCachedSmsConfig } from './sms-config';

/** The banks whose messages are read automatically, such as `Kotak, HDFC, PNB`. */
export const useBankNames = (apiUrl: string) =>
  useQuery({ queryKey: ['sms-coverage', apiUrl], queryFn: () => readCachedSmsConfig(apiUrl) }).data;
