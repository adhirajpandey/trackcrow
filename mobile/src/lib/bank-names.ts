/** `Kotak, HDFC or PNB` */
export const eitherBank = (banks: string) => banks.replace(/, ([^,]+)$/, ' or $1');
