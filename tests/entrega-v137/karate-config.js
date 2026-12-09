function fn() {
  var sys = Java.type('java.lang.System');
  var controlUrl = sys.getenv('QA_V137_CONTROL_URL');
  var controlSecret = sys.getenv('QA_V137_CONTROL_SECRET');
  if (karate.env !== 'v137-local' || sys.getenv('BASE_URL') ||
      !controlUrl || !/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(controlUrl) ||
      !controlSecret || !/^[a-f0-9]{64}$/.test(controlSecret)) {
    throw new Error('QA Retail v1.37 must be started by the isolated local runner');
  }
  karate.configure('followRedirects', false);
  karate.configure('printEnabled', false);
  // The runner parses step results even for scenarios composed entirely of '*' steps.
  karate.configure('report', { showLog: false, showAllSteps: true });
  return { v137ControlUrl: controlUrl, v137ControlSecret: controlSecret };
}
