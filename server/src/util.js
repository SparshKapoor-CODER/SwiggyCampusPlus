// "24BAI10017" -> "24BAI*****" (first 5 characters kept). Used on KOT and bill.
export const maskRegNo = (r) => (r ? r.slice(0, 5) + '*'.repeat(Math.max(0, r.length - 5)) : '');
