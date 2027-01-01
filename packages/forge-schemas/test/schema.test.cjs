const assert = require("node:assert/strict");
const test = require("node:test");
const { validateEntityDefinition } = require("../dist");

test("validates a well-formed entity", () => {
  const result = validateEntityDefinition({
    name: "Order",
    fields: [
      { name: "orderNumber", type: "string", required: true, unique: true },
      { name: "status", type: "enum", enumValues: ["pending", "paid"] }
    ]
  });

  assert.equal(result.valid, true);
  assert.deepEqual(result.issues, []);
});

test("reports invalid entity names and entities without fields", () => {
  const result = validateEntityDefinition({ name: "badEntity", fields: [] });

  assert.equal(result.valid, false);
  assert.deepEqual(
    result.issues.map((issue) => issue.code),
    ["ENTITY_INVALID_NAME", "ENTITY_NO_FIELDS"]
  );
});
