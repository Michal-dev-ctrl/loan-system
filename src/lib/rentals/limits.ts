/** אותן מגבלות כמות כמו בעמודי בחירת הציוד */
const ITEM_MAX: Record<string, number> = {
  "basic-table": 1,
  "extra-chuppah-kit": 1,
  "happy-shirts": 6,
};

const GROUPS = [
  {
    max: 8,
    ids: ["basic-arch-flowers", "basic-arch-tol", "basic-arch-orchid"],
  },
  { max: 10, ids: ["basic-tablecloth-1", "basic-tablecloth-2"] },
];

export function maxQuantity(
  itemId: string,
  items: Record<string, number>,
): number {
  const group = GROUPS.find((g) => g.ids.includes(itemId));
  if (group) {
    const others = group.ids
      .filter((id) => id !== itemId)
      .reduce((sum, id) => sum + (items[id] || 0), 0);
    return Math.max(0, group.max - others);
  }
  return ITEM_MAX[itemId] ?? 99;
}
