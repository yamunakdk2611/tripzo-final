import assert from "node:assert/strict";
import test, { beforeEach, mock } from "node:test";

let account;
mock.module("../models/User.js", { defaultExport: { findById: async () => account } });
mock.module("../utils/adminToken.js", { namedExports: { verifyAdminToken: (token) => ({ sub: token }) } });
const { requireDriver } = await import("../Middleware/requireCustomer.js?taxi-driver-auth-fixture");

beforeEach(() => { account = { id: 12, email: "driver@example.test", fullName: "Test Driver", role: "driver", accountStatus: "active" }; });

async function requestRole() {
  const req = { get: () => "Bearer fixture-token" };
  const res = {
    code: 200,
    body: null,
    status(value) { this.code = value; return this; },
    json(value) { this.body = value; return this; },
  };
  let continued = false;
  await requireDriver(req, res, () => { continued = true; });
  return { req, res, continued };
}

test("driver middleware attaches the database driver identity from the signed session", async () => {
  const result = await requestRole();
  assert.equal(result.continued, true);
  assert.equal(result.req.user.role, "driver");
  assert.equal(result.req.user.id, 12);
});

test("customers cannot call driver-only taxi APIs", async () => {
  account = { ...account, role: "customer" };
  const result = await requestRole();
  assert.equal(result.continued, false);
  assert.equal(result.res.code, 403);
});

test("suspended driver accounts cannot access the driver dashboard", async () => {
  account = { ...account, accountStatus: "suspended" };
  const result = await requestRole();
  assert.equal(result.continued, false);
  assert.equal(result.res.code, 401);
});
