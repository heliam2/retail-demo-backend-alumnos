const { loadApp } = require("./v137");

function loadRouteInspectionApp() {
  // Inspect actual Express routers without loading the persistence singleton.
  jest.doMock("../../src/db", () => {
    const forbidden = () => { throw new Error("Persistence is unavailable during route inspection"); };
    return {
      getState: jest.fn(forbidden), persist: jest.fn(forbidden),
      reset: jest.fn(forbidden), runInTransaction: jest.fn(forbidden),
      DATA_FILE: "route-inspection-no-data-file",
    };
  });
  return loadApp(() => require("../../src/app"));
}

module.exports = { loadRouteInspectionApp };
