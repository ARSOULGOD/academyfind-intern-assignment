// Run: node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test scripts/ask.test.mjs (package.json has no "type"; Node warns when loading ask.ts)
import test from "node:test";
import assert from "node:assert/strict";
import { MISSING, factsText, factsFallback, onlyKnownNumbers } from "../src/lib/ask.ts";

const rich = {
  slug: "allen-career-institute-kota",
  name: "Allen Career Institute",
  city: "kota",
  exam: "jee",
  address: "Sankalp, CP-6, Indra Vihar, Kota, Rajasthan 324005",
  annualFeeInr: 162000,
  batchSize: 180,
  rating: 4.6,
  reviewCount: 1420,
  hostelAvailable: true,
  scholarshipAvailable: true,
  foundedYear: 1988,
  highlights: ["Weekly minor tests with All-India rank analytics"],
  description: "Flagship JEE coaching center in Indra Vihar, Kota.",
  faqs: [{ q: "Does Allen Kota provide hostel facilities?", a: "Partner hostels; fees are separate." }],
};

const thin = {
  slug: "thin-one",
  name: "Thin Institute",
  city: "patna",
  exam: "jee",
  address: "Somewhere, Patna",
  annualFeeInr: null,
  batchSize: null,
  rating: null,
  reviewCount: 0,
  hostelAvailable: null,
  scholarshipAvailable: null,
  foundedYear: null,
  highlights: [],
  description: null,
  faqs: [],
};

test("factsText rich", () => {
  const t = factsText([rich]);
  for (const s of ["₹1,62,000", "Batch size: 180", "4.6 (1420 reviews)", "Hostel: Yes"]) assert.ok(t.includes(s), s);
});

test("factsText thin", () => {
  const t = factsText([thin]);
  assert.equal(t.split(MISSING).length - 1, 9); // fee, batch, rating, hostel, scholarship, founded, description, highlights, faqs
  assert.ok(!t.includes("null") && !t.includes("undefined"));
});

test("factsFallback", () => {
  const lines = factsFallback([rich, thin]).split("\n");
  assert.equal(lines.length, 3);
  for (const s of ["₹1,62,000", "Hostel: Yes"]) assert.ok(lines[1].includes(s), s);
  assert.ok(lines[2].includes(MISSING));
});

test("onlyKnownNumbers", () => {
  const facts = factsText([rich]);
  assert.equal(onlyKnownNumbers("Allen's fee is ₹1,62,000 and batch size is 180.", facts), true);
  assert.equal(onlyKnownNumbers("Rating 4.6 from 1,420 reviews.", facts), true);
  assert.equal(onlyKnownNumbers("The fee is about ₹1,50,000.", facts), false);
  assert.equal(onlyKnownNumbers("About 1.62 lakh.", facts), false);
  assert.equal(onlyKnownNumbers("फीस ₹१,५०,००० है", facts), false); // non-ASCII digits must not slip past
  assert.equal(onlyKnownNumbers("Hostel fee: Not verified / not available.", facts), true);
});
