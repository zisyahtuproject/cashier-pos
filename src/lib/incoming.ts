import type { LookupOption } from '@/types/pos';

// Status dari server berupa lookup_string atau lookup_item_id.
export function fulfillmentCode(
  code: string | undefined,
  statuses: LookupOption[]
): string {
  if (!code) return 'FUL_PENDING';
  const matched = statuses.find(
    (s) => s.lookup_item_id === code || s.lookup_string === code
  );
  return matched?.lookup_string || code;
}
