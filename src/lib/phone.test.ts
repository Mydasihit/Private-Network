import { expect, it } from "vitest";
import { normalisePhone } from "./phone";

it.each([
  ["08031234567", "+2348031234567"],
  ["0803 123 4567", "+2348031234567"],
  ["+234 803 123 4567", "+2348031234567"],
  ["2348031234567", "+2348031234567"],
  ["+23408031234567", "+2348031234567"],
  ["+447911123456", "+447911123456"],
])("reads %s", (input, expected) => expect(normalisePhone(input)).toBe(expected));

it.each(["", "0803", "8031234567890123", "+2341234", "not a phone"])("refuses %j", (input) =>
  expect(normalisePhone(input)).toBeNull());
