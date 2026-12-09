const fs = require("node:fs");
const path = require("node:path");

const dataFile = path.resolve(__dirname, "../../../data.json");

afterEach(() => {
  jest.restoreAllMocks();
  jest.resetModules();
  jest.dontMock("../../../src/db");
});

test.each([true, false])("route inspection never accesses repository data.json (present=%s)", (present) => {
  const calls = [];
  const sameFile = (value) => typeof value === "string" && path.resolve(value) === dataFile;
  for (const method of ["existsSync", "readFileSync", "writeFileSync"]) {
    const original = fs[method];
    jest.spyOn(fs, method).mockImplementation((...args) => {
      if (sameFile(args[0])) {
        calls.push(method);
        if (method === "existsSync") return present;
        throw new Error("Real repository persistence is forbidden during route inspection");
      }
      return original(...args);
    });
  }
  const originalSecret = process.env.JWT_SECRET;
  jest.isolateModules(() => {
    const { loadRouteInspectionApp } = require("../../helpers/route-inspection");
    const app = loadRouteInspectionApp();
    expect(app._router.stack.length).toBeGreaterThan(10);
    const db = jest.requireMock("../../../src/db");
    for (const method of ["getState", "persist", "reset", "runInTransaction"]) {
      expect(db[method]).not.toHaveBeenCalled();
      expect(() => db[method]()).toThrow("Persistence is unavailable during route inspection");
    }
  });
  expect(calls).toEqual([]);
  expect(process.env.JWT_SECRET).toBe(originalSecret);
});
