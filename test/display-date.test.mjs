import test from "node:test";
import assert from "node:assert/strict";
import {displayDate,displayTimestamp} from "../src/display-date.ts";
test("display dates use day.month.year without changing source dates",()=>{
 assert.equal(displayDate("2026-12-15"),"15.12.2026");
 assert.equal(displayDate("2027-01-13T23:59:00Z"),"13.01.2027");
 assert.equal(displayTimestamp("2026-12-14T09:00:00Z"),"14.12.2026 09:00");
 assert.equal(displayDate("Q1 2027"),"Q1 2027");
 assert.equal(displayDate(null),"");
});
