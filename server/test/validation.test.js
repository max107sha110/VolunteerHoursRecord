const test = require("node:test");
const assert = require("node:assert/strict");
const { validateRecord } = require("../src/validation");

const validRecord = {
  organizationName: "Community Center",
  volunteerName: "Jordan Lee",
  representativeName: "Taylor Morgan",
  eventName: "Food pantry",
  eventDate: "2026-12-24",
  serviceLocation: "Main hall",
  hours: 3.5,
  serviceNotes: "Sorted donations",
  signature: "data:image/png;base64,iVBORw0KGgo="
};

test("validates and normalizes a service record", () => {
  const result = validateRecord(validRecord);
  assert.equal(result.error, undefined);
  assert.equal(result.record.hours, 3.5);
  assert.equal(result.record.volunteerName, "Jordan Lee");
  assert.match(validateRecord({ ...validRecord, eventDate: "0000-12-31" }).error, /eventDate/);
});

test("rejects invalid dates, hours, and oversized fields", () => {
  assert.match(validateRecord({ ...validRecord, eventDate: "2026-02-30" }).error, /eventDate/);
  assert.match(validateRecord({ ...validRecord, hours: 0 }).error, /hours/);
  assert.match(validateRecord({ ...validRecord, eventName: "x".repeat(121) }).error, /eventName/);
});

test("rejects malformed and oversized signatures", () => {
  assert.match(validateRecord({ ...validRecord, signature: "data:image/jpeg;base64,AA==" }).error, /signature/);
  assert.match(validateRecord({ ...validRecord, signature: "data:image/png;base64,AA==" }).error, /PNG/);
  assert.match(validateRecord({ ...validRecord, signature: `data:image/png;base64,${"A".repeat(500000)}` }).error, /signature/);
});
