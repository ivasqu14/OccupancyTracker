const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function getVisitDay(visit, timeZone = "EST") {
  const date = new Date(visit && visit.checkedInAt);
  if (Number.isNaN(date.getTime())) return null;
  const short = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(date);
  const index = DAY_SHORT.indexOf(short);
  return { index, name: short };
}

module.exports = { getVisitDay }