const fieldLimits = {
  organizationName: 120,
  volunteerName: 100,
  representativeName: 100,
  eventName: 120,
  serviceLocation: 150,
  serviceNotes: 4000
};

function validateRecord(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { error: "A service record is required." };
  }

  const record = {};
  for (const [field, limit] of Object.entries(fieldLimits)) {
    if (typeof value[field] !== "string" || value[field].trim().length === 0 || value[field].length > limit) {
      return { error: `${field} must be a non-empty string of at most ${limit} characters.` };
    }
    record[field] = value[field].trim();
  }

  if (typeof value.eventDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.eventDate)) {
    return { error: "eventDate must be a valid date in YYYY-MM-DD format." };
  }
  const parsedDate = new Date(`${value.eventDate}T00:00:00.000Z`);
  if (Number.isNaN(parsedDate.valueOf()) ||
      parsedDate.getUTCFullYear() < 1 ||
      parsedDate.toISOString().slice(0, 10) !== value.eventDate) {
    return { error: "eventDate must be a valid date in YYYY-MM-DD format." };
  }
  record.eventDate = value.eventDate;

  const hours = Number(value.hours);
  if (!Number.isFinite(hours) || hours <= 0 || hours > 9999) {
    return { error: "hours must be a number greater than 0 and no greater than 9999." };
  }
  record.hours = Math.round(hours * 100) / 100;

  const signatureMatch = typeof value.signature === "string" &&
    /^data:image\/png;base64,((?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?)$/.exec(value.signature);
  if (!signatureMatch || value.signature.length > 500000) {
    return { error: "signature must be a valid PNG data URL smaller than the 500 KB request limit." };
  }
  const signatureBytes = Buffer.from(signatureMatch[1], "base64");
  const pngHeader = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (signatureBytes.length < pngHeader.length || !signatureBytes.subarray(0, pngHeader.length).equals(pngHeader)) {
    return { error: "signature must contain PNG image data." };
  }
  record.signature = value.signature;
  return { record };
}

module.exports = { validateRecord };
