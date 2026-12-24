export function getHolidayCountdown(dateStr: string): {
  label: string;
  badge: string;
  formattedDate: string;
} {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return {
      label: 'DEC 25',
      badge: 'HOLIDAY SWAP',
      formattedDate: 'December 25',
    };
  }

  const [y, m, d] = dateStr.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86_400_000);

  const formattedDate = target.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  if (diffDays === 0) {
    const isChristmas = m === 12 && d === 25;
    return {
      label: isChristmas ? 'MERRY CHRISTMAS · TODAY!' : 'EXCHANGE DAY · TODAY!',
      badge: isChristmas ? 'DEC 25 · TODAY' : 'TODAY!',
      formattedDate,
    };
  }
  if (diffDays > 0) {
    return {
      label: `${diffDays} ${diffDays === 1 ? 'DAY' : 'DAYS'} TO GIFT SWAP`,
      badge: `D-${diffDays}`,
      formattedDate,
    };
  }
  const ago = Math.abs(diffDays);
  return {
    label: `SWAPPED ${ago} ${ago === 1 ? 'DAY' : 'DAYS'} AGO`,
    badge: `ARCHIVE`,
    formattedDate,
  };
}
