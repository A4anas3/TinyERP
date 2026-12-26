export function lessonProposal(fromAt, vehicle, instructor) {
  const time = new Date(fromAt).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short',
  });
  return [time + ' IST', vehicle, instructor].filter(Boolean).join(' / ');
}
