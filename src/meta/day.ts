/** Local calendar day as an integer (days since the epoch, in the device's time zone). */
export function dayNumber(now: Date = new Date()): number {
  return Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);
}
