const HOUR = 3600000;
const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function makeSlotOf(timeZone) {
  const dayFmt = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" });
  const hourFmt = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" });
  return (t) => {
    const date = new Date(t);
    return [DAY_SHORT.indexOf(dayFmt.format(date)), Number(hourFmt.format(date)) % 24];
  };
}

//gets the day of the visit
function getVisitDays(visit, slotOf) {
  const start = new Date(visit.checkedInAt).getTime();
  const end = new Date(visit.checkedOutAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return [];
  const days = new Set();
  for (let t = Math.floor(start / HOUR) * HOUR; t < end; t += HOUR) days.add(slotOf(t)[0]);
  return [...days];
}

//makes an array of each day containing each visit it touched
function groupVisitsByDay(visits, timeZone = "America/New_York") {
  const slotOf = makeSlotOf(timeZone);
  const visitsByDay = Array.from({ length: 7 }, () => []);
  for (const visit of visits) {
    for (const d of getVisitDays(visit, slotOf)) visitsByDay[d].push(visit);
  }
  return visitsByDay;
}

//endtends the previous array to each visit of each day that each hour touched
function groupVisitsByHour(visitsByDay, { timeZone = "America/New_York", from, to } = {}) {
  const slotOf = makeSlotOf(timeZone);
  const periodStart = new Date(from).getTime();
  const periodEnd = new Date(to).getTime();
  const slots = Array.from({ length: 7 }, () => new Array(24).fill(0));

  visitsByDay.forEach((dayVisits, d) => {
    for (const v of dayVisits) {
      const s = Math.max(new Date(v.checkedInAt).getTime(), periodStart);
      const e = Math.min(new Date(v.checkedOutAt).getTime(), periodEnd);
      for (let t = Math.floor(s / HOUR) * HOUR; t < e; t += HOUR) {
        const [slotDay, h] = slotOf(t);
        if (slotDay === d) slots[d][h]++;
      }
    }
  });
  return slots;
}

//gets the average of each hour
function averageByHour(slots, { timeZone = "America/New_York", from, to, openHour = 0, closeHour = 24 } = {}) {
  const slotOf = makeSlotOf(timeZone);
  const periodStart = Math.floor(new Date(from).getTime() / HOUR) * HOUR;
  const periodEnd = Math.ceil(new Date(to).getTime() / HOUR) * HOUR;

  const occurrences = Array.from({ length: 7 }, () => new Array(24).fill(0));
  for (let t = periodStart; t < periodEnd; t += HOUR) {
    const [d, h] = slotOf(t);
    occurrences[d][h]++;
  }

  return DAY_SHORT.map((day, d) => {
    const hours = [];
    for (let h = openHour; h < closeHour; h++) {
      const n = occurrences[d][h];
      const avg = n ? slots[d][h] / n : 0;
      hours.push({ hour: h, occupancy: Math.round(avg * 10) / 10 });
    }
    return { day, hours };
  });
}

//what the API calls
function averageOccupancyByHour(
  visits,
  { timeZone = "America/New_York", from, to, openHour = 0, closeHour = 24 } = {}
) {
  const start = new Date(from).getTime();
  const end = new Date(to).getTime();
  const slotOf = makeSlotOf(timeZone);
  const minuteFmt = new Intl.DateTimeFormat("en-US", {
    timeZone, minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  const observedMs = Array.from({ length: 7 }, () => new Array(24).fill(0));
  const occupiedMs = Array.from({ length: 7 }, () => new Array(24).fill(0));
  const events = [];

  for (const visit of visits) {
    const visitStart = new Date(visit.checkedInAt).getTime();
    const visitEnd = new Date(visit.checkedOutAt).getTime();
    if (!Number.isFinite(visitStart) || !Number.isFinite(visitEnd)) continue;
    const clippedStart = Math.max(start, visitStart);
    const clippedEnd = Math.min(end, visitEnd);
    if (clippedEnd <= clippedStart) continue;
    events.push({ time: clippedStart, change: 1 }, { time: clippedEnd, change: -1 });
  }
  events.sort((a, b) => a.time - b.time || a.change - b.change);

  let current = start;
  let active = 0;
  let eventIndex = 0;
  while (current < end) {
    while (eventIndex < events.length && events[eventIndex].time <= current) {
      active += events[eventIndex].change;
      eventIndex++;
    }

    const parts = minuteFmt.formatToParts(new Date(current));
    const minute = Number(parts.find((part) => part.type === "minute").value);
    const second = Number(parts.find((part) => part.type === "second").value);
    const msIntoMinute = ((current % 1000) + 1000) % 1000;
    const toNextHour = (60 - minute) * 60000 - second * 1000 - msIntoMinute;
    const localHourBoundary = current + (toNextHour > 0 ? toNextHour : 3600000);
    const nextEvent = eventIndex < events.length ? events[eventIndex].time : end;
    const next = Math.min(end, localHourBoundary, nextEvent);
    if (next <= current) break;

    const [day, hour] = slotOf(current);
    const duration = next - current;
    observedMs[day][hour] += duration;
    occupiedMs[day][hour] += active * duration;
    current = next;
  }

  return DAY_SHORT.map((day, dayIndex) => ({
    day,
    hours: Array.from({ length: closeHour - openHour }, (_, offset) => {
      const hour = openHour + offset;
      const observed = observedMs[dayIndex][hour];
      const average = observed ? occupiedMs[dayIndex][hour] / observed : 0;
      return { hour, occupancy: Math.round(average * 10) / 10 };
    }),
  }));
}

module.exports = { averageOccupancyByHour, getVisitDays, groupVisitsByDay, groupVisitsByHour, averageByHour };
