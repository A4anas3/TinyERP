export function summarizePackages(packages = []) {
  const activePackages = packages.filter(pkg => pkg.status === 'ACTIVE');
  const totals = activePackages.reduce((sum, pkg) => ({
    left: sum.left + pkg.lessonsLeftToBook,
    booked: sum.booked + pkg.lessonsBooked,
    used: sum.used + pkg.lessonsUsed,
    total: sum.total + pkg.lessonsTotal,
  }), { left: 0, booked: 0, used: 0, total: 0 });
  return { activePackages, totals };
}
