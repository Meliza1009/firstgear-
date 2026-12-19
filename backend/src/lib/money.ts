function nonnegativeInteger(value: number, label: string): bigint {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a nonnegative safe integer.`);
  }
  return BigInt(value);
}

function safeNumber(value: bigint): number {
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new RangeError('Money amount is outside the safe integer range.');
  return number;
}

export function splitInclusive(grossPaise: number, rateBp: number): {
  taxablePaise: number;
  gstPaise: number;
} {
  const gross = nonnegativeInteger(grossPaise, 'Gross paise');
  const denominator = 10000n + nonnegativeInteger(rateBp, 'GST rate');
  const taxable = (gross * 10000n + denominator / 2n) / denominator;
  return { taxablePaise: safeNumber(taxable), gstPaise: safeNumber(gross - taxable) };
}

export function lessonPayPaise(minutes: number, hourlyRatePaise: number): number {
  const taught = nonnegativeInteger(minutes, 'Lesson minutes');
  const hourlyRate = nonnegativeInteger(hourlyRatePaise, 'Hourly rate paise');
  return safeNumber((taught * hourlyRate + 30n) / 60n);
}
