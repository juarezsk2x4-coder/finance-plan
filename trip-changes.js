/**
 * Pure helpers for applying a "Something changed?" update to a stored
 * itinerary. No DOM access, so they can be tested with `npm test`.
 */

/** Returns a new itinerary where each updated day replaces the day with the same date. */
export function applyUpdatedDays(itinerary, updatedDays) {
  const byDate = new Map(updatedDays.map((day) => [day.date, day]));
  return { ...itinerary, days: itinerary.days.map((day) => byDate.get(day.date) ?? day) };
}

/** Sum of every block's estimated cost. */
export function itineraryCost(itinerary) {
  return itinerary.days.reduce(
    (total, day) => total + day.blocks.reduce((sum, block) => sum + block.estCost, 0),
    0
  );
}

/** True if a booked block would be dropped, or moved to another day or time. */
export function losesBooking(itinerary, updatedDays) {
  const isBooked = (block) => block.bookingStatus === "booked";
  return updatedDays.some((updated) => {
    const kept = updated.blocks.filter(isBooked);
    const current = itinerary.days.find((day) => day.date === updated.date);
    return current.blocks
      .filter(isBooked)
      .some((b) => !kept.some((k) => k.activity === b.activity && k.time === b.time));
  });
}
